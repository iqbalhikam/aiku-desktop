import fs from "node:fs/promises";
import path from "node:path";
import { computeFileSha256 } from "../../core/security/hash.js";
import type { SafeExecutor } from "../../core/security/safe-executor.js";
import type { FileOperationProposal } from "../../core/security/schemas.js";

const PURE_INSTALLER_EXTENSIONS = new Set<string>([
  ".msi",
  ".msix",
  ".dmg",
  ".pkg",
  ".deb",
  ".appimage",
]);

const SKIPPED_SUBDIR_NAMES = new Set<string>([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  ".aiku-data",
  ".test-tmp",
  "test-sandbox",
  "dist",
  "build",
  "out",
  "target",
  "models",
  ".next",
  ".nuxt",
  ".turbo",
  ".venv",
  "venv",
  "__pycache__",
  ".vscode",
  ".idea",
  ".cache",
  "vendor",
  "coverage",
]);

const PROJECT_ROOT_MARKERS = [
  "aiku.config.json",
  "package.json",
  "Cargo.toml",
  "pyproject.toml",
  ".git",
] as const;

const INSTALLER_EXE_NAME_RE =
  /(?:setup|install|installer|launcher|update|updater|patch|bootstrap|redist|x64|x86|win64|win32|amd64|arm64|[-_v]\d+\.\d+)/i;

const RUNTIME_BIN_SEGMENT_SET = new Set<string>([
  "bin",
  "sbin",
  "lib",
  "voice",
  "piper",
  "ffmpeg",
  "onnx",
  "runtime",
  "drivers",
  "driver",
  "system32",
]);

export interface HygieneScanResult {
  proposals: FileOperationProposal[];
  duplicateGroupsCount: number;
  oldInstallersCount: number;
  reclaimableBytes: number;
}

async function isSoftwareProjectDirectory(dirPath: string): Promise<boolean> {
  for (const marker of PROJECT_ROOT_MARKERS) {
    try {
      await fs.access(path.join(dirPath, marker));
      return true;
    } catch {}
  }
  return false;
}

