import { type ChildProcess, spawn, spawnSync } from "node:child_process";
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
export type ScreenRecordTargetMode = "desktop" | "window" | "region" | "freeform";
export type SnipPickerMode = "rect" | "freeform" | "window" | "fullscreen";
export type SnipCaptureKind = "video" | "snip";
export type ScreenRecordWebcamPosition = "br" | "bl" | "tr" | "tl";
export type ScreenRecordRateControl = "cqp" | "cbr";
export type ScreenRecordQualityProfile = "light" | "balanced" | "gaming" | "ultra";
export type ScreenRecordCaptureBackend = "wgc-mf" | "dxgi" | "gdigrab";
export type ScreenRecordZoomMode = "off" | "auto" | "hotkey" | "always";
export type ScreenRecordZoomSpeed = "slow" | "balanced" | "fast";

export interface ScreenDisplayInfo {
  index: number;
  name: string;
  primary: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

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
  ddagrabAvailable: boolean;
  nativeEngineAvailable: boolean;
  wgcAvailable: boolean;
  systemAudioAvailable: boolean;
  bestEncoder: ScreenEncoderInfo;
  encoders: ScreenEncoderInfo[];
  audioDevices: string[];
  videoDevices: string[];
  displays: ScreenDisplayInfo[];
  recordingsDir: string;
}

export interface StudioSceneSpec {
  id: string;
  name: string;
  targetMode: ScreenRecordTargetMode;
  displayIndex?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  windowTitle?: string;
  windowHwnd?: number;
  maskPath?: string;
  zoomMode?: ScreenRecordZoomMode;
  zoomScale?: number;
  zoomSpeed?: ScreenRecordZoomSpeed;
}

interface ActiveNativeRecordingSession {
  sessionId: string;
  engineKind: "native-mf" | "ffmpeg";
  ffmpegBin: string;
  nativeMp4SourcePath: string | null;
  stagingDir: string;
  finalFilePath: string;
  finalFileName: string;
  format: ScreenRecordFormat;
  fps: number;
  height: number;
  bitrate: number;
  rateControl: ScreenRecordRateControl;
  qualityCqp: number;
  qualityProfile: ScreenRecordQualityProfile;
  captureBackend: ScreenRecordCaptureBackend;
  displayIndex: number;
  drawMouse: boolean;
  voiceClarity: boolean;
  targetMode: ScreenRecordTargetMode;
  windowTitle: string;
  windowHwnd: number;
  maskPath: string | null;
  zoomMode: ScreenRecordZoomMode;
  zoomScale: number;
  zoomSpeed: ScreenRecordZoomSpeed;
  zoomLatched: boolean;
  scenes: StudioSceneSpec[];
  activeSceneId: string;
  previewOpen: boolean;
  showPreviewInRecord: boolean;
  stopRequestedFromPreview: boolean;
  region: ScreenRecordRegion | null;
  displayRegion: ScreenRecordRegion | null;
  watermarkText: string;
  audioMode: "mic" | "system" | "both" | "none";
  audioDevice: string | null;
  micGain: number;
  desktopAudioDevice: string | null;
  desktopGain: number;
  webcamDevice: string | null;
  webcamPosition: ScreenRecordWebcamPosition;
  webcamScale: number;
  encoder: ScreenEncoderInfo;
  segments: string[];
  proc: ChildProcess | null;
  activeSegmentPath: string | null;
  status: "recording" | "paused" | "finalizing";
  accumulatedMs: number;
  segmentStartedAtMs: number;
  lastStderr: string;
  lastStopJson: {
    saved?: boolean;
    sizeBytes?: number;
    frames?: number;
    durationMs?: number;
    backend?: string;
    previewWasOpen?: boolean;
    previewX?: number;
    previewY?: number;
    previewW?: number;
    previewH?: number;
  } | null;
}

interface StudioPreviewRuntimeState {
  idleProc: ChildProcess | null;
  previewOpen: boolean;
  showPreviewInRecord: boolean;
  activeSceneId: string;
  scenes: StudioSceneSpec[];
  bounds: { x: number; y: number; width: number; height: number } | null;
  pendingStartRequest: boolean;
}

const studioPreviewState: StudioPreviewRuntimeState = {
  idleProc: null,
  previewOpen: false,
  showPreviewInRecord: false,
  activeSceneId: "scene-1",
  scenes: [],
  bounds: null,
  pendingStartRequest: false,
};

export function encodeStudioScenesBase64(scenes: StudioSceneSpec[]): string {
  const normalized = scenes.slice(0, 12).map((s, idx) => {
    const reg = sanitizeCaptureRegion({
      x: s.x ?? 0,
      y: s.y ?? 0,
      width: s.width ?? 1280,
      height: s.height ?? 720,
    });
    return {
      id: String(s.id || `scene-${idx + 1}`).trim().slice(0, 48),
      name: String(s.name || `Scene ${idx + 1}`).trim().slice(0, 40),
      targetMode: s.targetMode || "desktop",
      displayIndex: Math.max(0, Math.trunc(s.displayIndex ?? 0)),
      x: reg.x,
      y: reg.y,
      width: reg.width,
      height: reg.height,
      windowTitle: String(s.windowTitle ?? "").trim().slice(0, 260),
      windowHwnd: Math.max(0, Math.trunc(s.windowHwnd ?? 0)),
      maskPath: String(s.maskPath ?? "").trim().slice(0, 500),
      zoomMode: s.zoomMode ?? "off",
      zoomScale: Math.min(4.0, Math.max(1.2, Number(s.zoomScale ?? 2.0) || 2.0)),
      zoomSpeed: s.zoomSpeed ?? "balanced",
    };
  });
  return Buffer.from(JSON.stringify(normalized), "utf8").toString("base64");
}

let activeNativeRec: ActiveNativeRecordingSession | null = null;
let cachedEncoders: ScreenEncoderInfo[] | null = null;
let cachedDshowDevices: { audio: string[]; video: string[]; fetchedAtMs: number } | null = null;
let cachedDisplays: { items: ScreenDisplayInfo[]; fetchedAtMs: number } | null = null;
let cachedDdagrabAvailable: boolean | null = null;
let cachedNativeProbe: {
  available: boolean;
  wgcSupported: boolean;
  mfHardwareReady: boolean;
  systemAudioAvailable: boolean;
  micAvailable: boolean;
  fetchedAtMs: number;
} | null = null;

const WGC_MF_HARDWARE_ENCODER: ScreenEncoderInfo = {
  id: "wgc_mf_hw",
  label: "WGC D3D11 · Hardware H.264",
  isHardware: true,
};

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

/**
 * Menghitung viewport kamera Zoom-to-Mouse ala OBS Studio dengan Follow Deadzone & Edge Clamping
 */
export function computeObsZoomViewport(opts: {
  srcWidth: number;
  srcHeight: number;
  cursorX: number;
  cursorY: number;
  zoomScale: number;
  prevCamX?: number;
  prevCamY?: number;
  deadzoneRatio?: number;
}): {
  camX: number;
  camY: number;
  viewLeft: number;
  viewTop: number;
  viewWidth: number;
  viewHeight: number;
} {
  const srcW = Math.max(64, opts.srcWidth);
  const srcH = Math.max(64, opts.srcHeight);
  const zoom = Math.max(1.0, Math.min(4.0, opts.zoomScale || 1.0));
  if (zoom <= 1.001) {
    return { camX: srcW / 2, camY: srcH / 2, viewLeft: 0, viewTop: 0, viewWidth: srcW, viewHeight: srcH };
  }
  const viewWidth = srcW / zoom;
  const viewHeight = srcH / zoom;
  const dead = Math.max(0, Math.min(0.4, opts.deadzoneRatio ?? 0.13));
  const deadW = viewWidth * dead;
  const deadH = viewHeight * dead;
  const cx = Math.max(0, Math.min(srcW, opts.cursorX));
  const cy = Math.max(0, Math.min(srcH, opts.cursorY));

  let camX = opts.prevCamX ?? cx;
  let camY = opts.prevCamY ?? cy;
  const dx = cx - camX;
  const dy = cy - camY;
  if (Math.abs(dx) > deadW) {
    camX = cx - Math.sign(dx) * deadW;
  }
  if (Math.abs(dy) > deadH) {
    camY = cy - Math.sign(dy) * deadH;
  }

  const viewLeft = Math.max(0, Math.min(srcW - viewWidth, camX - viewWidth / 2));
  const viewTop = Math.max(0, Math.min(srcH - viewHeight, camY - viewHeight / 2));
  return { camX, camY, viewLeft, viewTop, viewWidth, viewHeight };
}

export function buildEncoderVideoArgs(
  encoderId: string,
  vfBase: string,
  bitrate: number,
  rateControl: ScreenRecordRateControl = "cbr",
  qualityCqp = 21
): string[] {
  const br = String(bitrate);
  const buf = String(bitrate * 2);
  const q = String(Math.min(30, Math.max(15, Math.round(qualityCqp || 21))));
  const useCqp = rateControl === "cqp";

  switch (encoderId) {
    case "h264_amf":
      return useCqp
        ? [
            "-vf",
            `${vfBase},format=nv12`,
            "-c:v",
            "h264_amf",
            "-usage",
            "lowlatency",
            "-quality",
            "balanced",
            "-rc",
            "cqp",
            "-qp_i",
            q,
            "-qp_p",
            q,
          ]
        : [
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
      return useCqp
        ? [
            "-vf",
            `${vfBase},format=yuv420p`,
            "-c:v",
            "h264_nvenc",
            "-preset",
            "p4",
            "-tune",
            "ull",
            "-rc",
            "vbr",
            "-cq",
            q,
            "-b:v",
            "0",
          ]
        : [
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
      return useCqp
        ? ["-vf", `${vfBase},format=nv12`, "-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", q]
        : [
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
      return useCqp
        ? [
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
            "-crf",
            q,
          ]
        : [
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

function listDirectShowDevices(ffmpegBin: string): Promise<{ audio: string[]; video: string[] }> {
  if (cachedDshowDevices && Date.now() - cachedDshowDevices.fetchedAtMs < 20_000) {
    return Promise.resolve({ audio: cachedDshowDevices.audio, video: cachedDshowDevices.video });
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
      resolve({ audio: [], video: [] });
    }, 2500);
    child.stderr?.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });
    child.once("error", () => {
      clearTimeout(timer);
      resolve({ audio: [], video: [] });
    });
    child.once("close", () => {
      clearTimeout(timer);
      const audio: string[] = [];
      const video: string[] = [];
      const seenA = new Set<string>();
      const seenV = new Set<string>();
      const audioRegex = /"([^"]+)"\s*\(audio\)/gi;
      const videoRegex = /"([^"]+)"\s*\(video\)/gi;
      let match: RegExpExecArray | null = null;
      while ((match = audioRegex.exec(stderr)) !== null) {
        const name = (match[1] ?? "").trim();
        if (!name || name.startsWith("@device_") || seenA.has(name)) continue;
        seenA.add(name);
        audio.push(name);
      }
      while ((match = videoRegex.exec(stderr)) !== null) {
        const name = (match[1] ?? "").trim();
        if (!name || name.startsWith("@device_") || seenV.has(name)) continue;
        seenV.add(name);
        video.push(name);
      }
      cachedDshowDevices = { audio, video, fetchedAtMs: Date.now() };
      resolve({ audio, video });
    });
  });
}

