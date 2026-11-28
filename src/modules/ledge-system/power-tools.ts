import { type ChildProcess, spawn } from "node:child_process";
import crypto from "node:crypto";
import dns from "node:dns";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";

export interface DevPortEntry {
  port: number;
  pid: number;
  processName: string;
  address: string;
}

export interface NetworkDiagResult {
  localIpv4: string;
  ssid: string;
  dnsServers: string[];
  cloudflareMs: number | null;
  googleMs: number | null;
  jitterMs: number;
  status: "Stabil" | "Lambat" | "Offline";
}

const PROTECTED_PROCESS_NAMES = new Set([
  "system",
  "idle",
  "smss",
  "csrss",
  "wininit",
  "services",
  "lsass",
  "svchost",
  "winlogon",
  "dwm",
  "explorer",
  "fontdrvhost",
  "spoolsv",
]);

function execPowerShellSafe(script: string, timeoutMs = 8000): Promise<string> {
  return new Promise((resolve) => {
    if (process.platform !== "win32") {
      resolve("");
      return;
    }
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script],
      { stdio: ["ignore", "pipe", "ignore"], windowsHide: true }
    );
    let out = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      resolve(out.trim());
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out.trim());
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
  });
}

function execBinarySafe(bin: string, args: string[], timeoutMs = 3500): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let out = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      resolve(out.trim());
    }, timeoutMs);
    child.stdout.on("data", (c: Buffer) => {
      out += c.toString("utf8");
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out.trim());
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
  });
}

/**
 * 1. Offline Image / Screenshot OCR using built-in Windows 10/11 WinRT OcrEngine (0 MB download!)
 */
export async function runWindowsOfflineOcr(imageBase64: string): Promise<{ text: string; lines: number }> {
  const cleanedB64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "").trim();
  const buf = Buffer.from(cleanedB64, "base64");
  if (buf.length === 0 || buf.length > 15 * 1024 * 1024) {
    throw new Error("Ukuran gambar tidak valid (maksimal 15 MB).");
  }

  const tmpFile = path.join(os.tmpdir(), `aiku_ocr_${crypto.randomBytes(8).toString("hex")}.png`);
  await fs.writeFile(tmpFile, buf);

  const escapedPath = tmpFile.replace(/'/g, "''");
  const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]

function Await($WinRtTask, $ResultType) {
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
  })[0]
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('${escapedPath}')) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) {
  $lang = New-Object Windows.Globalization.Language('en-US')
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
}
$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$stream.Dispose()
$lines = @($res.Lines | ForEach-Object { $_.Text })
($lines -join "\`n")
`;

  try {
    const text = await execPowerShellSafe(psScript, 10000);
    const trimmed = text.trim();
    const lines = trimmed ? trimmed.split(/\r?\n/).length : 0;
    return { text: trimmed, lines };
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

/**
 * 2. Dev Port & Process Manager (List & 1-Click Safe Kill)
 */
export async function listListeningDevPorts(): Promise<DevPortEntry[]> {
  const script = `