function isLikelyStandaloneInstallerExe(filePath: string, sandboxRoot: string): boolean {
  const baseName = path.basename(filePath, path.extname(filePath));
  const relDir = path.relative(sandboxRoot, path.dirname(filePath));
  const segments = relDir
    .split(/[\\/]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (segments.some((seg) => RUNTIME_BIN_SEGMENT_SET.has(seg))) {
    return false;
  }
  // File .exe langsung di root Desktop/Downloads atau bernama jelas seperti installer/setup/versi
  if (segments.length === 0) {
    return true;
  }
  return INSTALLER_EXE_NAME_RE.test(baseName);
}

async function collectFilesRecursively(
  dirPath: string,
  sandboxRoot: string,
  quarantineDirName: string,
  safeExecutor: SafeExecutor,
  appRootNormalized: string,
  depth = 0
): Promise<string[]> {
  if (depth > 6) {
    return [];
  }
  const results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const lowerName = entry.name.toLowerCase();
    if (lowerName === quarantineDirName.toLowerCase()) {
      continue;
    }
    if (entry.isDirectory() && (entry.name.startsWith(".") || SKIPPED_SUBDIR_NAMES.has(lowerName))) {
      continue;
    }

    const fullPath = path.join(dirPath, entry.name);
    try {
      await safeExecutor.getPathGuard().validatePathStrict(fullPath);
    } catch {
      // Lewati file/folder sensitif atau symlink keluar sandbox secara aman
      continue;
    }

    if (entry.isDirectory()) {
      const normChild = path.resolve(fullPath).toLowerCase();
      // Lindungi folder aplikasi aiKu sendiri & folder repositori proyek koding agar tidak memindahkan binary/dependency proyek!
      if (normChild === appRootNormalized || (await isSoftwareProjectDirectory(fullPath))) {
        continue;
      }
      const nested = await collectFilesRecursively(
        fullPath,
        sandboxRoot,
        quarantineDirName,
        safeExecutor,
        appRootNormalized,
        depth + 1
      );
      results.push(...nested);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Duplicate & Old Installer Detector:
 * 1. Mendeteksi file duplikat menggunakan hashing SHA-256 (mempertahankan file asli tertua).
 * 2. Mendeteksi installer lama (> oldInstallerDays, default 30 hari) tanpa menyentuh folder aplikasi/proyek.
 * 3. Mengusulkan pemindahan ke folder _AI_Karantina (SOFT DELETE, tanpa fs.unlink) beserta referensi file asli & ukuran byte.
 */
export async function scanHygieneIssues(options: {
  sandboxDir: string;
  quarantineDirName: string;
  oldInstallerDays: number;
  safeExecutor: SafeExecutor;
  now?: Date;
}): Promise<HygieneScanResult> {
  const validatedSandbox = await options.safeExecutor
    .getPathGuard()
    .validatePathStrict(options.sandboxDir);
  const appRootNormalized = path.resolve(process.cwd()).toLowerCase();
  const files = await collectFilesRecursively(
    validatedSandbox,
    validatedSandbox,
    options.quarantineDirName,
    options.safeExecutor,
    appRootNormalized,
    0
  );

  const nowMs = (options.now ?? new Date()).getTime();
  const thresholdMs = options.oldInstallerDays * 24 * 60 * 60 * 1000;

  const proposals: FileOperationProposal[] = [];
  const proposedSources = new Set<string>();
  let reclaimableBytes = 0;

  // 1. Kelompokkan kandidat duplikat berdasarkan ukuran byte (> 0 byte), lalu verifikasi SHA-256
  const filesBySize = new Map<number, Array<{ filePath: string; mtimeMs: number; size: number }>>();
  const oldInstallerCandidates: Array<{ filePath: string; ageDays: number; size: number }> = [];

  for (const filePath of files) {
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      continue;
    }

    if (stat.size > 0) {
      const list = filesBySize.get(stat.size) ?? [];
      list.push({ filePath, mtimeMs: stat.mtimeMs, size: stat.size });
      filesBySize.set(stat.size, list);
    }

    // Kumpulkan kandidat installer lama (> 30 hari)
    const ext = path.extname(filePath).toLowerCase();
    const ageMs = nowMs - stat.mtimeMs;
    const isInstaller =
      PURE_INSTALLER_EXTENSIONS.has(ext) ||
      (ext === ".exe" && isLikelyStandaloneInstallerExe(filePath, validatedSandbox));

    if (isInstaller && ageMs > thresholdMs) {
      const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
      oldInstallerCandidates.push({ filePath, ageDays, size: stat.size });
    }
  }

  let duplicateGroupsCount = 0;

  // Prioritaskan deteksi Duplikat SHA-256 terlebih dahulu agar duplikat installer pun jelas terdeteksi sebagai Duplikat!
  for (const [, sameSizeFiles] of filesBySize) {
    if (sameSizeFiles.length < 2) {
      continue;
    }

    const byHash = new Map<string, Array<{ filePath: string; mtimeMs: number; size: number }>>();
    for (const item of sameSizeFiles) {
      const hash = await computeFileSha256(item.filePath);
      const bucket = byHash.get(hash) ?? [];
      bucket.push(item);
      byHash.set(hash, bucket);
    }

    for (const [hash, duplicates] of byHash) {
      if (duplicates.length < 2) {
        continue;
      }
      duplicateGroupsCount += 1;

      // Urutkan berdasarkan mtime terlama (dan path terpendek jika seri) -> pertahankan file asli!
      duplicates.sort((a, b) => a.mtimeMs - b.mtimeMs || a.filePath.length - b.filePath.length);
      const canonical = duplicates[0];
      if (!canonical) {
        continue;
      }

      const shortHash = hash.slice(0, 12);
      for (let i = 1; i < duplicates.length; i += 1) {
        const dup = duplicates[i];
        if (!dup || proposedSources.has(dup.filePath)) {
          continue;
        }
        const destination = options.safeExecutor.buildQuarantineDestination(dup.filePath);
        proposals.push({
          action: "MOVE",
          source: dup.filePath,
          destination,
          reason: `Salinan identik 100% (SHA-256 ${shortHash}) — file asli "${path.basename(canonical.filePath)}" tetap aman disimpan`,
          origin: "HYGIENE_QUARANTINE",
          issueKind: "DUPLICATE",
          sizeBytes: dup.size,
          duplicateOf: canonical.filePath,
          groupKey: `dup_${shortHash}`,
        });
        proposedSources.add(dup.filePath);
        reclaimableBytes += dup.size;
      }
    }
  }

  // 2. Tambahkan installer lama yang belum masuk daftar duplikat
  let oldInstallersCount = 0;
  for (const cand of oldInstallerCandidates) {
    if (proposedSources.has(cand.filePath)) {
      continue;
    }
    const destination = options.safeExecutor.buildQuarantineDestination(cand.filePath);
    proposals.push({
      action: "MOVE",
      source: cand.filePath,
      destination,
      reason: `File installer berusia ${cand.ageDays} hari (> batas ${options.oldInstallerDays} hari)`,
      origin: "HYGIENE_QUARANTINE",
      issueKind: "OLD_INSTALLER",
      sizeBytes: cand.size,
      ageDays: cand.ageDays,
      groupKey: "old_installers",
    });
    proposedSources.add(cand.filePath);
    reclaimableBytes += cand.size;
    oldInstallersCount += 1;
  }

  return {
    proposals,
    duplicateGroupsCount,
    oldInstallersCount,
    reclaimableBytes,
  };
}
