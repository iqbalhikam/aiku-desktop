import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { PathGuard } from "../../core/security/path-guard.js";

const TEXT_EXTENSIONS = new Set<string>([
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".tsv",
  ".json",
  ".jsonl",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".rs",
  ".go",
  ".java",
  ".c",
  ".cpp",
  ".h",
  ".cs",
  ".php",
  ".rb",
  ".sh",
  ".ps1",
  ".bat",
  ".cmd",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".xml",
  ".svg",
  ".yaml",
  ".yml",
  ".toml",
  ".ini",
  ".env",
  ".sql",
  ".log",
  ".srt",
  ".vtt",
]);

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
};

const MAX_TEXT_PREVIEW_BYTES = 16 * 1024; // 16 KB teks aman untuk pratinjau cepat di Dynamic Island
const MAX_IMAGE_PREVIEW_BYTES = 3 * 1024 * 1024; // 3 MB batas gambar inline data-URI

export interface FilePreviewSnapshot {
  path: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: string;
  sha256: string;
  previewKind: "text" | "image" | "binary";
  textPreview?: string;
  imageDataUrl?: string;
  lineCount?: number;
  truncated: boolean;
  note?: string;
}

export interface FileComparePreviewResult {
  left: FilePreviewSnapshot;
  right: FilePreviewSnapshot;
  byteIdentical: boolean;
  sameSize: boolean;
  sameSha256: boolean;
  firstDiffByteOffset: number | null;
  verdictTitle: string;
  verdictDetail: string;
}

async function computeSha256AndReadHead(
  filePath: string,
  maxHeadBytes: number
): Promise<{ sha256: string; head: Buffer; sizeBytes: number; mtimeIso: string }> {
  const stat = await fs.stat(filePath);
  const handle = await fs.open(filePath, "r");
  const hash = crypto.createHash("sha256");
  const chunkBuf = Buffer.allocUnsafe(64 * 1024);
  const headChunks: Buffer[] = [];
  let headCollected = 0;

  try {
    while (true) {
      const { bytesRead } = await handle.read(chunkBuf, 0, chunkBuf.length, null);
      if (bytesRead === 0) break;
      const slice = chunkBuf.subarray(0, bytesRead);
      hash.update(slice);
      if (headCollected < maxHeadBytes) {
        const need = Math.min(bytesRead, maxHeadBytes - headCollected);
        headChunks.push(Buffer.from(slice.subarray(0, need)));
        headCollected += need;
      }
    }
  } finally {
    await handle.close();
  }

  return {
    sha256: hash.digest("hex"),
    head: Buffer.concat(headChunks),
    sizeBytes: stat.size,
    mtimeIso: stat.mtime.toISOString(),
  };
}

/**
 * Verifikasi byte-per-byte langsung antara 2 file (bukan hanya hash atau nama).
 * Mengembalikan offset byte pertama yang berbeda, atau null bila 100% identik di setiap byte.
 */
export async function findFirstDifferingByteOffset(
  leftPath: string,
  rightPath: string
): Promise<number | null> {
  const [stL, stR] = await Promise.all([fs.stat(leftPath), fs.stat(rightPath)]);
  const hL = await fs.open(leftPath, "r");
  const hR = await fs.open(rightPath, "r");
  const bufL = Buffer.allocUnsafe(64 * 1024);
  const bufR = Buffer.allocUnsafe(64 * 1024);
  let offset = 0;

  try {
    while (true) {
      const [rL, rR] = await Promise.all([
        hL.read(bufL, 0, bufL.length, offset),
        hR.read(bufR, 0, bufR.length, offset),
      ]);
      const minRead = Math.min(rL.bytesRead, rR.bytesRead);
      for (let i = 0; i < minRead; i += 1) {
        if (bufL[i] !== bufR[i]) {
          return offset + i;
        }
      }
      if (rL.bytesRead !== rR.bytesRead) {
        return offset + minRead;
      }
      if (minRead === 0) {
        break;
      }
      offset += minRead;
    }
  } finally {
    await Promise.all([hL.close(), hR.close()]);
  }

  if (stL.size !== stR.size) {
    return Math.min(stL.size, stR.size);
  }
  return null;
}