$ErrorActionPreference = 'SilentlyContinue'
$conns = Get-NetTCPConnection -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess
$procs = @{}
Get-Process | ForEach-Object { $procs[$_.Id] = $_.ProcessName }
$out = foreach ($c in $conns) {
  $pName = $procs[[int]$c.OwningProcess]
  if (-not $pName) { $pName = 'unknown' }
  [PSCustomObject]@{
    port = [int]$c.LocalPort
    pid = [int]$c.OwningProcess
    processName = [string]$pName
    address = [string]$c.LocalAddress
  }
}
$out | Sort-Object port -Unique | ConvertTo-Json -Compress
`;
  const raw = await execPowerShellSafe(script, 5000);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as DevPortEntry | DevPortEntry[];
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter(
        (x) =>
          typeof x.port === "number" &&
          typeof x.pid === "number" &&
          x.pid > 4 &&
          !PROTECTED_PROCESS_NAMES.has(String(x.processName || "").toLowerCase())
      )
      .slice(0, 80);
  } catch {
    return [];
  }
}

export async function killDevPortProcess(pid: number): Promise<{ ok: boolean; message: string }> {
  const safePid = Math.floor(pid);
  if (!Number.isFinite(safePid) || safePid <= 4 || safePid === process.pid) {
    throw new Error("PID sistem dilindungi dan tidak boleh dihentikan.");
  }

  const checkName = await execPowerShellSafe(
    `(Get-Process -Id ${safePid} -ErrorAction SilentlyContinue).ProcessName`,
    3000
  );
  const cleanName = checkName.trim();
  if (!cleanName) {
    return { ok: false, message: `Proses PID ${safePid} sudah berhenti.` };
  }
  if (PROTECTED_PROCESS_NAMES.has(cleanName.toLowerCase())) {
    throw new Error(`Proses sistem "${cleanName}" dilindungi demi keamanan Windows.`);
  }

  process.kill(safePid);
  return { ok: true, message: `Proses ${cleanName} (PID ${safePid}) berhasil dihentikan.` };
}

/**
 * 3. Network Ping, Jitter, Local IPv4 & Wi-Fi SSID Diagnostics
 */
function measureTcpLatencyMs(host: string, port = 443, timeoutMs = 1800): Promise<number | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const sock = net.createConnection({ host, port });
    let settled = false;
    const finish = (val: number | null): void => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(val);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(Math.round(performance.now() - start)));
    sock.once("timeout", () => finish(null));
    sock.once("error", () => finish(null));
  });
}

export async function runNetworkDiagnostics(): Promise<NetworkDiagResult> {
  // Local IPv4
  let localIpv4 = "127.0.0.1";
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === "IPv4" && !iface.internal) {
        localIpv4 = iface.address;
        break;
      }
    }
    if (localIpv4 !== "127.0.0.1") break;
  }

  const dnsServers = dns.getServers().slice(0, 3);

  const [wlanOut, cf1, cf2, gg1] = await Promise.all([
    process.platform === "win32" ? execBinarySafe("netsh", ["wlan", "show", "interfaces"], 2500) : Promise.resolve(""),
    measureTcpLatencyMs("1.1.1.1", 443),
    measureTcpLatencyMs("1.1.1.1", 443),
    measureTcpLatencyMs("8.8.8.8", 443),
  ]);

  let ssid = "Ethernet / LAN";
  const ssidMatch = wlanOut.match(/^\s*SSID\s*:\s*(.+)$/m);
  if (ssidMatch?.[1]) {
    ssid = ssidMatch[1].trim();
  }

  const samples = [cf1, cf2, gg1].filter((x): x is number => x !== null);
  const cloudflareMs = cf1 ?? cf2;
  const googleMs = gg1;
  let jitterMs = 0;
  if (samples.length >= 2) {
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    jitterMs = max - min;
  }

  const best = samples.length > 0 ? Math.min(...samples) : null;
  const status: NetworkDiagResult["status"] =
    best === null ? "Offline" : best <= 85 ? "Stabil" : "Lambat";

  return {
    localIpv4,
    ssid,
    dnsServers,
    cloudflareMs,
    googleMs,
    jitterMs,
    status,
  };
}

/**
 * 4. Local PDF Merger & Page Splitter (100% Offline via pdf-lib)
 */
export async function mergeLocalPdfs(filesBase64: string[]): Promise<{ pdfBase64: string; totalPages: number }> {
  if (filesBase64.length < 2) {
    throw new Error("Pilih minimal 2 file PDF untuk digabungkan.");
  }
  const merged = await PDFDocument.create();
  for (const raw of filesBase64.slice(0, 20)) {
    const clean = raw.replace(/^data:application\/pdf;base64,/, "").trim();
    const srcDoc = await PDFDocument.load(Buffer.from(clean, "base64"), { ignoreEncryption: true });
    const copied = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  const outBytes = await merged.save();
  return {
    pdfBase64: Buffer.from(outBytes).toString("base64"),
    totalPages: merged.getPageCount(),
  };
}

function parsePageRangeSpec(spec: string, maxPages: number): number[] {
  const indices: number[] = [];
  const seen = new Set<number>();
  const parts = spec.split(",").map((s) => s.trim()).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(maxPages, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(maxPages, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else if (/^\d+$/.test(part)) {
      const p = Math.max(1, Math.min(maxPages, Number(part)));
      if (!seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    }
  }
  return indices;
}

export async function splitLocalPdf(
  pdfBase64: string,
  rangeSpec: string
): Promise<{ pdfBase64: string; extractedPages: number; originalPages: number }> {
  const clean = pdfBase64.replace(/^data:application\/pdf;base64,/, "").trim();
  const srcDoc = await PDFDocument.load(Buffer.from(clean, "base64"), { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const indices = parsePageRangeSpec(rangeSpec, total);
  if (indices.length === 0) {
    throw new Error(`Rentang halaman tidak valid (dokumen memiliki ${total} halaman, contoh: 1-3, 5).`);
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, indices);
  for (const page of copied) {
    outDoc.addPage(page);
  }
  const outBytes = await outDoc.save();
  return {
    pdfBase64: Buffer.from(outBytes).toString("base64"),
    extractedPages: outDoc.getPageCount(),
    originalPages: total,
  };
}

/**
 * 5. Screen Recorder Studio Pro (GPU Hardware Encoding AMF/NVENC/QSV + Pause/Resume + Region + GIF)
 * Bebas popup browser "Choose what to share", hemat CPU (~1-3%), & kompatibel penuh dengan Tauri Stealth!
 */
export type ScreenRecordFormat = "mp4" | "gif" | "mkv";
export type ScreenRecordEncoderPref = "auto" | "gpu" | "cpu";
export type ScreenRecordTargetMode = "desktop" | "window" | "region";

export interface ScreenRecordRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScreenEncoderInfo {
  id: string;
  label: string;
  isHardware: boolean;
}

export interface SavedRecordingEntry {
  fileName: string;
  filePath: string;
  format: string;
  sizeBytes: number;
  modifiedAt: string;
  mtimeMs: number;
}

export interface ScreenRecordCapabilities {
  ffmpegAvailable: boolean;
  bestEncoder: ScreenEncoderInfo;
  encoders: ScreenEncoderInfo[];
  audioDevices: string[];
  recordingsDir: string;
}

interface ActiveNativeRecordingSession {
  sessionId: string;
  ffmpegBin: string;
  stagingDir: string;
  finalFilePath: string;
  finalFileName: string;
  format: ScreenRecordFormat;
  fps: number;
  height: number;
  bitrate: number;
  drawMouse: boolean;
  voiceClarity: boolean;
  targetMode: ScreenRecordTargetMode;
  windowTitle: string;
  region: ScreenRecordRegion | null;
  audioDevice: string | null;
  encoder: ScreenEncoderInfo;
  segments: string[];
  proc: ChildProcess | null;
  activeSegmentPath: string | null;
  status: "recording" | "paused" | "finalizing";
  accumulatedMs: number;
  segmentStartedAtMs: number;
  lastStderr: string;
}

let activeNativeRec: ActiveNativeRecordingSession | null = null;
let cachedEncoders: ScreenEncoderInfo[] | null = null;
let cachedAudioDevices: { items: string[]; fetchedAtMs: number } | null = null;

const CPU_FALLBACK_ENCODER: ScreenEncoderInfo = {
  id: "libx264",
  label: "CPU UltraFast (x264)",
  isHardware: false,
};

const HARDWARE_ENCODER_CANDIDATES: ScreenEncoderInfo[] = [
  { id: "h264_nvenc", label: "NVIDIA NVENC (GPU)", isHardware: true },
  { id: "h264_amf", label: "AMD Radeon AMF (GPU)", isHardware: true },
  { id: "h264_qsv", label: "Intel QuickSync (GPU)", isHardware: true },
  { id: "h264_mf", label: "Media Foundation (HW)", isHardware: true },
];

export function defaultRecordingsDir(): string {
  return path.join(os.homedir(), "Videos", "aiku-recordings");
}

function resolveFfmpegExecutable(): string | null {
  if (process.platform !== "win32") return "ffmpeg";
  const localAppData = process.env["LOCALAPPDATA"] ?? "";
  const candidates = [
    path.join(localAppData, "Microsoft", "WinGet", "Links", "ffmpeg.exe"),
    "C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe",
    "C:\\ffmpeg\\bin\\ffmpeg.exe",
  ];
  for (const c of candidates) {
    if (c && fsSync.existsSync(c)) return c;
  }
  return "ffmpeg";
}

export function sanitizeCaptureRegion(raw?: Partial<ScreenRecordRegion> | null): ScreenRecordRegion {
  const evenClamp = (val: number, min: number, max: number): number => {
    const clamped = Math.min(max, Math.max(min, Math.round(val)));
    return clamped % 2 === 0 ? clamped : clamped - 1;
  };
  const x = Math.max(0, Math.min(7600, Math.round(Number(raw?.x ?? 0) || 0)));
  const y = Math.max(0, Math.min(4300, Math.round(Number(raw?.y ?? 0) || 0)));
  const width = evenClamp(Number(raw?.width ?? 1280) || 1280, 64, 7680);
  const height = evenClamp(Number(raw?.height ?? 720) || 720, 64, 4320);
  return { x, y, width, height };
}

export function buildEncoderVideoArgs(encoderId: string, vfBase: string, bitrate: number): string[] {
  const br = String(bitrate);
  const buf = String(bitrate * 2);
  switch (encoderId) {
    case "h264_amf":
      return [
        "-vf",
        `${vfBase},format=nv12`,
        "-c:v",
        "h264_amf",
        "-usage",
        "lowlatency",
        "-quality",
        "balanced",
        "-b:v",
        br,
        "-maxrate",
        br,
        "-bufsize",
        buf,
      ];
    case "h264_nvenc":
      return [
        "-vf",
        `${vfBase},format=yuv420p`,
        "-c:v",
        "h264_nvenc",
        "-preset",
        "p3",
        "-tune",
        "ull",
        "-b:v",
        br,
        "-maxrate",
        br,
        "-bufsize",
        buf,
      ];
    case "h264_qsv":
      return [
        "-vf",
        `${vfBase},format=nv12`,
        "-c:v",
        "h264_qsv",
        "-preset",
        "veryfast",
        "-b:v",
        br,
        "-maxrate",
        br,
        "-bufsize",
        buf,
      ];
    case "h264_mf":
      return ["-vf", `${vfBase},format=nv12`, "-c:v", "h264_mf", "-b:v", br];
    default:
      return [
        "-vf",
        `${vfBase},format=yuv420p`,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-tune",
        "zerolatency",
        "-threads",
        "4",
        "-b:v",
        br,
        "-maxrate",
        br,
        "-bufsize",
        buf,
      ];
  }
}

function runFfmpegJob(
  ffmpegBin: string,
  args: string[],
  timeoutMs = 30000
): Promise<{ ok: boolean; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(ffmpegBin, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      resolve({ ok, stderr: stderr.trim() });
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      finish(false);
    }, timeoutMs);

    child.stderr?.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString("utf8")).slice(-1200);
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      stderr = err.message;
      finish(false);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      finish(code === 0);
    });
  });
}

async function probeAvailableVideoEncoders(ffmpegBin: string): Promise<ScreenEncoderInfo[]> {
  if (cachedEncoders) return cachedEncoders;

  const baseCheck = await runFfmpegJob(ffmpegBin, ["-version"], 2500);
  if (!baseCheck.ok) {
    return [];
  }

  const probeChecks = await Promise.all(
    HARDWARE_ENCODER_CANDIDATES.map(async (cand) => {
      const encArgs = buildEncoderVideoArgs(cand.id, "scale=256:144:flags=fast_bilinear", 2_000_000);
      const res = await runFfmpegJob(
        ffmpegBin,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-f",
          "lavfi",
          "-i",
          "testsrc=size=256x144:rate=30",
          "-frames:v",
          "2",
          ...encArgs,
          "-f",
          "null",
          "-",
        ],
        2500
      );
      return res.ok ? cand : null;
    })
  );

  const detected = probeChecks.filter((x): x is ScreenEncoderInfo => x !== null);
  detected.push(CPU_FALLBACK_ENCODER);
  cachedEncoders = detected;
  return detected;
}

function listDirectShowAudioDevices(ffmpegBin: string): Promise<string[]> {
  if (cachedAudioDevices && Date.now() - cachedAudioDevices.fetchedAtMs < 20_000) {
    return Promise.resolve(cachedAudioDevices.items);
  }
  return new Promise((resolve) => {
    const child = spawn(ffmpegBin, ["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"], {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      resolve([]);
    }, 2500);
    child.stderr?.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });
    child.once("error", () => {
      clearTimeout(timer);
      resolve([]);
    });
    child.once("close", () => {
      clearTimeout(timer);
      const found: string[] = [];
      const seen = new Set<string>();
      const regex = /"([^"]+)"\s*\(audio\)/gi;
      let match: RegExpExecArray | null = null;
      while ((match = regex.exec(stderr)) !== null) {
        const name = (match[1] ?? "").trim();
        if (!name || name.startsWith("@device_") || seen.has(name)) continue;
        seen.add(name);
        found.push(name);
      }
      cachedAudioDevices = { items: found, fetchedAtMs: Date.now() };
      resolve(found);
    });
  });
}

export async function getScreenRecordCapabilities(): Promise<ScreenRecordCapabilities> {
  const recordingsDir = defaultRecordingsDir();
  const ffmpegBin = resolveFfmpegExecutable();
  if (!ffmpegBin) {
    return {
      ffmpegAvailable: false,
      bestEncoder: CPU_FALLBACK_ENCODER,
      encoders: [],
      audioDevices: [],
      recordingsDir,
    };
  }
  const [encoders, audioDevices] = await Promise.all([
    probeAvailableVideoEncoders(ffmpegBin),
    listDirectShowAudioDevices(ffmpegBin),
  ]);
  if (encoders.length === 0) {
    return {
      ffmpegAvailable: false,
      bestEncoder: CPU_FALLBACK_ENCODER,
      encoders: [],
      audioDevices: [],
      recordingsDir,
    };
  }
  return {
    ffmpegAvailable: true,
    bestEncoder: encoders[0] ?? CPU_FALLBACK_ENCODER,
    encoders,
    audioDevices,
    recordingsDir,
  };
}

export interface RecordableWindow {
  title: string;
  processName: string;
}

export async function listRecordableWindows(): Promise<RecordableWindow[]> {
  if (process.platform !== "win32") return [];
  const ps = `