async function listWindowsDisplays(): Promise<ScreenDisplayInfo[]> {
  if (process.platform !== "win32") {
    return [{ index: 0, name: "Layar Utama", primary: true, x: 0, y: 0, width: 1920, height: 1080 }];
  }
  if (cachedDisplays && Date.now() - cachedDisplays.fetchedAtMs < 30_000) {
    return cachedDisplays.items;
  }
  const ps = `
Add-Type -AssemblyName System.Windows.Forms
$i = 0
$screens = [System.Windows.Forms.Screen]::AllScreens | ForEach-Object {
  $b = $_.Bounds
  $obj = @{
    index = $i
    name = if ($_.Primary) { "Monitor " + ($i + 1) + " (Utama)" } else { "Monitor " + ($i + 1) }
    primary = [bool]$_.Primary
    x = [int]$b.X
    y = [int]$b.Y
    width = [int]$b.Width
    height = [int]$b.Height
  }
  $i++
  $obj
}
@($screens) | ConvertTo-Json -Compress
`.trim();
  try {
    const raw = await execPowerShellSafe(ps, 2500);
    const parsed = JSON.parse(raw || "[]") as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const items: ScreenDisplayInfo[] = [];
    for (const row of arr) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      items.push({
        index: Number(r["index"] ?? items.length) || 0,
        name: String(r["name"] ?? `Monitor ${items.length + 1}`),
        primary: Boolean(r["primary"]),
        x: Number(r["x"] ?? 0) || 0,
        y: Number(r["y"] ?? 0) || 0,
        width: Math.max(640, Number(r["width"] ?? 1920) || 1920),
        height: Math.max(480, Number(r["height"] ?? 1080) || 1080),
      });
    }
    if (items.length > 0) {
      cachedDisplays = { items, fetchedAtMs: Date.now() };
      return items;
    }
  } catch {}
  return [{ index: 0, name: "Monitor 1 (Utama)", primary: true, x: 0, y: 0, width: 1920, height: 1080 }];
}

async function probeDdagrabSupport(ffmpegBin: string): Promise<boolean> {
  if (process.platform !== "win32") return false;
  if (cachedDdagrabAvailable !== null) return cachedDdagrabAvailable;
  const res = await runFfmpegJob(ffmpegBin, ["-hide_banner", "-h", "filter=ddagrab"], 2500);
  cachedDdagrabAvailable = res.ok;
  return res.ok;
}

function resolveNativeSnipEngineExecutable(): string | null {
  if (process.platform !== "win32") return null;
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, "dist", "native", "aiku-snip-engine.exe"),
    path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..", "native", "aiku-snip-engine.exe"),
  ];
  for (const cand of candidates) {
    if (fsSync.existsSync(cand)) return cand;
  }
  const buildScript = path.join(cwd, "scripts", "build-snip-engine.mjs");
  if (fsSync.existsSync(buildScript)) {
    const res = spawnSync(process.execPath, [buildScript], { windowsHide: true, stdio: "ignore", timeout: 12_000 });
    const built = path.join(cwd, "dist", "native", "aiku-snip-engine.exe");
    if (res.status === 0 && fsSync.existsSync(built)) {
      return built;
    }
  }
  return null;
}

async function probeNativeSnipEngine(): Promise<{
  available: boolean;
  wgcSupported: boolean;
  mfHardwareReady: boolean;
  systemAudioAvailable: boolean;
  micAvailable: boolean;
}> {
  if (process.platform !== "win32") {
    return { available: false, wgcSupported: false, mfHardwareReady: false, systemAudioAvailable: false, micAvailable: false };
  }
  if (cachedNativeProbe && Date.now() - cachedNativeProbe.fetchedAtMs < 30_000) {
    return cachedNativeProbe;
  }
  const bin = resolveNativeSnipEngineExecutable();
  if (!bin) {
    return { available: false, wgcSupported: false, mfHardwareReady: false, systemAudioAvailable: false, micAvailable: false };
  }
  const raw = await execBinarySafe(bin, ["probe"], 3500);
  try {
    const parsed = JSON.parse(raw || "{}") as Record<string, unknown>;
    if (parsed["ok"] === true && parsed["mfHardwareReady"] === true) {
      const info = {
        available: true,
        wgcSupported: Boolean(parsed["wgcSupported"]),
        mfHardwareReady: true,
        systemAudioAvailable: Boolean(parsed["systemAudioAvailable"]),
        micAvailable: Boolean(parsed["micAvailable"]),
        fetchedAtMs: Date.now(),
      };
      cachedNativeProbe = info;
      return info;
    }
  } catch {}
  return { available: false, wgcSupported: false, mfHardwareReady: false, systemAudioAvailable: false, micAvailable: false };
}

export async function getScreenRecordCapabilities(): Promise<ScreenRecordCapabilities> {
  const recordingsDir = defaultRecordingsDir();
  const ffmpegBin = resolveFfmpegExecutable();
  const [nativeProbe, displays] = await Promise.all([probeNativeSnipEngine(), listWindowsDisplays()]);

  if (!ffmpegBin) {
    const encoders = nativeProbe.available ? [WGC_MF_HARDWARE_ENCODER] : [];
    return {
      ffmpegAvailable: false,
      ddagrabAvailable: false,
      nativeEngineAvailable: nativeProbe.available,
      wgcAvailable: nativeProbe.wgcSupported,
      systemAudioAvailable: nativeProbe.systemAudioAvailable,
      bestEncoder: nativeProbe.available ? WGC_MF_HARDWARE_ENCODER : CPU_FALLBACK_ENCODER,
      encoders,
      audioDevices: [],
      videoDevices: [],
      displays,
      recordingsDir,
    };
  }
  const [encoders, dshow, ddagrabAvailable] = await Promise.all([
    probeAvailableVideoEncoders(ffmpegBin),
    listDirectShowDevices(ffmpegBin),
    probeDdagrabSupport(ffmpegBin),
  ]);
  const mergedEncoders = nativeProbe.available ? [WGC_MF_HARDWARE_ENCODER, ...encoders] : encoders;
  const bestEncoder =
    nativeProbe.available
      ? encoders.find((e) => e.isHardware) ?? WGC_MF_HARDWARE_ENCODER
      : encoders[0] ?? CPU_FALLBACK_ENCODER;

  return {
    ffmpegAvailable: encoders.length > 0,
    ddagrabAvailable,
    nativeEngineAvailable: nativeProbe.available,
    wgcAvailable: nativeProbe.wgcSupported,
    systemAudioAvailable: nativeProbe.systemAudioAvailable,
    bestEncoder,
    encoders: mergedEncoders,
    audioDevices: dshow.audio,
    videoDevices: dshow.video,
    displays,
    recordingsDir,
  };
}

export interface RecordableWindow {
  title: string;
  processName: string;
  hwnd?: number;
}