function looksLikeUtf8Text(buf: Buffer): boolean {
  if (buf.length === 0) return true;
  let nulCount = 0;
  let ctrlCount = 0;
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i += 1) {
    const b = buf[i] ?? 0;
    if (b === 0) {
      nulCount += 1;
    } else if (b < 9 || (b > 13 && b < 32)) {
      ctrlCount += 1;
    }
  }
  if (nulCount > 0) return false;
  return ctrlCount / sampleLen < 0.08;
}

async function buildSingleFilePreview(
  validatedPath: string
): Promise<FilePreviewSnapshot> {
  const fileName = path.basename(validatedPath);
  const ext = path.extname(fileName).toLowerCase();
  const imageMime = IMAGE_MIME_BY_EXT[ext];

  const maxHead = imageMime ? MAX_IMAGE_PREVIEW_BYTES : MAX_TEXT_PREVIEW_BYTES;
  const { sha256, head, sizeBytes, mtimeIso } = await computeSha256AndReadHead(
    validatedPath,
    maxHead
  );

  if (imageMime && sizeBytes <= MAX_IMAGE_PREVIEW_BYTES) {
    return {
      path: validatedPath,
      fileName,
      extension: ext,
      sizeBytes,
      modifiedAt: mtimeIso,
      sha256,
      previewKind: "image",
      imageDataUrl: `data:${imageMime};base64,${head.toString("base64")}`,
      truncated: false,
    };
  }

  if (TEXT_EXTENSIONS.has(ext) || (!imageMime && sizeBytes <= 256 * 1024 && looksLikeUtf8Text(head))) {
    const textPreview = head.toString("utf8").replace(/\r\n/g, "\n");
    const lineCount = textPreview.length > 0 ? textPreview.split("\n").length : 0;
    return {
      path: validatedPath,
      fileName,
      extension: ext,
      sizeBytes,
      modifiedAt: mtimeIso,
      sha256,
      previewKind: "text",
      textPreview,
      lineCount,
      truncated: sizeBytes > MAX_TEXT_PREVIEW_BYTES,
    };
  }

  return {
    path: validatedPath,
    fileName,
    extension: ext,
    sizeBytes,
    modifiedAt: mtimeIso,
    sha256,
    previewKind: "binary",
    truncated: false,
    note:
      imageMime && sizeBytes > MAX_IMAGE_PREVIEW_BYTES
        ? "Ukuran gambar > 3 MB — diverifikasi penuh melalui pembandingan byte-per-byte & SHA-256."
        : `File biner (${ext || "tanpa ekstensi"}) — diverifikasi presisi byte-per-byte & sidik jari SHA-256 penuh.`,
  };
}

/**
 * Membaca & memverifikasi kesamaan 2 file secara langsung di dalam batas P0 PathGuard.
 * Menggabungkan pratinjau isi (teks/gambar/metadata) + pengecekan byte-per-byte langsung.
 */
export async function previewCompareSandboxFiles(options: {
  leftPath: string;
  rightPath: string;
  pathGuard: PathGuard;
}): Promise<FileComparePreviewResult> {
  const [validLeft, validRight] = await Promise.all([
    options.pathGuard.validatePathStrict(options.leftPath),
    options.pathGuard.validatePathStrict(options.rightPath),
  ]);

  const [left, right, firstDiffByteOffset] = await Promise.all([
    buildSingleFilePreview(validLeft),
    buildSingleFilePreview(validRight),
    findFirstDifferingByteOffset(validLeft, validRight),
  ]);

  const sameSize = left.sizeBytes === right.sizeBytes;
  const sameSha256 = left.sha256 === right.sha256;
  const byteIdentical = firstDiffByteOffset === null && sameSize && sameSha256;

  return {
    left,
    right,
    byteIdentical,
    sameSize,
    sameSha256,
    firstDiffByteOffset,
    verdictTitle: byteIdentical
      ? "TERVERIFIKASI 100% IDENTIK BYTE-PER-BYTE"
      : "PERHATIAN: ISI FILE BERBEDA!",
    verdictDetail: byteIdentical
      ? `Seluruh ${left.sizeBytes.toLocaleString("id-ID")} byte dan sidik jari SHA-256 kedua file cocok 100% tanpa 1 karakter pun yang berbeda.`
      : firstDiffByteOffset !== null
        ? `Ditemukan perbedaan mulai pada byte ke-${firstDiffByteOffset.toLocaleString("id-ID")}. Jangan pindahkan jika keduanya Anda perlukan.`
        : "Ukuran atau hash kedua file tidak sama.",
  };
}