$ErrorActionPreference='SilentlyContinue'
$items = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) } |
  Select-Object @{N='processName';E={$_.ProcessName}}, @{N='title';E={$_.MainWindowTitle}}
if ($null -eq $items) { '[]' } else { @($items) | ConvertTo-Json -Compress }
`.trim();
  try {
    const raw = await execPowerShellSafe(ps, 3500);
    const parsed = JSON.parse(raw || "[]") as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const seen = new Set<string>();
    const out: RecordableWindow[] = [];
    for (const row of arr) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const title = String(r["title"] ?? "").trim();
      const processName = String(r["processName"] ?? "").trim();
      if (!title || /^aiku/i.test(title) || seen.has(title)) continue;
      seen.add(title);
      out.push({ title, processName });
    }
    return out.slice(0, 30);
  } catch {
    return [];
  }
}

function buildSegmentCaptureArgs(session: ActiveNativeRecordingSession, segmentPath: string): string[] {
  const args: string[] = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-thread_queue_size",
    "512",
    "-f",
    "gdigrab",
    "-framerate",
    String(session.fps),
    "-draw_mouse",
    session.drawMouse ? "1" : "0",
  ];

  if (session.targetMode === "region" && session.region) {
    args.push(
      "-offset_x",
      String(session.region.x),
      "-offset_y",
      String(session.region.y),
      "-video_size",
      `${session.region.width}x${session.region.height}`,
      "-i",
      "desktop"
    );
  } else if (session.targetMode === "window" && session.windowTitle) {
    args.push("-i", `title=${session.windowTitle}`);
  } else {
    args.push("-i", "desktop");
  }

  if (session.audioDevice) {
    args.push("-thread_queue_size", "512", "-f", "dshow", "-i", `audio=${session.audioDevice}`);
  }

  const vfBase =
    session.height > 0 && session.targetMode !== "region"
      ? `scale=-2:${session.height}:flags=fast_bilinear`
      : "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=fast_bilinear";

  args.push(...buildEncoderVideoArgs(session.encoder.id, vfBase, session.bitrate));

  if (session.audioDevice) {
    if (session.voiceClarity) {
      args.push("-af", "highpass=f=80,lowpass=f=14500");
    }
    args.push("-c:a", "aac", "-b:a", "128k");
  }

  args.push(segmentPath);
  return args;
}

async function closeFfmpegProcessGracefully(proc: ChildProcess): Promise<void> {
  if (proc.exitCode !== null || proc.killed) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve();
    };
    const killTimer = setTimeout(() => {
      try {
        proc.kill();
      } catch {}
      finish();
    }, 4500);

    proc.once("exit", () => {
      clearTimeout(killTimer);
      finish();
    });

    try {
      proc.stdin?.write("q\n");
      proc.stdin?.end();
    } catch {
      try {
        proc.kill();
      } catch {}
    }
  });
}

async function spawnRecordingSegment(session: ActiveNativeRecordingSession): Promise<void> {
  const segIndex = String(session.segments.length + 1).padStart(3, "0");
  const segPath = path.join(session.stagingDir, `part_${segIndex}.mkv`);

  const trySpawnOnce = async (): Promise<string | null> => {
    const args = buildSegmentCaptureArgs(session, segPath);
    const proc = spawn(session.ffmpegBin, args, {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "ignore", "pipe"],
    });

    session.proc = proc;
    session.activeSegmentPath = segPath;
    session.segmentStartedAtMs = Date.now();
    session.lastStderr = "";

    proc.stderr?.on("data", (buf: Buffer) => {
      session.lastStderr = (session.lastStderr + buf.toString("utf8")).slice(-800);
    });

    let earlyExitError: string | null = null;
    proc.once("error", (err) => {
      earlyExitError = err.message;
      if (session.proc === proc) session.proc = null;
    });
    proc.once("exit", (code) => {
      if (code !== 0 && code !== null && session.status === "recording" && session.proc === proc) {
        earlyExitError = session.lastStderr.trim() || `ffmpeg keluar dengan kode ${code}`;
      }
      if (session.proc === proc) {
        session.proc = null;
      }
    });

    await new Promise((r) => setTimeout(r, 420));
    return earlyExitError;
  };

  let errMsg = await trySpawnOnce();
  if (errMsg && session.encoder.isHardware) {
    // Fallback mulus otomatis ke CPU UltraFast bila driver GPU menolak kombinasi resolusi tertentu
    session.encoder = CPU_FALLBACK_ENCODER;
    errMsg = await trySpawnOnce();
  }

  if (errMsg) {
    throw new Error(`Gagal memulai perekaman layar: ${errMsg}`);
  }

  session.segments.push(segPath);
  session.status = "recording";
}

export async function startNativeScreenRecord(opts: {
  fps: number;
  height: number;
  bitrate: number;
  audioMode: "mic" | "system" | "both" | "none";
  audioDevice?: string;
  voiceClarity?: boolean;
  drawMouse?: boolean;
  format?: ScreenRecordFormat;
  encoderPreference?: ScreenRecordEncoderPref;
  targetMode?: ScreenRecordTargetMode;
  windowTitle?: string;
  region?: ScreenRecordRegion;
}): Promise<{
  recording: boolean;
  paused: boolean;
  filePath: string;
  fileName: string;
  format: ScreenRecordFormat;
  audioAttached: boolean;
  encoderLabel: string;
  isHardware: boolean;
}> {
  if (activeNativeRec !== null) {
    return {
      recording: activeNativeRec.status === "recording",
      paused: activeNativeRec.status === "paused",
      filePath: activeNativeRec.finalFilePath,
      fileName: activeNativeRec.finalFileName,
      format: activeNativeRec.format,
      audioAttached: Boolean(activeNativeRec.audioDevice),
      encoderLabel: activeNativeRec.encoder.label,
      isHardware: activeNativeRec.encoder.isHardware,
    };
  }

  const caps = await getScreenRecordCapabilities();
  const ffmpegBin = resolveFfmpegExecutable();
  if (!ffmpegBin || !caps.ffmpegAvailable) {
    throw new Error("ffmpeg tidak ditemukan. Instal via terminal: winget install Gyan.FFmpeg");
  }

  const outDir = caps.recordingsDir;
  const sessionId = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const stagingDir = path.join(outDir, ".staging", sessionId);
  await fs.mkdir(stagingDir, { recursive: true });

  const format: ScreenRecordFormat = opts.format ?? "mp4";
  const fps = Math.min(60, Math.max(12, Math.round(opts.fps || (format === "gif" ? 15 : 30))));
  const bitrate = Math.min(30_000_000, Math.max(1_000_000, Math.round(opts.bitrate || 6_000_000)));
  const height = Math.max(0, Math.round(opts.height ?? 1080));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const finalFileName = `aiku-rec-${stamp}-${fps}fps.${format}`;
  const finalFilePath = path.join(outDir, finalFileName);

  const pref = opts.encoderPreference ?? "auto";
  const chosenEncoder =
    pref === "cpu"
      ? CPU_FALLBACK_ENCODER
      : caps.encoders.find((e) => e.isHardware) ?? CPU_FALLBACK_ENCODER;

  let chosenAudio: string | null = null;
  if (opts.audioMode !== "none" && format !== "gif") {
    const requestedDev = opts.audioDevice?.trim();
    if (requestedDev && caps.audioDevices.includes(requestedDev)) {
      chosenAudio = requestedDev;
    } else {
      chosenAudio = caps.audioDevices[0] ?? null;
    }
  }

  const targetMode: ScreenRecordTargetMode = opts.targetMode ?? "desktop";
  const region = targetMode === "region" ? sanitizeCaptureRegion(opts.region) : null;

  const session: ActiveNativeRecordingSession = {
    sessionId,
    ffmpegBin,
    stagingDir,
    finalFilePath,
    finalFileName,
    format,
    fps,
    height,
    bitrate,
    drawMouse: opts.drawMouse !== false,
    voiceClarity: opts.voiceClarity !== false,
    targetMode,
    windowTitle: (opts.windowTitle ?? "").trim(),
    region,
    audioDevice: chosenAudio,
    encoder: chosenEncoder,
    segments: [],
    proc: null,
    activeSegmentPath: null,
    status: "recording",
    accumulatedMs: 0,
    segmentStartedAtMs: Date.now(),
    lastStderr: "",
  };

  activeNativeRec = session;
  try {
    await spawnRecordingSegment(session);
  } catch (err) {
    activeNativeRec = null;
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }

  return {
    recording: true,
    paused: false,
    filePath: finalFilePath,
    fileName: finalFileName,
    format,
    audioAttached: Boolean(chosenAudio),
    encoderLabel: session.encoder.label,
    isHardware: session.encoder.isHardware,
  };
}

export async function pauseNativeScreenRecord(): Promise<{
  paused: boolean;
  elapsedMs: number;
}> {
  const rec = activeNativeRec;
  if (!rec) {
    throw new Error("Tidak ada perekaman layar yang sedang aktif.");
  }
  if (rec.status === "paused") {
    return { paused: true, elapsedMs: rec.accumulatedMs };
  }
  if (rec.proc) {
    const proc = rec.proc;
    rec.proc = null;
    rec.status = "paused";
    rec.accumulatedMs += Math.max(0, Date.now() - rec.segmentStartedAtMs);
    await closeFfmpegProcessGracefully(proc);
  }
  return { paused: true, elapsedMs: rec.accumulatedMs };
}

export async function resumeNativeScreenRecord(): Promise<{
  recording: boolean;
  paused: boolean;
  elapsedMs: number;
  encoderLabel: string;
}> {
  const rec = activeNativeRec;
  if (!rec) {
    throw new Error("Tidak ada sesi rekaman untuk dilanjutkan.");
  }
  if (rec.status === "recording") {
    return {
      recording: true,
      paused: false,
      elapsedMs: rec.accumulatedMs + Math.max(0, Date.now() - rec.segmentStartedAtMs),
      encoderLabel: rec.encoder.label,
    };
  }
  await spawnRecordingSegment(rec);
  return {
    recording: true,
    paused: false,
    elapsedMs: rec.accumulatedMs,
    encoderLabel: rec.encoder.label,
  };
}

export async function getNativeScreenRecordStatus(): Promise<{
  active: boolean;
  recording: boolean;
  paused: boolean;
  elapsedMs: number;
  sizeBytes: number;
  segmentsCount: number;
  encoderLabel: string;
  isHardware: boolean;
  format: ScreenRecordFormat;
  fps: number;
  targetMode: ScreenRecordTargetMode;
  fileName: string;
  filePath: string;
  audioAttached: boolean;
}> {
  const rec = activeNativeRec;
  if (!rec) {
    return {
      active: false,
      recording: false,
      paused: false,
      elapsedMs: 0,
      sizeBytes: 0,
      segmentsCount: 0,
      encoderLabel: "",
      isHardware: false,
      format: "mp4",
      fps: 30,
      targetMode: "desktop",
      fileName: "",
      filePath: "",
      audioAttached: false,
    };
  }

  const liveDelta = rec.status === "recording" ? Math.max(0, Date.now() - rec.segmentStartedAtMs) : 0;
  let totalBytes = 0;
  for (const seg of rec.segments) {
    try {
      const st = await fs.stat(seg);
      totalBytes += st.size;
    } catch {}
  }

  return {
    active: true,
    recording: rec.status === "recording",
    paused: rec.status === "paused",
    elapsedMs: rec.accumulatedMs + liveDelta,
    sizeBytes: totalBytes,
    segmentsCount: rec.segments.length,
    encoderLabel: rec.encoder.label,
    isHardware: rec.encoder.isHardware,
    format: rec.format,
    fps: rec.fps,
    targetMode: rec.targetMode,
    fileName: rec.finalFileName,
    filePath: rec.finalFilePath,
    audioAttached: Boolean(rec.audioDevice),
  };
}

async function convertVideoToAdaptiveGif(
  ffmpegBin: string,
  srcPath: string,
  destGifPath: string,
  fpsCap = 15,
  maxDurationSec?: number
): Promise<boolean> {
  const durationArgs = maxDurationSec && maxDurationSec > 0 ? ["-t", String(maxDurationSec)] : [];
  const paletteVf = `fps=${Math.min(20, Math.max(8, fpsCap))},scale='min(960,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
  const res = await runFfmpegJob(
    ffmpegBin,
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      ...durationArgs,
      "-i",
      srcPath,
      "-vf",
      paletteVf,
      "-loop",
      "0",
      destGifPath,
    ],
    60_000
  );
  return res.ok;
}