export async function listRecordableWindows(): Promise<RecordableWindow[]> {
  if (process.platform !== "win32") return [];
  const ps = `
$ErrorActionPreference='SilentlyContinue'
$items = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) } |
  Select-Object @{N='processName';E={$_.ProcessName}}, @{N='title';E={$_.MainWindowTitle}}, @{N='hwnd';E={[int64]$_.MainWindowHandle}}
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
      const hwnd = Number(r["hwnd"] ?? 0) || 0;
      if (!title || /^aiku/i.test(title) || seen.has(title)) continue;
      seen.add(title);
      out.push({ title, processName, ...(hwnd ? { hwnd } : {}) });
    }
    return out.slice(0, 30);
  } catch {
    return [];
  }
}

function resolveEncoderPixelFormat(encoderId: string): string {
  return encoderId === "h264_amf" || encoderId === "h264_qsv" || encoderId === "h264_mf"
    ? "nv12"
    : "yuv420p";
}

function buildEncoderCodecOnlyArgs(
  encoderId: string,
  bitrate: number,
  rateControl: ScreenRecordRateControl = "cbr",
  qualityCqp = 21
): string[] {
  const full = buildEncoderVideoArgs(encoderId, "null", bitrate, rateControl, qualityCqp);
  // Buang pasangan ["-vf", "..."] di awal agar dapat dipakai bersama -filter_complex
  return full[0] === "-vf" ? full.slice(2) : full;
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/[\r\n]/g, " ")
    .trim()
    .slice(0, 48);
}

export function buildObsOverlayExpr(pos: ScreenRecordWebcamPosition, margin = 24): string {
  switch (pos) {
    case "tl":
      return `${margin}:${margin}`;
    case "tr":
      return `W-w-${margin}:${margin}`;
    case "bl":
      return `${margin}:H-h-${margin}`;
    case "br":
    default:
      return `W-w-${margin}:H-h-${margin}`;
  }
}

/**
 * Membangun source filter DXGI Desktop Duplication (`ddagrab`) berbasis Direct3D11 GPU
 * (API yang sama dengan OBS Studio — 4-5x lebih ringan CPU dibanding gdigrab legacy).
 */
export function buildDxgiSourceFilterExpr(opts: {
  displayIndex: number;
  fps: number;
  drawMouse: boolean;
  region?: ScreenRecordRegion | null;
}): string {
  const parts = [
    `output_idx=${Math.max(0, opts.displayIndex)}`,
    `framerate=${Math.min(60, Math.max(12, Math.round(opts.fps || 30)))}`,
    `draw_mouse=${opts.drawMouse ? 1 : 0}`,
    "output_fmt=bgra",
    "allow_fallback=1",
    "dup_frames=1",
  ];
  if (opts.region) {
    parts.push(
      `offset_x=${opts.region.x}`,
      `offset_y=${opts.region.y}`,
      `video_size=${opts.region.width}x${opts.region.height}`
    );
  }
  return `ddagrab=${parts.join(":")},hwdownload,format=bgra`;
}

/**
 * Menyusun filter_complex FFmpeg bergaya OBS Studio:
 * - Mendukung DXGI Desktop Duplication (`ddagrab`) maupun `gdigrab`
 * - Video Base + Webcam PiP (overlay sudut br/bl/tr/tl dengan skala proporsional) + Watermark
 * - Dual-Track Audio Mixer (Mic/Aux + Desktop Audio dengan gain independen & amix)
 */
export function buildObsFilterComplexArgs(opts: {
  encoderId: string;
  vfBase: string;
  dxgiSourceExpr?: string;
  hasWebcam: boolean;
  webcamInputIndex: number;
  webcamPosition: ScreenRecordWebcamPosition;
  webcamScale: number;
  micInputIndex: number | null;
  micGain: number;
  voiceClarity: boolean;
  desktopInputIndex: number | null;
  desktopGain: number;
  watermarkText?: string;
}): {
  filterComplex: string;
  mapVideo: string;
  mapAudio: string | null;
} {
  const pixFmt = resolveEncoderPixelFormat(opts.encoderId);
  const filters: string[] = [];
  const safeWm = opts.watermarkText ? escapeDrawtext(opts.watermarkText) : "";
  const wmFilter = safeWm
    ? `,drawtext=text='${safeWm}':x=20:y=h-th-18:fontsize=18:fontcolor=white@0.82:box=1:boxcolor=black@0.48:boxborderw=6`
    : "";

  const baseChain = opts.dxgiSourceExpr
    ? `${opts.dxgiSourceExpr},${opts.vfBase}`
    : `[0:v]${opts.vfBase}`;

  if (opts.hasWebcam && opts.webcamInputIndex >= 0) {
    const camRatio = Math.min(0.38, Math.max(0.14, opts.webcamScale || 0.22));
    const camWidthPx = Math.max(160, Math.round((1280 * camRatio) / 2) * 2);
    const overlayXY = buildObsOverlayExpr(opts.webcamPosition, 24);
    filters.push(`${baseChain}[base]`);
    filters.push(`[${opts.webcamInputIndex}:v]scale=${camWidthPx}:-2:flags=fast_bilinear[cam]`);
    filters.push(`[base][cam]overlay=${overlayXY}:shortest=0${wmFilter},format=${pixFmt}[vout]`);
  } else {
    filters.push(`${baseChain}${wmFilter},format=${pixFmt}[vout]`);
  }

  const audioLabels: string[] = [];
  if (opts.micInputIndex !== null) {
    const g = Math.min(2.0, Math.max(0.0, opts.micGain)).toFixed(2);
    const chain = opts.voiceClarity
      ? `highpass=f=80,lowpass=f=14500,volume=${g}`
      : `volume=${g}`;
    filters.push(`[${opts.micInputIndex}:a]${chain}[amic]`);
    audioLabels.push("[amic]");
  }
  if (opts.desktopInputIndex !== null) {
    const g = Math.min(2.0, Math.max(0.0, opts.desktopGain)).toFixed(2);
    filters.push(`[${opts.desktopInputIndex}:a]volume=${g}[adesk]`);
    audioLabels.push("[adesk]");
  }

  let mapAudio: string | null = null;
  if (audioLabels.length === 2) {
    filters.push(`${audioLabels[0]}${audioLabels[1]}amix=inputs=2:duration=longest:dropout_transition=2[aout]`);
    mapAudio = "[aout]";
  } else if (audioLabels.length === 1) {
    mapAudio = audioLabels[0] ?? null;
  }

  return {
    filterComplex: filters.join(";"),
    mapVideo: "[vout]",
    mapAudio,
  };
}

function buildSegmentCaptureArgs(session: ActiveNativeRecordingSession, segmentPath: string): string[] {
  const useDxgi = session.captureBackend === "dxgi" && session.targetMode !== "window";
  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];

  let nextInputIdx = 0;
  let dxgiSourceExpr: string | undefined;

  if (useDxgi) {
    args.push("-init_hw_device", "d3d11va");
    dxgiSourceExpr = buildDxgiSourceFilterExpr({
      displayIndex: session.displayIndex,
      fps: session.fps,
      drawMouse: session.drawMouse,
      region: session.targetMode === "region" || session.targetMode === "freeform" ? session.region : null,
    });
  } else {
    args.push(
      "-thread_queue_size",
      "512",
      "-f",
      "gdigrab",
      "-framerate",
      String(session.fps),
      "-draw_mouse",
      session.drawMouse ? "1" : "0"
    );

    if ((session.targetMode === "region" || session.targetMode === "freeform") && session.region) {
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
    } else if (session.displayRegion) {
      args.push(
        "-offset_x",
        String(session.displayRegion.x),
        "-offset_y",
        String(session.displayRegion.y),
        "-video_size",
        `${session.displayRegion.width}x${session.displayRegion.height}`,
        "-i",
        "desktop"
      );
    } else {
      args.push("-i", "desktop");
    }
    nextInputIdx = 1;
  }

  let webcamInputIdx = -1;
  if (session.webcamDevice) {
    // Biarkan DirectShow memilih resolusi & FPS native kamera (menghindari error [in#1/dshow] pada kamera USB/laptop!)
    args.push(
      "-thread_queue_size",
      "256",
      "-rtbufsize",
      "100M",
      "-f",
      "dshow",
      "-i",
      `video=${session.webcamDevice}`
    );
    webcamInputIdx = nextInputIdx++;
  }

  let micInputIdx: number | null = null;
  if (session.audioDevice && session.audioDevice !== "default-mic" && session.micGain > 0.01) {
    args.push("-thread_queue_size", "512", "-rtbufsize", "32M", "-f", "dshow", "-i", `audio=${session.audioDevice}`);
    micInputIdx = nextInputIdx++;
  }

  let desktopInputIdx: number | null = null;
  if (
    session.desktopAudioDevice &&
    session.desktopAudioDevice !== "wasapi-loopback" &&
    session.desktopGain > 0.01 &&
    session.desktopAudioDevice !== session.audioDevice
  ) {
    args.push("-thread_queue_size", "512", "-rtbufsize", "32M", "-f", "dshow", "-i", `audio=${session.desktopAudioDevice}`);
    desktopInputIdx = nextInputIdx++;
  }

  const vfBase =
    session.height > 0 && session.targetMode !== "region" && session.targetMode !== "freeform"
      ? `scale=-2:${session.height}:flags=fast_bilinear`
      : "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=fast_bilinear";

  const useComplexGraph =
    Boolean(dxgiSourceExpr) ||
    webcamInputIdx >= 0 ||
    desktopInputIdx !== null ||
    Boolean(session.watermarkText) ||
    (micInputIdx !== null && Math.abs(session.micGain - 1) > 0.04);

  if (useComplexGraph) {
    const graph = buildObsFilterComplexArgs({
      encoderId: session.encoder.id,
      vfBase,
      ...(dxgiSourceExpr ? { dxgiSourceExpr } : {}),
      hasWebcam: webcamInputIdx >= 0,
      webcamInputIndex: webcamInputIdx,
      webcamPosition: session.webcamPosition,
      webcamScale: session.webcamScale,
      micInputIndex: micInputIdx,
      micGain: session.micGain,
      voiceClarity: session.voiceClarity,
      desktopInputIndex: desktopInputIdx,
      desktopGain: session.desktopGain,
      ...(session.watermarkText ? { watermarkText: session.watermarkText } : {}),
    });
    args.push("-filter_complex", graph.filterComplex, "-map", graph.mapVideo);
    args.push(
      ...buildEncoderCodecOnlyArgs(
        session.encoder.id,
        session.bitrate,
        session.rateControl,
        session.qualityCqp
      )
    );
    if (graph.mapAudio) {
      args.push("-map", graph.mapAudio, "-c:a", "aac", "-b:a", "160k");
    }
  } else {
    args.push(
      ...buildEncoderVideoArgs(
        session.encoder.id,
        vfBase,
        session.bitrate,
        session.rateControl,
        session.qualityCqp
      )
    );
    if (micInputIdx !== null) {
      if (session.voiceClarity) {
        args.push("-af", "highpass=f=80,lowpass=f=14500");
      }
      args.push("-c:a", "aac", "-b:a", "160k");
    }
  }

  // Kunci Constant Frame Rate (CFR) + keyframe interval 2 detik seperti OBS agar tidak patah-patah/drift
  args.push("-fps_mode", "cfr", "-r", String(session.fps), "-g", String(Math.max(24, session.fps * 2)));
  args.push(segmentPath);
  return args;
}

/**
 * Membuka overlay interaktif 4-mode ala Windows 11 Snipping Tool:
 * 1. Rectangular (Area Kotak)
 * 2. Freeform (Area Bebas / Lasso dengan Alpha/Studio Mask)
 * 3. Window (Hover & klik jendela aplikasi langsung via DWM HWND)
 * 4. Fullscreen (Pilih layar penuh)
 * Mendukung mode Rekam Video ("video") maupun Tangkap Gambar ("snip" -> PNG + Clipboard).
 */
export async function pickNativeScreenRegion(opts?: {
  mode?: SnipPickerMode;
  kind?: SnipCaptureKind;
}): Promise<{
  cancelled: boolean;
  mode?: SnipPickerMode;
  region?: ScreenRecordRegion;
  hwnd?: number;
  windowTitle?: string;
  displayIndex?: number;
  maskPath?: string;
  snipSaved?: boolean;
  filePath?: string;
  fileName?: string;
  sizeBytes?: number;
}> {
  if (process.platform !== "win32") {
    return { cancelled: true };
  }

  const reqMode: SnipPickerMode = opts?.mode ?? "rect";
  const reqKind: SnipCaptureKind = opts?.kind ?? "video";
  const nativeBin = resolveNativeSnipEngineExecutable();

  if (nativeBin) {
    const outDir = defaultRecordingsDir();
    await fs.mkdir(outDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const snipFileName = `aiku-snip-${stamp}.png`;
    const snipFilePath = path.join(outDir, snipFileName);

    const cliArgs = ["pick", "--mode", reqMode, "--kind", reqKind];
    if (reqKind === "snip") {
      cliArgs.push("--out", snipFilePath);
    }

    const raw = await new Promise<string>((resolve) => {
      const child = spawn(nativeBin, cliArgs, {
        shell: false,
        windowsHide: false,
        stdio: ["ignore", "pipe", "ignore"],
      });
      let out = "";
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {}
        resolve('{"cancelled":true}');
      }, 90_000);
      child.stdout?.on("data", (d: Buffer) => {
        out += d.toString("utf8");
      });
      child.once("error", () => {
        clearTimeout(timer);
        resolve('{"cancelled":true}');
      });
      child.once("close", () => {
        clearTimeout(timer);
        resolve(out.trim());
      });
    });

    try {
      const lastLine = raw.split(/\r?\n/).filter(Boolean).pop() ?? '{"cancelled":true}';
      const parsed = JSON.parse(lastLine) as {
        cancelled?: boolean;
        mode?: string;
        x?: number;
        y?: number;
        width?: number;
        height?: number;
        hwnd?: number;
        windowTitle?: string;
        displayIndex?: number;
        maskPath?: string;
        snipSaved?: boolean;
        filePath?: string;
        sizeBytes?: number;
      };
      if (parsed.cancelled || typeof parsed.width !== "number" || typeof parsed.height !== "number") {
        return { cancelled: true };
      }
      const pickedMode: SnipPickerMode =
        parsed.mode === "freeform" || parsed.mode === "window" || parsed.mode === "fullscreen"
          ? parsed.mode
          : "rect";

      return {
        cancelled: false,
        mode: pickedMode,
        region: sanitizeCaptureRegion({
          x: parsed.x ?? 0,
          y: parsed.y ?? 0,
          width: parsed.width,
          height: parsed.height,
        }),
        ...(parsed.hwnd ? { hwnd: Number(parsed.hwnd) } : {}),
        ...(parsed.windowTitle ? { windowTitle: String(parsed.windowTitle) } : {}),
        ...(typeof parsed.displayIndex === "number" ? { displayIndex: parsed.displayIndex } : {}),
        ...(parsed.maskPath ? { maskPath: String(parsed.maskPath) } : {}),
        ...(parsed.snipSaved
          ? {
              snipSaved: true,
              filePath: snipFilePath,
              fileName: snipFileName,
              sizeBytes: Number(parsed.sizeBytes ?? 0) || 0,
            }
          : {}),
      };
    } catch {
      return { cancelled: true };
    }
  }

  return { cancelled: true };
}

export async function captureNativeScreenSnapshot(
  opts?: {
    targetMode?: ScreenRecordTargetMode;
    windowTitle?: string;
    windowHwnd?: number;
    displayIndex?: number;
    region?: ScreenRecordRegion;
    drawMouse?: boolean;
  },
  baseDir = defaultRecordingsDir()
): Promise<{ ok: boolean; filePath: string; fileName: string; sizeBytes: number; copiedToClipboard?: boolean }> {
  const outDir = baseDir;
  await fs.mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `aiku-snip-${stamp}.png`;
  const filePath = path.join(outDir, fileName);

  const nativeBin = resolveNativeSnipEngineExecutable();
  if (nativeBin) {
    const modeArg =
      opts?.targetMode === "window"
        ? "window"
        : opts?.targetMode === "region" || opts?.targetMode === "freeform"
          ? "rect"
          : "fullscreen";
    const cliArgs = [
      "snip",
      "--mode",
      modeArg,
      "--out",
      filePath,
      "--cursor",
      opts?.drawMouse === false ? "0" : "1",
    ];
    if (opts?.windowHwnd) {
      cliArgs.push("--hwnd", String(Math.trunc(opts.windowHwnd)));
    }
    if (typeof opts?.displayIndex === "number" && opts.displayIndex >= 0) {
      cliArgs.push("--display", String(Math.trunc(opts.displayIndex)));
    }
    if ((opts?.targetMode === "region" || opts?.targetMode === "freeform") && opts.region) {
      const r = sanitizeCaptureRegion(opts.region);
      cliArgs.push("--x", String(r.x), "--y", String(r.y), "--w", String(r.width), "--h", String(r.height));
    }

    const raw = await execBinarySafe(nativeBin, cliArgs, 8000);
    if (fsSync.existsSync(filePath)) {
      const st = await fs.stat(filePath);
      if (st.size > 0) {
        let copied = true;
        try {
          const j = JSON.parse(raw || "{}") as Record<string, unknown>;
          copied = Boolean(j["copiedToClipboard"] ?? true);
        } catch {}
        return { ok: true, filePath, fileName, sizeBytes: st.size, copiedToClipboard: copied };
      }
    }
  }

  const ffmpegBin = resolveFfmpegExecutable();
  if (!ffmpegBin) {
    throw new Error("Engine tangkapan layar tidak ditemukan.");
  }

  const args = ["-y", "-hide_banner", "-loglevel", "error", "-f", "gdigrab", "-draw_mouse", opts?.drawMouse === false ? "0" : "1"];
  if ((opts?.targetMode === "region" || opts?.targetMode === "freeform") && opts.region) {
    const r = sanitizeCaptureRegion(opts.region);
    args.push("-offset_x", String(r.x), "-offset_y", String(r.y), "-video_size", `${r.width}x${r.height}`, "-i", "desktop");
  } else if (opts?.targetMode === "window" && opts.windowTitle?.trim()) {
    args.push("-i", `title=${opts.windowTitle.trim()}`);
  } else {
    args.push("-i", "desktop");
  }
  args.push("-frames:v", "1", filePath);

  const res = await runFfmpegJob(ffmpegBin, args, 10_000);
  if (!res.ok) {
    throw new Error(res.stderr || "Gagal mengambil snapshot layar.");
  }
  const st = await fs.stat(filePath);
  return { ok: true, filePath, fileName, sizeBytes: st.size };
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

async function closeNativeMfProcessGracefully(
  session: ActiveNativeRecordingSession,
  proc: ChildProcess
): Promise<void> {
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
    }, 6000);

    proc.once("exit", () => {
      clearTimeout(killTimer);
      finish();
    });

    try {
      proc.stdin?.write("STOP\n");
      proc.stdin?.end();
    } catch {
      try {
        proc.kill();
      } catch {}
    }
  });
  void session;
}

async function spawnNativeMfRecordingProcess(
  session: ActiveNativeRecordingSession,
  nativeBin: string
): Promise<void> {
  const targetMp4 =
    session.format === "mp4"
      ? session.finalFilePath
      : path.join(session.stagingDir, "native_master.mp4");
  session.nativeMp4SourcePath = targetMp4;
  await fs.mkdir(path.dirname(targetMp4), { recursive: true });

  const modeFlag =
    session.targetMode === "window"
      ? "window"
      : session.targetMode === "freeform"
        ? "freeform"
        : session.targetMode === "region"
          ? "rect"
          : "desktop";

  const cliArgs: string[] = [
    "record",
    "--out",
    targetMp4,
    "--fps",
    String(session.fps),
    "--height",
    String(session.height),
    "--bitrate",
    String(session.bitrate),
    "--mode",
    modeFlag,
    "--display",
    String(Math.max(0, session.displayIndex)),
    "--cursor",
    session.drawMouse ? "1" : "0",
    "--audio",
    session.format === "gif" ? "none" : session.audioMode,
    "--mic-gain",
    session.micGain.toFixed(2),
    "--sys-gain",
    session.desktopGain.toFixed(2),
  ];

  if (session.windowHwnd > 0) {
    cliArgs.push("--hwnd", String(Math.trunc(session.windowHwnd)));
  }
  if (session.windowTitle) {
    cliArgs.push("--window-title", session.windowTitle);
  }
  if (session.region && (session.targetMode === "region" || session.targetMode === "freeform" || session.targetMode === "window")) {
    cliArgs.push(
      "--x",
      String(session.region.x),
      "--y",
      String(session.region.y),
      "--w",
      String(session.region.width),
      "--h",
      String(session.region.height)
    );
  }
  if (session.maskPath && session.targetMode === "freeform") {
    cliArgs.push("--mask", session.maskPath);
  }
  if (session.zoomMode !== "off") {
    cliArgs.push(
      "--zoom-mode",
      session.zoomMode,
      "--zoom-scale",
      session.zoomScale.toFixed(2),
      "--zoom-speed",
      session.zoomSpeed
    );
  }
  if (session.scenes.length > 0) {
    cliArgs.push("--scenes-b64", encodeStudioScenesBase64(session.scenes));
  }
  if (session.activeSceneId) {
    cliArgs.push("--active-scene", session.activeSceneId);
  }
  if (session.previewOpen) {
    cliArgs.push("--preview", "1");
    cliArgs.push("--preview-in-record", session.showPreviewInRecord ? "1" : "0");
    if (studioPreviewState.bounds && studioPreviewState.bounds.width >= 500) {
      const b = studioPreviewState.bounds;
      cliArgs.push("--preview-bounds", `${b.x},${b.y},${b.width},${b.height}`);
    }
  } else {
    cliArgs.push("--preview-in-record", session.showPreviewInRecord ? "1" : "0");
  }

  const proc = spawn(nativeBin, cliArgs, {
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });

  if (proc.pid && process.platform === "win32") {
    try {
      os.setPriority(proc.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL);
    } catch {}
  }

  session.proc = proc;
  session.activeSegmentPath = targetMp4;
  session.segments = [targetMp4];
  session.segmentStartedAtMs = Date.now();
  session.lastStderr = "";

  let stdoutBuf = "";
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const startTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        proc.kill();
      } catch {}
      reject(new Error("Waktu inisialisasi perekam WGC/MF habis."));
    }, 6500);

    proc.stdout?.on("data", (chunk: Buffer) => {
      stdoutBuf += chunk.toString("utf8");
      let nl = stdoutBuf.indexOf("\n");
      while (nl >= 0) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (line.startsWith("{")) {
          try {
            const ev = JSON.parse(line) as Record<string, unknown>;
            const evType = String(ev["event"] ?? "");
            if (evType === "started" && !settled) {
              settled = true;
              clearTimeout(startTimer);
              const backendStr = String(ev["backend"] ?? "WGC D3D11 + Hardware H.264");
              session.encoder = {
                id: "wgc_mf_hw",
                label: backendStr,
                isHardware: true,
              };
              if (typeof ev["activeSceneId"] === "string" && ev["activeSceneId"]) {
                session.activeSceneId = ev["activeSceneId"];
                studioPreviewState.activeSceneId = ev["activeSceneId"];
              }
              if (typeof ev["previewOpen"] === "boolean") {
                session.previewOpen = ev["previewOpen"];
                studioPreviewState.previewOpen = ev["previewOpen"];
              }
              resolve();
            } else if (evType === "sceneChanged") {
              const sid = String(ev["sceneId"] ?? "").trim();
              if (sid) {
                session.activeSceneId = sid;
                studioPreviewState.activeSceneId = sid;
              }
            } else if (evType === "previewCaptureChanged") {
              const vis = Boolean(ev["showInRecord"]);
              session.showPreviewInRecord = vis;
              studioPreviewState.showPreviewInRecord = vis;
            } else if (evType === "previewClosed") {
              session.previewOpen = false;
              studioPreviewState.previewOpen = false;
              const pw = Number(ev["width"] ?? 0);
              const ph = Number(ev["height"] ?? 0);
              if (pw >= 500 && ph >= 340) {
                studioPreviewState.bounds = {
                  x: Math.round(Number(ev["x"] ?? 0)),
                  y: Math.round(Number(ev["y"] ?? 0)),
                  width: Math.round(pw),
                  height: Math.round(ph),
                };
              }
            } else if (evType === "pauseChanged") {
              const nowPaused = Boolean(ev["paused"]);
              if (nowPaused && session.status === "recording") {
                session.accumulatedMs += Math.max(0, Date.now() - session.segmentStartedAtMs);
                session.status = "paused";
              } else if (!nowPaused && session.status === "paused") {
                session.segmentStartedAtMs = Date.now();
                session.status = "recording";
              }
            } else if (evType === "zoomChanged") {
              session.zoomLatched = Boolean(ev["active"]);
            } else if (evType === "stopRequested") {
              session.stopRequestedFromPreview = true;
            } else if (evType === "stopped") {
              const pw = Number(ev["previewW"] ?? 0);
              const ph = Number(ev["previewH"] ?? 0);
              if (pw >= 500 && ph >= 340) {
                studioPreviewState.bounds = {
                  x: Math.round(Number(ev["previewX"] ?? 0)),
                  y: Math.round(Number(ev["previewY"] ?? 0)),
                  width: Math.round(pw),
                  height: Math.round(ph),
                };
              }
              session.lastStopJson = {
                saved: Boolean(ev["saved"]),
                sizeBytes: Number(ev["sizeBytes"] ?? 0),
                frames: Number(ev["frames"] ?? 0),
                durationMs: Number(ev["durationMs"] ?? 0),
                backend: String(ev["backend"] ?? ""),
                previewWasOpen: Boolean(ev["previewWasOpen"]),
                previewX: Number(ev["previewX"] ?? 0),
                previewY: Number(ev["previewY"] ?? 0),
                previewW: pw,
                previewH: ph,
              };
            }
          } catch {}
        }
        nl = stdoutBuf.indexOf("\n");
      }
    });

    proc.stderr?.on("data", (buf: Buffer) => {
      session.lastStderr = (session.lastStderr + buf.toString("utf8")).slice(-800);
    });

    proc.once("error", (err) => {
      if (session.proc === proc) session.proc = null;
      if (!settled) {
        settled = true;
        clearTimeout(startTimer);
        reject(err);
      }
    });

    proc.once("exit", (code) => {
      if (session.proc === proc) session.proc = null;
      if (!settled) {
        settled = true;
        clearTimeout(startTimer);
        reject(new Error(session.lastStderr.trim() || `Engine native berhenti (kode ${code}).`));
      }
    });
  });

  session.status = "recording";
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

    if (proc.pid && process.platform === "win32") {
      try {
        // Penting: batalkan pewarisan PRIORITY_BELOW_NORMAL dari proses worker agar perekaman tidak pernah patah-patah!
        os.setPriority(
          proc.pid,
          session.qualityProfile === "light"
            ? os.constants.priority.PRIORITY_NORMAL
            : os.constants.priority.PRIORITY_ABOVE_NORMAL
        );
      } catch {}
    }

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

    await new Promise((r) => setTimeout(r, 450));
    return earlyExitError;
  };

  let errMsg = await trySpawnOnce();

  if (errMsg && session.captureBackend === "dxgi" && /ddagrab|duplication|d3d11|fc#|access denied/i.test(errMsg)) {
    session.captureBackend = "gdigrab";
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.webcamDevice) {
    session.webcamDevice = null;
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.desktopAudioDevice) {
    session.desktopAudioDevice = null;
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.watermarkText) {
    session.watermarkText = "";
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.rateControl === "cqp") {
    session.rateControl = "cbr";
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.encoder.isHardware) {
    session.encoder = CPU_FALLBACK_ENCODER;
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.captureBackend === "dxgi") {
    session.captureBackend = "gdigrab";
    errMsg = await trySpawnOnce();
  }
  if (errMsg && session.audioDevice && /dshow|audio|in#/i.test(errMsg)) {
    session.audioDevice = null;
    errMsg = await trySpawnOnce();
  }

  if (errMsg) {
    throw new Error(`Gagal memulai perekaman layar: ${errMsg}`);
  }

  session.segments.push(segPath);
  session.status = "recording";
}

async function closeIdleStudioPreviewProcess(): Promise<void> {
  const proc = studioPreviewState.idleProc;
  if (!proc) return;
  studioPreviewState.idleProc = null;
  if (proc.exitCode !== null || proc.killed) return;
  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      resolve();
    };
    const t = setTimeout(() => {
      try {
        proc.kill();
      } catch {}
      finish();
    }, 1500);
    proc.once("exit", () => {
      clearTimeout(t);
      finish();
    });
    try {
      proc.stdin?.write("CLOSE\n");
      proc.stdin?.end();
    } catch {
      try {
        proc.kill();
      } catch {}
    }
  });
}

async function spawnIdleStudioPreviewProcess(): Promise<boolean> {
  const nativeBin = resolveNativeSnipEngineExecutable();
  if (!nativeBin) return false;
  if (studioPreviewState.idleProc && studioPreviewState.idleProc.exitCode === null) {
    studioPreviewState.previewOpen = true;
    return true;
  }

  const cliArgs: string[] = [
    "preview",
    "--preview-in-record",
    studioPreviewState.showPreviewInRecord ? "1" : "0",
  ];
  if (studioPreviewState.scenes.length > 0) {
    cliArgs.push("--scenes-b64", encodeStudioScenesBase64(studioPreviewState.scenes));
  }
  if (studioPreviewState.activeSceneId) {
    cliArgs.push("--active-scene", studioPreviewState.activeSceneId);
  }
  if (studioPreviewState.bounds && studioPreviewState.bounds.width >= 500 && studioPreviewState.bounds.height >= 340) {
    const b = studioPreviewState.bounds;
    cliArgs.push("--preview-bounds", `${b.x},${b.y},${b.width},${b.height}`);
  }

  const proc = spawn(nativeBin, cliArgs, {
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  studioPreviewState.idleProc = proc;

  let stdoutBuf = "";
  const started = await new Promise<boolean>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(proc.exitCode === null);
      }
    }, 2800);

    proc.stdout?.on("data", (chunk: Buffer) => {
      stdoutBuf += chunk.toString("utf8");
      let nl = stdoutBuf.indexOf("\n");
      while (nl >= 0) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (line.startsWith("{")) {
          try {
            const ev = JSON.parse(line) as Record<string, unknown>;
            const evType = String(ev["event"] ?? "");
            if (evType === "started") {
              studioPreviewState.previewOpen = true;
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve(true);
              }
            } else if (evType === "sceneChanged") {
              const sid = String(ev["sceneId"] ?? "").trim();
              if (sid) studioPreviewState.activeSceneId = sid;
            } else if (evType === "previewCaptureChanged") {
              studioPreviewState.showPreviewInRecord = Boolean(ev["showInRecord"]);
            } else if (evType === "startRequested") {
              const sid = String(ev["sceneId"] ?? "").trim();
              if (sid) studioPreviewState.activeSceneId = sid;
              if (typeof ev["showInRecord"] === "boolean") {
                studioPreviewState.showPreviewInRecord = ev["showInRecord"];
              }
              const pw = Number(ev["width"] ?? 0);
              const ph = Number(ev["height"] ?? 0);
              if (pw >= 500 && ph >= 340) {
                studioPreviewState.bounds = {
                  x: Math.round(Number(ev["x"] ?? 0)),
                  y: Math.round(Number(ev["y"] ?? 0)),
                  width: Math.round(pw),
                  height: Math.round(ph),
                };
              }
              studioPreviewState.pendingStartRequest = true;
            } else if (evType === "previewClosed" || evType === "stopped") {
              const pw = Number(ev["width"] ?? ev["previewW"] ?? 0);
              const ph = Number(ev["height"] ?? ev["previewH"] ?? 0);
              if (pw >= 500 && ph >= 340) {
                studioPreviewState.bounds = {
                  x: Math.round(Number(ev["x"] ?? ev["previewX"] ?? 0)),
                  y: Math.round(Number(ev["y"] ?? ev["previewY"] ?? 0)),
                  width: Math.round(pw),
                  height: Math.round(ph),
                };
              }
              if (studioPreviewState.idleProc === proc) {
                studioPreviewState.previewOpen = false;
              }
            }
          } catch {}
        }
        nl = stdoutBuf.indexOf("\n");
      }
    });

    proc.once("error", () => {
      if (studioPreviewState.idleProc === proc) {
        studioPreviewState.idleProc = null;
        studioPreviewState.previewOpen = false;
      }
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(false);
      }
    });

    proc.once("exit", () => {
      if (studioPreviewState.idleProc === proc) {
        studioPreviewState.idleProc = null;
        studioPreviewState.previewOpen = false;
      }
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(false);
      }
    });
  });

  studioPreviewState.previewOpen = started;
  return started;
}

export async function setStudioPreviewWindow(opts: {
  open?: boolean;
  showInRecord?: boolean;
  activeSceneId?: string;
  scenes?: StudioSceneSpec[];
}): Promise<{
  ok: boolean;
  previewOpen: boolean;
  showInRecord: boolean;
  activeSceneId: string;
}> {
  if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
    studioPreviewState.scenes = opts.scenes;
  }
  if (typeof opts.activeSceneId === "string" && opts.activeSceneId.trim()) {
    studioPreviewState.activeSceneId = opts.activeSceneId.trim();
  }
  if (typeof opts.showInRecord === "boolean") {
    studioPreviewState.showPreviewInRecord = opts.showInRecord;
  }

  const rec = activeNativeRec;
  if (rec) {
    if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
      rec.scenes = opts.scenes;
    }
    if (typeof opts.showInRecord === "boolean") {
      rec.showPreviewInRecord = opts.showInRecord;
    }
    if (rec.engineKind === "native-mf" && rec.proc && rec.proc.exitCode === null) {
      try {
        if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
          rec.proc.stdin?.write(`SCENES ${encodeStudioScenesBase64(opts.scenes)}\n`);
        }
        if (typeof opts.activeSceneId === "string" && opts.activeSceneId.trim() && opts.activeSceneId.trim() !== rec.activeSceneId) {
          rec.activeSceneId = opts.activeSceneId.trim();
          rec.proc.stdin?.write(`SCENE_SELECT ${rec.activeSceneId}\n`);
        }
        if (typeof opts.showInRecord === "boolean") {
          rec.proc.stdin?.write(`PREVIEW_CAPTURE ${opts.showInRecord ? "1" : "0"}\n`);
        }
        if (opts.open === true && !rec.previewOpen) {
          const b = studioPreviewState.bounds;
          const bArg = b && b.width >= 500 ? ` ${b.x},${b.y},${b.width},${b.height}` : "";
          rec.proc.stdin?.write(`PREVIEW_OPEN${bArg}\n`);
          rec.previewOpen = true;
          studioPreviewState.previewOpen = true;
        } else if (opts.open === false && rec.previewOpen) {
          rec.proc.stdin?.write("PREVIEW_CLOSE\n");
          rec.previewOpen = false;
          studioPreviewState.previewOpen = false;
        }
      } catch {}
    }
    return {
      ok: true,
      previewOpen: rec.previewOpen,
      showInRecord: rec.showPreviewInRecord,
      activeSceneId: rec.activeSceneId,
    };
  }

  // Idle state (not recording)
  if (opts.open === false) {
    await closeIdleStudioPreviewProcess();
    studioPreviewState.previewOpen = false;
  } else if (opts.open === true) {
    if (studioPreviewState.idleProc && studioPreviewState.idleProc.exitCode === null) {
      try {
        if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
          studioPreviewState.idleProc.stdin?.write(`SCENES ${encodeStudioScenesBase64(opts.scenes)}\n`);
        }
        if (typeof opts.activeSceneId === "string" && opts.activeSceneId.trim()) {
          studioPreviewState.idleProc.stdin?.write(`SCENE_SELECT ${studioPreviewState.activeSceneId}\n`);
        }
        if (typeof opts.showInRecord === "boolean") {
          studioPreviewState.idleProc.stdin?.write(`PREVIEW_CAPTURE ${studioPreviewState.showPreviewInRecord ? "1" : "0"}\n`);
        }
      } catch {}
      studioPreviewState.previewOpen = true;
    } else {
      await spawnIdleStudioPreviewProcess();
    }
  } else if (studioPreviewState.idleProc && studioPreviewState.idleProc.exitCode === null) {
    try {
      if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
        studioPreviewState.idleProc.stdin?.write(`SCENES ${encodeStudioScenesBase64(opts.scenes)}\n`);
      }
      if (typeof opts.activeSceneId === "string" && opts.activeSceneId.trim()) {
        studioPreviewState.idleProc.stdin?.write(`SCENE_SELECT ${studioPreviewState.activeSceneId}\n`);
      }
      if (typeof opts.showInRecord === "boolean") {
        studioPreviewState.idleProc.stdin?.write(`PREVIEW_CAPTURE ${studioPreviewState.showPreviewInRecord ? "1" : "0"}\n`);
      }
    } catch {}
  }

  return {
    ok: true,
    previewOpen: studioPreviewState.previewOpen,
    showInRecord: studioPreviewState.showPreviewInRecord,
    activeSceneId: studioPreviewState.activeSceneId,
  };
}

export async function selectStudioScene(opts: {
  sceneId: string;
  scenes?: StudioSceneSpec[];
}): Promise<{
  ok: boolean;
  activeSceneId: string;
  recording: boolean;
  previewOpen: boolean;
}> {
  const targetId = opts.sceneId.trim();
  if (!targetId) {
    throw new Error("ID Scene tidak boleh kosong.");
  }
  if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
    studioPreviewState.scenes = opts.scenes;
  }
  studioPreviewState.activeSceneId = targetId;

  const rec = activeNativeRec;
  if (rec) {
    if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
      rec.scenes = opts.scenes;
    }
    rec.activeSceneId = targetId;
    const matched = rec.scenes.find((s) => s.id === targetId);
    if (matched) {
      rec.targetMode = matched.targetMode;
      if (typeof matched.displayIndex === "number") rec.displayIndex = matched.displayIndex;
      if (matched.windowTitle !== undefined) rec.windowTitle = matched.windowTitle;
      if (matched.windowHwnd !== undefined) rec.windowHwnd = matched.windowHwnd;
      if (matched.zoomMode) rec.zoomMode = matched.zoomMode;
      if (typeof matched.zoomScale === "number") rec.zoomScale = matched.zoomScale;
    }
    if (rec.engineKind === "native-mf" && rec.proc && rec.proc.exitCode === null) {
      try {
        if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
          rec.proc.stdin?.write(`SCENES ${encodeStudioScenesBase64(opts.scenes)}\n`);
        }
        rec.proc.stdin?.write(`SCENE_SELECT ${targetId}\n`);
      } catch {}
    }
    return {
      ok: true,
      activeSceneId: targetId,
      recording: true,
      previewOpen: rec.previewOpen,
    };
  }

  if (studioPreviewState.idleProc && studioPreviewState.idleProc.exitCode === null) {
    try {
      if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
        studioPreviewState.idleProc.stdin?.write(`SCENES ${encodeStudioScenesBase64(opts.scenes)}\n`);
      }
      studioPreviewState.idleProc.stdin?.write(`SCENE_SELECT ${targetId}\n`);
    } catch {}
  }

  return {
    ok: true,
    activeSceneId: targetId,
    recording: false,
    previewOpen: studioPreviewState.previewOpen,
  };
}

export async function startNativeScreenRecord(
  opts: {
    fps: number;
    height: number;
    bitrate: number;
    rateControl?: ScreenRecordRateControl;
    qualityCqp?: number;
    qualityProfile?: ScreenRecordQualityProfile;
    displayIndex?: number;
    watermarkText?: string;
    audioMode: "mic" | "system" | "both" | "none";
    audioDevice?: string;
    micGain?: number;
    desktopAudioDevice?: string;
    desktopGain?: number;
    webcamDevice?: string;
    webcamPosition?: ScreenRecordWebcamPosition;
    webcamScale?: number;
    voiceClarity?: boolean;
    drawMouse?: boolean;
    format?: ScreenRecordFormat;
    encoderPreference?: ScreenRecordEncoderPref;
    targetMode?: ScreenRecordTargetMode;
    windowTitle?: string;
    windowHwnd?: number;
    maskPath?: string;
    zoomMode?: ScreenRecordZoomMode;
    zoomScale?: number;
    zoomSpeed?: ScreenRecordZoomSpeed;
    region?: ScreenRecordRegion;
    scenes?: StudioSceneSpec[];
    activeSceneId?: string;
    openPreview?: boolean;
    showPreviewInRecord?: boolean;
  },
  baseDir?: string
): Promise<{
  recording: boolean;
  paused: boolean;
  filePath: string;
  fileName: string;
  format: ScreenRecordFormat;
  audioAttached: boolean;
  webcamAttached: boolean;
  captureBackend: ScreenRecordCaptureBackend;
  encoderLabel: string;
  isHardware: boolean;
  activeSceneId: string;
  previewOpen: boolean;
  showPreviewInRecord: boolean;
}> {
  if (activeNativeRec !== null) {
    return {
      recording: activeNativeRec.status === "recording",
      paused: activeNativeRec.status === "paused",
      filePath: activeNativeRec.finalFilePath,
      fileName: activeNativeRec.finalFileName,
      format: activeNativeRec.format,
      audioAttached: activeNativeRec.audioMode !== "none",
      webcamAttached: Boolean(activeNativeRec.webcamDevice),
      captureBackend: activeNativeRec.captureBackend,
      encoderLabel: activeNativeRec.encoder.label,
      isHardware: activeNativeRec.encoder.isHardware,
      activeSceneId: activeNativeRec.activeSceneId,
      previewOpen: activeNativeRec.previewOpen,
      showPreviewInRecord: activeNativeRec.showPreviewInRecord,
    };
  }

  studioPreviewState.pendingStartRequest = false;
  const wasIdlePreviewOpen = studioPreviewState.previewOpen;
  if (studioPreviewState.idleProc) {
    await closeIdleStudioPreviewProcess();
  }

  if (Array.isArray(opts.scenes) && opts.scenes.length > 0) {
    studioPreviewState.scenes = opts.scenes;
  }
  if (typeof opts.activeSceneId === "string" && opts.activeSceneId.trim()) {
    studioPreviewState.activeSceneId = opts.activeSceneId.trim();
  }
  if (typeof opts.showPreviewInRecord === "boolean") {
    studioPreviewState.showPreviewInRecord = opts.showPreviewInRecord;
  }

  const wantPreviewInSession =
    typeof opts.openPreview === "boolean" ? opts.openPreview : wasIdlePreviewOpen;

  const caps = await getScreenRecordCapabilities();
  const nativeBin = resolveNativeSnipEngineExecutable();
  const ffmpegBin = resolveFfmpegExecutable() ?? "ffmpeg";

  if (!nativeBin && !caps.ffmpegAvailable) {
    throw new Error("Engine perekam layar tidak tersedia. Pastikan Windows Media Foundation atau FFmpeg terpasang.");
  }

  const outDir = baseDir ?? caps.recordingsDir;
  await fs.mkdir(outDir, { recursive: true });
  const sessionId = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const stagingDir = path.join(outDir, ".staging", sessionId);
  await fs.mkdir(stagingDir, { recursive: true });

  const format: ScreenRecordFormat = opts.format ?? "mp4";
  const fps = Math.min(60, Math.max(12, Math.round(opts.fps || (format === "gif" ? 15 : 60))));
  const defaultBitrate = fps >= 60 ? 14_000_000 : 8_000_000;
  const bitrate = Math.min(40_000_000, Math.max(2_000_000, Math.round(opts.bitrate || defaultBitrate)));
  const height = Math.max(0, Math.round(opts.height ?? 0));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const finalFileName = `aiku-rec-${stamp}-${fps}fps.${format}`;
  const finalFilePath = path.join(outDir, finalFileName);

  const pref = opts.encoderPreference ?? "auto";
  const chosenEncoder =
    pref === "cpu"
      ? CPU_FALLBACK_ENCODER
      : caps.encoders.find((e) => e.isHardware && e.id !== "wgc_mf_hw") ?? caps.bestEncoder;

  const micGain = Math.min(2.0, Math.max(0, opts.micGain ?? 1.0));
  const desktopGain = Math.min(2.0, Math.max(0, opts.desktopGain ?? 1.0));

  let chosenAudio: string | null = null;
  if ((opts.audioMode === "mic" || opts.audioMode === "both") && format !== "gif" && micGain > 0.01) {
    const requestedDev = opts.audioDevice?.trim();
    if (requestedDev && caps.audioDevices.includes(requestedDev)) {
      chosenAudio = requestedDev;
    } else {
      chosenAudio = caps.audioDevices[0] ?? "default-mic";
    }
  }

  let chosenDesktopAudio: string | null = null;
  if ((opts.audioMode === "system" || opts.audioMode === "both") && format !== "gif" && desktopGain > 0.01) {
    const reqDesk = opts.desktopAudioDevice?.trim();
    if (reqDesk && caps.audioDevices.includes(reqDesk)) {
      chosenDesktopAudio = reqDesk;
    } else if (caps.systemAudioAvailable) {
      chosenDesktopAudio = "wasapi-loopback";
    } else {
      const loopback = caps.audioDevices.find((d) => /stereo\s*mix|loopback|cable|voicemeeter|what\s*u\s*hear/i.test(d));
      chosenDesktopAudio = loopback ?? null;
    }
  }

  let chosenWebcam: string | null = null;
  const reqCam = opts.webcamDevice?.trim();
  if (reqCam && format !== "gif") {
    if (caps.videoDevices.includes(reqCam)) {
      chosenWebcam = reqCam;
    } else if (reqCam === "auto" && caps.videoDevices[0]) {
      chosenWebcam = caps.videoDevices[0];
    }
  }

  const targetMode: ScreenRecordTargetMode = opts.targetMode ?? "desktop";
  const region =
    targetMode === "region" || targetMode === "freeform" || (targetMode === "window" && opts.region)
      ? sanitizeCaptureRegion(opts.region)
      : null;

  let displayRegion: ScreenRecordRegion | null = null;
  if (targetMode === "desktop" && typeof opts.displayIndex === "number" && opts.displayIndex >= 0) {
    const mon = caps.displays.find((d) => d.index === opts.displayIndex);
    if (mon && caps.displays.length > 1) {
      displayRegion = sanitizeCaptureRegion({
        x: Math.max(0, mon.x),
        y: Math.max(0, mon.y),
        width: mon.width,
        height: mon.height,
      });
    }
  }

  const qualityProfile: ScreenRecordQualityProfile = opts.qualityProfile ?? (fps >= 60 ? "gaming" : "balanced");
  const rateControl: ScreenRecordRateControl = opts.rateControl ?? "cqp";
  const defaultCqp =
    qualityProfile === "light" ? 24 : qualityProfile === "ultra" ? 18 : qualityProfile === "gaming" ? 20 : 21;
  const qualityCqp = Math.min(30, Math.max(15, Math.round(opts.qualityCqp ?? defaultCqp)));
  const resolvedDisplayIdx = typeof opts.displayIndex === "number" && opts.displayIndex >= 0 ? opts.displayIndex : 0;
  const watermarkText = (opts.watermarkText ?? "").trim().slice(0, 48);

  const preferNativeMf =
    Boolean(nativeBin) &&
    caps.nativeEngineAvailable &&
    pref !== "cpu" &&
    !chosenWebcam &&
    !watermarkText;

  const useDxgiDefault =
    caps.ddagrabAvailable &&
    targetMode !== "window" &&
    targetMode !== "freeform" &&
    !(opts.displayIndex === -1 && caps.displays.length > 1);

  const captureBackend: ScreenRecordCaptureBackend = preferNativeMf
    ? "wgc-mf"
    : useDxgiDefault
      ? "dxgi"
      : "gdigrab";

  let resolvedHwnd = Math.max(0, Math.trunc(opts.windowHwnd ?? 0));
  if (targetMode === "window" && resolvedHwnd === 0 && opts.windowTitle?.trim()) {
    const wins = await listRecordableWindows();
    const matched = wins.find((w) => w.title === opts.windowTitle?.trim());
    if (matched?.hwnd) resolvedHwnd = matched.hwnd;
  }

  const effectiveScenes =
    opts.scenes && opts.scenes.length > 0 ? opts.scenes : studioPreviewState.scenes;
  const effectiveActiveSceneId =
    opts.activeSceneId?.trim() ||
    studioPreviewState.activeSceneId ||
    effectiveScenes[0]?.id ||
    "scene-1";

  const session: ActiveNativeRecordingSession = {
    sessionId,
    engineKind: preferNativeMf ? "native-mf" : "ffmpeg",
    ffmpegBin,
    nativeMp4SourcePath: null,
    stagingDir,
    finalFilePath,
    finalFileName,
    format,
    fps,
    height,
    bitrate,
    rateControl,
    qualityCqp,
    qualityProfile,
    captureBackend,
    displayIndex: resolvedDisplayIdx,
    drawMouse: opts.drawMouse !== false,
    voiceClarity: opts.voiceClarity !== false,
    targetMode,
    windowTitle: (opts.windowTitle ?? "").trim(),
    windowHwnd: resolvedHwnd,
    maskPath: opts.maskPath?.trim() || null,
    zoomMode: opts.zoomMode ?? "off",
    zoomScale: Math.min(4.0, Math.max(1.2, Number(opts.zoomScale ?? 2.0) || 2.0)),
    zoomSpeed: opts.zoomSpeed ?? "balanced",
    zoomLatched: opts.zoomMode === "always",
    scenes: effectiveScenes,
    activeSceneId: effectiveActiveSceneId,
    previewOpen: wantPreviewInSession,
    showPreviewInRecord: studioPreviewState.showPreviewInRecord,
    stopRequestedFromPreview: false,
    region,
    displayRegion,
    watermarkText,
    audioMode: opts.audioMode,
    audioDevice: chosenAudio,
    micGain,
    desktopAudioDevice: chosenDesktopAudio,
    desktopGain,
    webcamDevice: chosenWebcam,
    webcamPosition: opts.webcamPosition ?? "br",
    webcamScale: Math.min(0.38, Math.max(0.14, opts.webcamScale ?? 0.22)),
    encoder: preferNativeMf ? WGC_MF_HARDWARE_ENCODER : chosenEncoder,
    segments: [],
    proc: null,
    activeSegmentPath: null,
    status: "recording",
    accumulatedMs: 0,
    segmentStartedAtMs: Date.now(),
    lastStderr: "",
    lastStopJson: null,
  };

  activeNativeRec = session;
  studioPreviewState.previewOpen = wantPreviewInSession;
  try {
    if (preferNativeMf && nativeBin) {
      try {
        await spawnNativeMfRecordingProcess(session, nativeBin);
      } catch (nativeErr) {
        if (!caps.ffmpegAvailable) throw nativeErr;
        session.engineKind = "ffmpeg";
        session.captureBackend = useDxgiDefault ? "dxgi" : "gdigrab";
        session.encoder = chosenEncoder;
        session.segments = [];
        session.previewOpen = false;
        await spawnRecordingSegment(session);
      }
    } else {
      session.previewOpen = false;
      await spawnRecordingSegment(session);
    }
  } catch (err) {
    activeNativeRec = null;
    studioPreviewState.previewOpen = false;
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }

  return {
    recording: true,
    paused: false,
    filePath: finalFilePath,
    fileName: finalFileName,
    format,
    audioAttached: format !== "gif" && opts.audioMode !== "none",
    webcamAttached: Boolean(chosenWebcam),
    captureBackend: session.captureBackend,
    encoderLabel: session.encoder.label,
    isHardware: session.encoder.isHardware,
    activeSceneId: session.activeSceneId,
    previewOpen: session.previewOpen,
    showPreviewInRecord: session.showPreviewInRecord,
  };
}

export async function toggleNativeScreenRecordZoom(opts?: {
  active?: boolean;
}): Promise<{ ok: boolean; zoomActive: boolean; zoomMode: ScreenRecordZoomMode; zoomScale: number }> {
  const rec = activeNativeRec;
  if (!rec) {
    throw new Error("Tidak ada sesi perekaman layar yang aktif.");
  }
  const nextActive = typeof opts?.active === "boolean" ? opts.active : !rec.zoomLatched;
  rec.zoomLatched = nextActive;
  if (rec.engineKind === "native-mf" && rec.proc && rec.proc.exitCode === null) {
    try {
      rec.proc.stdin?.write(nextActive ? "ZOOM_ON\n" : "ZOOM_OFF\n");
    } catch {}
  }
  return {
    ok: true,
    zoomActive: rec.zoomLatched,
    zoomMode: rec.zoomMode,
    zoomScale: rec.zoomScale,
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
  if (rec.engineKind === "native-mf" && rec.proc && rec.proc.exitCode === null) {
    rec.status = "paused";
    rec.accumulatedMs += Math.max(0, Date.now() - rec.segmentStartedAtMs);
    try {
      rec.proc.stdin?.write("PAUSE\n");
    } catch {}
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
  if (rec.engineKind === "native-mf" && rec.proc && rec.proc.exitCode === null) {
    rec.segmentStartedAtMs = Date.now();
    rec.status = "recording";
    try {
      rec.proc.stdin?.write("RESUME\n");
    } catch {}
    return {
      recording: true,
      paused: false,
      elapsedMs: rec.accumulatedMs,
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
  activeSceneId: string;
  previewOpen: boolean;
  showPreviewInRecord: boolean;
  zoomActive: boolean;
  startRequested: boolean;
  stopRequested: boolean;
}> {
  const startReq = studioPreviewState.pendingStartRequest;
  studioPreviewState.pendingStartRequest = false;

  const rec = activeNativeRec;
  if (!rec) {
    const idleAlive = Boolean(studioPreviewState.idleProc && studioPreviewState.idleProc.exitCode === null);
    if (!idleAlive) {
      studioPreviewState.previewOpen = false;
    }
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
      fps: 60,
      targetMode: "desktop",
      fileName: "",
      filePath: "",
      audioAttached: false,
      activeSceneId: studioPreviewState.activeSceneId,
      previewOpen: studioPreviewState.previewOpen,
      showPreviewInRecord: studioPreviewState.showPreviewInRecord,
      zoomActive: false,
      startRequested: startReq,
      stopRequested: false,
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

  const autoStoppedFromPreview =
    rec.stopRequestedFromPreview ||
    (rec.engineKind === "native-mf" && rec.proc === null && rec.lastStopJson !== null);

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
    audioAttached: rec.audioMode !== "none" && rec.format !== "gif",
    activeSceneId: rec.activeSceneId,
    previewOpen: rec.previewOpen,
    showPreviewInRecord: rec.showPreviewInRecord,
    zoomActive: rec.zoomLatched,
    startRequested: false,
    stopRequested: autoStoppedFromPreview,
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
  previewOpen: boolean;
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
      previewOpen: studioPreviewState.previewOpen,
    };
  }
  activeNativeRec = null;

  if (rec.engineKind === "native-mf") {
    const keepPreviewAfterStop = rec.previewOpen;
    if (rec.proc) {
      const proc = rec.proc;
      rec.proc = null;
      if (rec.status === "recording") {
        rec.accumulatedMs += Math.max(0, Date.now() - rec.segmentStartedAtMs);
      }
      rec.status = "finalizing";
      await closeNativeMfProcessGracefully(rec, proc);
    }

    try {
      const srcMp4 = rec.nativeMp4SourcePath ?? rec.finalFilePath;
      if (rec.format === "gif" && fsSync.existsSync(srcMp4)) {
        const okGif = await convertVideoToAdaptiveGif(
          rec.ffmpegBin,
          srcMp4,
          rec.finalFilePath,
          Math.min(rec.fps, 18)
        );
        if (!okGif) {
          const fallbackMp4Name = rec.finalFileName.replace(/\.gif$/i, ".mp4");
          const fallbackMp4Path = path.join(path.dirname(rec.finalFilePath), fallbackMp4Name);
          await fs.rename(srcMp4, fallbackMp4Path);
          rec.finalFileName = fallbackMp4Name;
          rec.finalFilePath = fallbackMp4Path;
          rec.format = "mp4";
        }
      } else if (rec.format === "mkv" && fsSync.existsSync(srcMp4)) {
        const remux = await runFfmpegJob(
          rec.ffmpegBin,
          ["-y", "-hide_banner", "-loglevel", "error", "-i", srcMp4, "-c", "copy", rec.finalFilePath],
          30_000
        );
        if (!remux.ok) {
          const fallbackMp4Name = rec.finalFileName.replace(/\.mkv$/i, ".mp4");
          const fallbackMp4Path = path.join(path.dirname(rec.finalFilePath), fallbackMp4Name);
          await fs.rename(srcMp4, fallbackMp4Path);
          rec.finalFileName = fallbackMp4Name;
          rec.finalFilePath = fallbackMp4Path;
          rec.format = "mp4";
        }
      }

      let sizeBytes = 0;
      try {
        const st = await fs.stat(rec.finalFilePath);
        sizeBytes = st.size;
      } catch {
        sizeBytes = 0;
      }

      if (keepPreviewAfterStop || rec.lastStopJson?.previewWasOpen) {
        await spawnIdleStudioPreviewProcess().catch(() => false);
      } else {
        studioPreviewState.previewOpen = false;
      }

      return {
        saved: sizeBytes > 256,
        filePath: rec.finalFilePath,
        fileName: rec.finalFileName,
        format: rec.format,
        sizeBytes,
        durationMs: rec.lastStopJson?.durationMs || rec.accumulatedMs,
        encoderLabel: rec.encoder.label,
        previewOpen: studioPreviewState.previewOpen,
      };
    } finally {
      await fs.rm(rec.stagingDir, { recursive: true, force: true }).catch(() => {});
    }
  }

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
        previewOpen: studioPreviewState.previewOpen,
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
      const remuxArgs =
        validSegments.length === 1 && validSegments[0]
          ? [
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
            ]
          : [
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
            ];
      const remuxRes = await runFfmpegJob(rec.ffmpegBin, remuxArgs, 45_000);
      if (!remuxRes.ok) {
        const fallbackIn =
          validSegments.length === 1 && validSegments[0]
            ? ["-i", validSegments[0]]
            : ["-f", "concat", "-safe", "0", "-i", concatListPath];
        await runFfmpegJob(
          rec.ffmpegBin,
          [
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            ...fallbackIn,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "21",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-movflags",
            "+faststart",
            rec.finalFilePath,
          ],
          60_000
        );
      }
    } else {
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
      previewOpen: studioPreviewState.previewOpen,
    };
  } finally {
    await fs.rm(rec.stagingDir, { recursive: true, force: true }).catch(() => {});
  }
}

interface ActiveWgcStreamSession {
  sessionId: string;
  stagingDir: string;
  tempFilePath: string;
  finalFilePath: string;
  finalFileName: string;
  targetFormat: ScreenRecordFormat;
  sourceExt: "mp4" | "webm";
  fps: number;
  bytesWritten: number;
}

const activeWgcStreams = new Map<string, ActiveWgcStreamSession>();

export async function startWgcRecordingFile(
  opts: {
    format: ScreenRecordFormat;
    mimeType: string;
    fps: number;
  },
  baseDir = defaultRecordingsDir()
): Promise<{ sessionId: string; fileName: string }> {
  const outDir = baseDir;
  const sessionId = `wgc_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const stagingDir = path.join(outDir, ".staging", sessionId);
  await fs.mkdir(stagingDir, { recursive: true });

  const isMp4Source = /mp4/i.test(opts.mimeType);
  const sourceExt: "mp4" | "webm" = isMp4Source ? "mp4" : "webm";
  const fps = Math.min(60, Math.max(12, Math.round(opts.fps || 30)));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const targetFormat: ScreenRecordFormat = opts.format ?? "mp4";
  const finalExt = targetFormat === "gif" ? "gif" : targetFormat === "mkv" ? "mkv" : "mp4";
  const finalFileName = `aiku-rec-${stamp}-${fps}fps.${finalExt}`;
  const finalFilePath = path.join(outDir, finalFileName);
  const tempFilePath = path.join(stagingDir, `stream.${sourceExt}`);

  await fs.writeFile(tempFilePath, Buffer.alloc(0));
  activeWgcStreams.set(sessionId, {
    sessionId,
    stagingDir,
    tempFilePath,
    finalFilePath,
    finalFileName,
    targetFormat,
    sourceExt,
    fps,
    bytesWritten: 0,
  });

  return { sessionId, fileName: finalFileName };
}