export async function stopNativeScreenRecord(): Promise<{
  saved: boolean;
  filePath: string;
  fileName: string;
  format: ScreenRecordFormat;
  sizeBytes: number;
  durationMs: number;
  encoderLabel: string;
}> {
  const rec = activeNativeRec;
  if (!rec) {
    return {
      saved: false,
      filePath: "",
      fileName: "",
      format: "mp4",
      sizeBytes: 0,
      durationMs: 0,
      encoderLabel: "",
    };
  }
  activeNativeRec = null;

  if (rec.proc) {
    const proc = rec.proc;
    rec.proc = null;
    if (rec.status === "recording") {
      rec.accumulatedMs += Math.max(0, Date.now() - rec.segmentStartedAtMs);
    }
    rec.status = "finalizing";
    await closeFfmpegProcessGracefully(proc);
  }

  try {
    const validSegments: string[] = [];
    for (const seg of rec.segments) {
      try {
        const st = await fs.stat(seg);
        if (st.size > 256) validSegments.push(seg);
      } catch {}
    }

    if (validSegments.length === 0) {
      return {
        saved: false,
        filePath: "",
        fileName: "",
        format: rec.format,
        sizeBytes: 0,
        durationMs: rec.accumulatedMs,
        encoderLabel: rec.encoder.label,
      };
    }

    let concatListPath = "";
    if (validSegments.length > 1) {
      concatListPath = path.join(rec.stagingDir, "concat.txt");
      const concatBody = validSegments
        .map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`)
        .join("\n");
      await fs.writeFile(concatListPath, `${concatBody}\n`, "utf8");
    }

    if (rec.format === "mkv") {
      if (validSegments.length === 1 && validSegments[0]) {
        await fs.rename(validSegments[0], rec.finalFilePath);
      } else {
        await runFfmpegJob(rec.ffmpegBin, [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-c",
          "copy",
          rec.finalFilePath,
        ]);
      }
    } else if (rec.format === "mp4") {
      if (validSegments.length === 1 && validSegments[0]) {
        await runFfmpegJob(rec.ffmpegBin, [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          validSegments[0],
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          rec.finalFilePath,
        ]);
      } else {
        await runFfmpegJob(rec.ffmpegBin, [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          rec.finalFilePath,
        ]);
      }
    } else {
      // GIF Animasi (Adaptive Lanczos Palette)
      let mergedVideo = validSegments[0] ?? "";
      if (validSegments.length > 1) {
        mergedVideo = path.join(rec.stagingDir, "merged_src.mkv");
        await runFfmpegJob(rec.ffmpegBin, [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-c",
          "copy",
          mergedVideo,
        ]);
      }
      await convertVideoToAdaptiveGif(rec.ffmpegBin, mergedVideo, rec.finalFilePath, Math.min(rec.fps, 15));
    }

    let sizeBytes = 0;
    try {
      const st = await fs.stat(rec.finalFilePath);
      sizeBytes = st.size;
    } catch {
      sizeBytes = 0;
    }

    return {
      saved: sizeBytes > 0,
      filePath: rec.finalFilePath,
      fileName: rec.finalFileName,
      format: rec.format,
      sizeBytes,
      durationMs: rec.accumulatedMs,
      encoderLabel: rec.encoder.label,
    };
  } finally {
    await fs.rm(rec.stagingDir, { recursive: true, force: true }).catch(() => {});
  }
}

export function resolveSafeRecordingFile(fileName: string, baseDir = defaultRecordingsDir()): string {
  const trimmed = fileName.trim();
  if (
    !trimmed ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.startsWith(".")
  ) {
    throw new Error("Nama file rekaman tidak valid atau di luar folder rekaman.");
  }
  const ext = path.extname(trimmed).toLowerCase();
  if (![".mp4", ".gif", ".mkv", ".webm"].includes(ext)) {
    throw new Error("Format file rekaman tidak didukung.");
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, trimmed);
  if (path.dirname(resolvedTarget).toLowerCase() !== resolvedBase.toLowerCase()) {
    throw new Error("Akses ke luar folder rekaman ditolak.");
  }
  return resolvedTarget;
}

export async function listSavedRecordings(baseDir = defaultRecordingsDir()): Promise<SavedRecordingEntry[]> {
  try {
    await fs.mkdir(baseDir, { recursive: true });
    const dirents = await fs.readdir(baseDir, { withFileTypes: true });
    const entries: SavedRecordingEntry[] = [];

    for (const d of dirents) {
      if (!d.isFile() || d.name.startsWith(".")) continue;
      const ext = path.extname(d.name).toLowerCase();
      if (![".mp4", ".gif", ".mkv", ".webm"].includes(ext)) continue;
      const fullPath = path.join(baseDir, d.name);
      try {
        const st = await fs.stat(fullPath);
        if (st.size <= 0) continue;
        entries.push({
          fileName: d.name,
          filePath: fullPath,
          format: ext.slice(1).toUpperCase(),
          sizeBytes: st.size,
          modifiedAt: st.mtime.toISOString(),
          mtimeMs: st.mtimeMs,
        });
      } catch {}
    }

    entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return entries.slice(0, 15);
  } catch {
    return [];
  }
}

export async function runSavedRecordingAction(
  opts: {
    fileName: string;
    action: "play" | "reveal" | "to_gif" | "delete";
  },
  baseDir = defaultRecordingsDir()
): Promise<{
  ok: boolean;
  message: string;
  gifFileName?: string;
  sizeBytes?: number;
}> {
  const targetPath = resolveSafeRecordingFile(opts.fileName, baseDir);
  const exists = fsSync.existsSync(targetPath);
  if (!exists) {
    throw new Error(`File "${opts.fileName}" tidak ditemukan.`);
  }

  switch (opts.action) {
    case "play": {
      if (process.platform === "win32") {
        const child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", targetPath], {
          shell: false,
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        child.unref();
      }
      return { ok: true, message: `Memutar ${opts.fileName}` };
    }

    case "reveal": {
      await openRecordingsFolder(targetPath);
      return { ok: true, message: `Membuka lokasi ${opts.fileName}` };
    }

    case "delete": {
      await fs.unlink(targetPath);
      return { ok: true, message: `Rekaman ${opts.fileName} dihapus.` };
    }

    case "to_gif": {
      const ext = path.extname(opts.fileName).toLowerCase();
      if (ext === ".gif") {
        return { ok: true, message: "File ini sudah berformat GIF.", gifFileName: opts.fileName };
      }
      const ffmpegBin = resolveFfmpegExecutable();
      if (!ffmpegBin) {
        throw new Error("ffmpeg tidak ditemukan untuk konversi GIF.");
      }
      const stem = opts.fileName.slice(0, -ext.length);
      const gifFileName = `${stem}.gif`;
      const gifPath = resolveSafeRecordingFile(gifFileName, baseDir);
      const ok = await convertVideoToAdaptiveGif(ffmpegBin, targetPath, gifPath, 14, 30);
      if (!ok || !fsSync.existsSync(gifPath)) {
        throw new Error("Gagal mengonversi video menjadi GIF.");
      }
      const st = await fs.stat(gifPath);
      return {
        ok: true,
        message: `GIF berhasil dibuat: ${gifFileName}`,
        gifFileName,
        sizeBytes: st.size,
      };
    }
  }
}

export async function openRecordingsFolder(filePath?: string): Promise<{ opened: boolean }> {
  const outDir = defaultRecordingsDir();
  await fs.mkdir(outDir, { recursive: true });
  const target = filePath && fsSync.existsSync(filePath) ? filePath : outDir;
  if (process.platform === "win32") {
    const args = target === filePath ? [`/select,${target}`] : [target];
    const child = spawn("explorer.exe", args, {
      shell: false,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
  }
  return { opened: true };
}