export async function appendWgcRecordingChunk(opts: {
  sessionId: string;
  chunkBase64: string;
}): Promise<{ bytesWritten: number }> {
  const sess = activeWgcStreams.get(opts.sessionId);
  if (!sess) {
    throw new Error("Sesi rekaman WGC tidak ditemukan.");
  }
  const buf = Buffer.from(opts.chunkBase64, "base64");
  if (buf.length > 0) {
    await fs.appendFile(sess.tempFilePath, buf);
    sess.bytesWritten += buf.length;
  }
  return { bytesWritten: sess.bytesWritten };
}

export async function finishWgcRecordingFile(opts: {
  sessionId: string;
  durationMs: number;
  cancel?: boolean;
}): Promise<{
  saved: boolean;
  filePath: string;
  fileName: string;
  format: string;
  sizeBytes: number;
  durationMs: number;
}> {
  const sess = activeWgcStreams.get(opts.sessionId);
  if (!sess) {
    return { saved: false, filePath: "", fileName: "", format: "mp4", sizeBytes: 0, durationMs: 0 };
  }
  activeWgcStreams.delete(opts.sessionId);

  try {
    if (opts.cancel || sess.bytesWritten < 256) {
      return { saved: false, filePath: "", fileName: "", format: sess.targetFormat, sizeBytes: 0, durationMs: 0 };
    }

    await fs.mkdir(path.dirname(sess.finalFilePath), { recursive: true });
    let finalPath = sess.finalFilePath;
    let finalName = sess.finalFileName;
    let finalFmt: string = sess.targetFormat;

    const ffmpegBin = resolveFfmpegExecutable();

    if (sess.targetFormat === "gif" && ffmpegBin) {
      const okGif = await convertVideoToAdaptiveGif(ffmpegBin, sess.tempFilePath, finalPath, Math.min(sess.fps, 15));
      if (!okGif) {
        finalName = sess.finalFileName.replace(/\.gif$/i, `.${sess.sourceExt}`);
        finalPath = path.join(path.dirname(sess.finalFilePath), finalName);
        finalFmt = sess.sourceExt;
        await fs.rename(sess.tempFilePath, finalPath);
      }
    } else if (sess.sourceExt === "mp4" && sess.targetFormat === "mp4") {
      // Langsung pindah atomik <5ms tanpa re-encode!
      await fs.rename(sess.tempFilePath, finalPath);
    } else if (ffmpegBin) {
      // Remux cepat lossless (-c:v copy) dari WebM H.264/VP9 ke MP4/MKV (<0.4 dtk), fallback simpan WebM murni
      const remuxArgs =
        sess.targetFormat === "mkv"
          ? ["-y", "-hide_banner", "-loglevel", "error", "-i", sess.tempFilePath, "-c", "copy", finalPath]
          : [
              "-y",
              "-hide_banner",
              "-loglevel",
              "error",
              "-i",
              sess.tempFilePath,
              "-c:v",
              "copy",
              "-c:a",
              "aac",
              "-b:a",
              "160k",
              "-movflags",
              "+faststart",
              finalPath,
            ];
      const remux = await runFfmpegJob(ffmpegBin, remuxArgs, 30_000);
      if (!remux.ok) {
        // Jika codec WebM adalah VP8/VP9 yang tidak bisa stream-copy ke MP4, simpan langsung sebagai WebM murni (0% beban CPU!)
        finalName = sess.finalFileName.replace(/\.(mp4|mkv)$/i, ".webm");
        finalPath = path.join(path.dirname(sess.finalFilePath), finalName);
        finalFmt = "webm";
        await fs.rename(sess.tempFilePath, finalPath);
      }
    } else {
      finalName = sess.finalFileName.replace(/\.(mp4|mkv|gif)$/i, `.${sess.sourceExt}`);
      finalPath = path.join(path.dirname(sess.finalFilePath), finalName);
      finalFmt = sess.sourceExt;
      await fs.rename(sess.tempFilePath, finalPath);
    }

    let sizeBytes = 0;
    try {
      const st = await fs.stat(finalPath);
      sizeBytes = st.size;
    } catch {}

    return {
      saved: sizeBytes > 0,
      filePath: finalPath,
      fileName: finalName,
      format: finalFmt,
      sizeBytes,
      durationMs: Math.max(0, Math.round(opts.durationMs || 0)),
    };
  } finally {
    await fs.rm(sess.stagingDir, { recursive: true, force: true }).catch(() => {});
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
  if (![".mp4", ".gif", ".mkv", ".webm", ".png"].includes(ext)) {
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
      if (![".mp4", ".gif", ".mkv", ".webm", ".png"].includes(ext)) continue;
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
      if (ext === ".png") {
        throw new Error("File tangkapan gambar PNG tidak dapat dikonversi ke GIF video.");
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
