import { type ChildProcessByStdio, spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import readline from "node:readline";
import type { Readable, Writable } from "node:stream";
import { z } from "zod";

export interface SystemTelemetrySnapshot {
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  netRxBytesPerSec: number;
  netTxBytesPerSec: number;
  powerStatus: "AC" | "Battery";
  batteryPercent: number;
  diskUsedPercent: number;
  diskFreeGb: number;
  volumePercent: number;
  volumeMuted: boolean;
  uptimeSeconds: number;
  userIdleMs: number;
  isFullscreen: boolean;
}

export const LedgeControlActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("SET_VOLUME"), value: z.number().min(0).max(100) }),
  z.object({ action: z.literal("SET_BRIGHTNESS"), value: z.number().min(5).max(100) }),
  z.object({ action: z.literal("CYCLE_BRIGHTNESS") }),
  z.object({ action: z.literal("TAKE_SCREENSHOT") }),
  z.object({ action: z.literal("TOGGLE_DARK_MODE") }),
  z.object({ action: z.literal("LOCK_SCREEN") }),
  z.object({ action: z.literal("TOGGLE_KEEP_AWAKE"), enabled: z.boolean() }),
]);

export type LedgeControlAction = z.infer<typeof LedgeControlActionSchema>;

// Pure Node.js instant CPU delta tracker (0ms, zero child process!)
let prevCpuTotals: { idle: number; total: number } | null = null;

function sampleCpuPercentInstant(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }
  if (!prevCpuTotals) {
    prevCpuTotals = { idle, total };
    return 8;
  }
  const dIdle = idle - prevCpuTotals.idle;
  const dTotal = total - prevCpuTotals.total;
  prevCpuTotals = { idle, total };
  if (dTotal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - dIdle / dTotal) * 100)));
}

/**
 * Satu daemon PowerShell mikro yang persisten & hemat CPU (0 spawn ulang, 0 kompilasi csc.exe berulang!).
 * Menginisialisasi CoreAudio COM, .NET PowerStatus/NetworkInterface, dan WinRT GSMTC Media HANYA SEKALI,
 * lalu melayani kueri TELEMETRY, SET_VOL, dan MEDIA dalam ~2-5ms per perintah.
 */
const PERSISTENT_WIN_BRIDGE_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction SilentlyContinue

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int f();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

public static class AikuAudio {
  private static IAudioEndpointVolume GetEpv() {
    var enumerator = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev;
    enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
    Guid epvid = typeof(IAudioEndpointVolume).GUID;
    IAudioEndpointVolume epv;
    dev.Activate(ref epvid, 23, 0, out epv);
    return epv;
  }
  public static void SetVol(float level) {
    var epv = GetEpv();
    epv.SetMute(level <= 0.005f, Guid.Empty);
    epv.SetMasterVolumeLevelScalar(Math.Max(0f, Math.Min(1f, level)), Guid.Empty);
  }
  public static int GetVol() {
    float v;
    GetEpv().GetMasterVolumeLevelScalar(out v);
    return (int)Math.Round(v * 100f);
  }
  public static bool GetMute() {
    bool m;
    GetEpv().GetMute(out m);
    return m;
  }
}

public static class AikuUserActivity {
  [StructLayout(LayoutKind.Sequential)]
  struct LASTINPUTINFO {
    public uint cbSize;
    public uint dwTime;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct RECT {
    public int Left, Top, Right, Bottom;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct MONITORINFO {
    public uint cbSize;
    public RECT rcMonitor;
    public RECT rcWork;
    public uint dwFlags;
  }

  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
  [DllImport("user32.dll", CharSet = CharSet.Auto)] static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);

  public static long GetIdleMs() {
    var lii = new LASTINPUTINFO();
    lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
    if (!GetLastInputInfo(ref lii)) return 0;
    uint nowTick = unchecked((uint)Environment.TickCount);
    return (long)(nowTick - lii.dwTime);
  }

  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint format);
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr hWndNewOwner);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint uFormat);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr hMem);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr hMem);

  public static bool IsForegroundFullscreen() {
    IntPtr hwnd = GetForegroundWindow();
    if (hwnd == IntPtr.Zero) return false;
    var sb = new System.Text.StringBuilder(64);
    GetClassName(hwnd, sb, sb.Capacity);
    string cls = sb.ToString();
    if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Windows.UI.Core.CoreWindow") {
      return false;
    }
    RECT wr;
    if (!GetWindowRect(hwnd, out wr)) return false;
    IntPtr mon = MonitorFromWindow(hwnd, 2);
    if (mon == IntPtr.Zero) return false;
    var mi = new MONITORINFO();
    mi.cbSize = (uint)Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(mon, ref mi)) return false;
    int mw = mi.rcMonitor.Right - mi.rcMonitor.Left;
    int mh = mi.rcMonitor.Bottom - mi.rcMonitor.Top;
    if (mw <= 0 || mh <= 0) return false;
    int ww = wr.Right - wr.Left;
    int wh = wr.Bottom - wr.Top;
    return wr.Left <= mi.rcMonitor.Left + 2 &&
           wr.Top <= mi.rcMonitor.Top + 2 &&
           ww >= mw - 4 &&
           wh >= mh - 4;
  }

  public static string GetForegroundTitle() {
    IntPtr hwnd = GetForegroundWindow();
    if (hwnd == IntPtr.Zero) return "";
    var sb = new System.Text.StringBuilder(300);
    GetWindowText(hwnd, sb, sb.Capacity);
    return sb.ToString();
  }

  public static string GetForegroundProcessName() {
    IntPtr hwnd = GetForegroundWindow();
    if (hwnd == IntPtr.Zero) return "";
    uint pid;
    GetWindowThreadProcessId(hwnd, out pid);
    if (pid == 0) return "";
    try {
      return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName;
    } catch {
      return "";
    }
  }

  public static uint GetClipSeq() {
    return GetClipboardSequenceNumber();
  }

  public static string ReadClipboardText(int maxLen) {
    if (!IsClipboardFormatAvailable(13)) return "";
    if (!OpenClipboard(IntPtr.Zero)) return "";
    try {
      IntPtr handle = GetClipboardData(13);
      if (handle == IntPtr.Zero) return "";
      IntPtr ptr = GlobalLock(handle);
      if (ptr == IntPtr.Zero) return "";
      try {
        string s = Marshal.PtrToStringUni(ptr);
        if (string.IsNullOrEmpty(s)) return "";
        return s.Length > maxLen ? s.Substring(0, maxLen) : s;
      } finally {
        GlobalUnlock(handle);
      }
    } finally {
      CloseClipboard();
    }
  }
}
"@ -ErrorAction SilentlyContinue

$script:asTaskGeneric = $null
$script:gsmtcMgr = $null
$script:lastClipSeq = -1L

try {
  $script:asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*'
  })[0]
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
} catch {}

function Await-WinRt($WinRtTask, $ResultType) {
  $asTask = $script:asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(1800) | Out-Null
  return $netTask.Result
}

while (($cmdLine = [Console]::In.ReadLine()) -ne $null) {
  $cmd = $cmdLine.Trim()
  if ([string]::IsNullOrEmpty($cmd)) { continue }

  if ($cmd -eq 'TELEMETRY') {
    $vol = try { [AikuAudio]::GetVol() } catch { 60 }
    $muted = try { [AikuAudio]::GetMute() } catch { $vol -eq 0 }
    $batPct = 100
    $ac = 'AC'
    try {
      $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
      if ($ps) {
        $pct = [int][Math]::Round($ps.BatteryLifePercent * 100)
        if ($pct -ge 0 -and $pct -le 100) { $batPct = $pct }
        if ($ps.PowerLineStatus -eq [System.Windows.Forms.PowerLineStatus]::Offline) { $ac = 'Battery' }
      }
    } catch {}

    $rx = 0L
    $tx = 0L
    try {
      foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($ni.OperationalStatus -eq [System.Net.NetworkInformation.OperationalStatus]::Up -and
            $ni.NetworkInterfaceType -ne [System.Net.NetworkInformation.NetworkInterfaceType]::Loopback) {
          $st = $ni.GetIPStatistics()
          $rx += [int64]$st.BytesReceived
          $tx += [int64]$st.BytesSent
        }
      }
    } catch {}

    $idleMs = try { [int64][AikuUserActivity]::GetIdleMs() } catch { 0L }
    $isFs = try { [bool][AikuUserActivity]::IsForegroundFullscreen() } catch { $false }

    [Console]::Out.WriteLine((@{
      vol = $vol
      muted = [bool]$muted
      batPct = $batPct
      ac = $ac
      rxTotal = $rx
      txTotal = $tx
      idleMs = $idleMs
      isFullscreen = $isFs
    } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
    continue
  }

  if ($cmd.StartsWith('SET_VOL:')) {
    $valStr = $cmd.Substring(8)
    try {
      $scalar = [float]::Parse($valStr, [System.Globalization.CultureInfo]::InvariantCulture)
      [AikuAudio]::SetVol($scalar)
      $actual = try { [AikuAudio]::GetVol() } catch { [int][Math]::Round($scalar * 100) }
      [Console]::Out.WriteLine((@{ ok = $true; vol = $actual } | ConvertTo-Json -Compress))
    } catch {
      [Console]::Out.WriteLine('{"ok":false}')
    }
    [Console]::Out.Flush()
    continue
  }

  if ($cmd.StartsWith('MEDIA:')) {
    $act = $cmd.Substring(6)
    try {
      if ($null -eq $script:gsmtcMgr -and $null -ne $script:asTaskGeneric) {
        $script:gsmtcMgr = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
      }
      $sess = if ($null -ne $script:gsmtcMgr) { $script:gsmtcMgr.GetCurrentSession() } else { $null }
      if ($null -eq $sess) {
        [Console]::Out.WriteLine('{"active":false}')
        [Console]::Out.Flush()
        continue
      }
      if ($act -eq 'toggle') {
        [void](Await-WinRt ($sess.TryTogglePlayPauseAsync()) ([bool]))
      } elseif ($act -eq 'next') {
        [void](Await-WinRt ($sess.TrySkipNextAsync()) ([bool]))
      } elseif ($act -eq 'prev') {
        [void](Await-WinRt ($sess.TrySkipPreviousAsync()) ([bool]))
      }
      $info = Await-WinRt ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $pb = $sess.GetPlaybackInfo()
      $title = if ($info.Title) { [string]$info.Title } else { '' }
      $artist = if ($info.Artist) { [string]$info.Artist } else { '' }
      $status = if ($pb) { $pb.PlaybackStatus.ToString() } else { 'Unknown' }
      if ([string]::IsNullOrWhiteSpace($title) -and [string]::IsNullOrWhiteSpace($artist)) {
        [Console]::Out.WriteLine('{"active":false}')
      } else {
        [Console]::Out.WriteLine((@{
          active = $true
          title = $title
          artist = $artist
          status = $status
        } | ConvertTo-Json -Compress))
      }
    } catch {
      $script:gsmtcMgr = $null
      [Console]::Out.WriteLine('{"active":false}')
    }
    [Console]::Out.Flush()
    continue
  }

  if ($cmd -eq 'CONTEXT' -or $cmd -eq 'CONTEXT:FORCE') {
    $proc = try { [AikuUserActivity]::GetForegroundProcessName() } catch { '' }
    $title = try { [AikuUserActivity]::GetForegroundTitle() } catch { '' }
    $clipSeq = try { [int64][AikuUserActivity]::GetClipSeq() } catch { 0L }
    $clipChanged = ($cmd -eq 'CONTEXT:FORCE') -or ($clipSeq -ne $script:lastClipSeq)
    $clipText = $null
    if ($clipChanged) {
      $script:lastClipSeq = $clipSeq
      $clipText = try { [AikuUserActivity]::ReadClipboardText(4000) } catch { '' }
    }
    [Console]::Out.WriteLine((@{
      proc = $proc
      title = $title
      clipSeq = $clipSeq
      clipChanged = [bool]$clipChanged
      clipText = $clipText
    } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
    continue
  }

  [Console]::Out.WriteLine('{}')
  [Console]::Out.Flush()
}
`;

interface PersistentWinDaemon {
  child: ChildProcessByStdio<Writable, Readable, null>;
  rl: readline.Interface;
}

let activeWinDaemon: PersistentWinDaemon | null = null;
let winDaemonQueue: Promise<unknown> = Promise.resolve();

function disposeWinDaemon(): void {
  if (!activeWinDaemon) return;
  const cur = activeWinDaemon;
  activeWinDaemon = null;
  try {
    cur.rl.close();
    cur.child.kill();
  } catch {}
}

function ensureWinDaemon(): PersistentWinDaemon | null {
  if (process.platform !== "win32") return null;
  if (
    activeWinDaemon &&
    activeWinDaemon.child.exitCode === null &&
    !activeWinDaemon.child.killed
  ) {
    return activeWinDaemon;
  }

  disposeWinDaemon();
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle",
      "Hidden",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      PERSISTENT_WIN_BRIDGE_SCRIPT,
    ],
    {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    }
  );

  if (child.pid) {
    try {
      os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {}
  }

  child.on("exit", () => {
    if (activeWinDaemon?.child === child) {
      activeWinDaemon = null;
    }
  });
  child.on("error", () => {
    if (activeWinDaemon?.child === child) {
      activeWinDaemon = null;
    }
  });

  // Jangan menghalangi penutupan proses utama Node.js
  child.unref();
  (child.stdin as unknown as { unref?: () => void }).unref?.();
  (child.stdout as unknown as { unref?: () => void }).unref?.();

  const rl = readline.createInterface({
    input: child.stdout,
    crlfDelay: Infinity,
    terminal: false,
  });

  activeWinDaemon = { child, rl };
  return activeWinDaemon;
}

export function sendWinBridgeCommand(command: string, timeoutMs = 3500): Promise<string> {
  if (process.platform !== "win32") {
    return Promise.resolve("");
  }

  const task = async (): Promise<string> => {
    const daemon = ensureWinDaemon();
    if (!daemon) return "";

    return new Promise<string>((resolve) => {
      let settled = false;
      const finish = (line: string): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        daemon.rl.off("line", onLine);
        daemon.child.off("exit", onExit);
        resolve(line.trim());
      };

      const onLine = (line: string): void => {
        finish(line);
      };
      const onExit = (): void => {
        finish("");
      };

      const timer = setTimeout(() => {
        disposeWinDaemon();
        finish("");
      }, timeoutMs);
      timer.unref?.();

      daemon.rl.once("line", onLine);
      daemon.child.once("exit", onExit);

      try {
        daemon.child.stdin.write(`${command}\n`, "utf8");
      } catch {
        disposeWinDaemon();
        finish("");
      }
    });
  };

  const next = winDaemonQueue.then(task, task);
  winDaemonQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function runOneShotPowerShell(script: string, timeoutMs = 3500): Promise<string> {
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

async function sampleSystemDiskFast(): Promise<{ diskUsedPercent: number; diskFreeGb: number } | null> {
  try {
    const rootPath = process.platform === "win32" ? "C:\\" : "/";
    const stat = await fs.statfs(rootPath);
    const totalBytes = stat.blocks * stat.bsize;
    const freeBytes = stat.bavail * stat.bsize;
    if (totalBytes <= 0) return null;
    const usedBytes = Math.max(0, totalBytes - freeBytes);
    return {
      diskUsedPercent: Math.max(0, Math.min(100, Math.round((usedBytes / totalBytes) * 100))),
      diskFreeGb: Number((freeBytes / 1024 ** 3).toFixed(1)),
    };
  } catch {
    return null;
  }
}

export class WindowsTelemetryService {
  private cachedSlow = {
    powerStatus: "AC" as "AC" | "Battery",
    batteryPercent: 100,
    diskUsedPercent: 50,
    diskFreeGb: 50,
    volumePercent: 60,
    volumeMuted: false,
    netRxBytesPerSec: 0,
    netTxBytesPerSec: 0,
    userIdleMs: 0,
    isFullscreen: false,
  };
  private prevNetSample: { rx: number; tx: number; atMs: number } | null = null;
  private lastSlowRefreshMs = 0;
  private lastDiskRefreshMs = 0;
  private refreshing = false;
  private brightnessStep = 75;
  private awakeProc: ReturnType<typeof spawn> | null = null;

  public constructor() {
    sampleCpuPercentInstant();
  }

  private refreshSlowMetricsInBackground(): void {
    if (this.refreshing) return;
    const now = Date.now();
    if (now - this.lastSlowRefreshMs < 4000) return;
    this.refreshing = true;
    this.lastSlowRefreshMs = now;

    const needDisk = now - this.lastDiskRefreshMs >= 30_000;
    if (needDisk) {
      this.lastDiskRefreshMs = now;
    }

    void Promise.all([
      process.platform === "win32" ? sendWinBridgeCommand("TELEMETRY", 3500) : Promise.resolve(""),
      needDisk ? sampleSystemDiskFast() : Promise.resolve(null),
    ])
      .then(([output, diskInfo]) => {
        if (diskInfo) {
          this.cachedSlow.diskUsedPercent = diskInfo.diskUsedPercent;
          this.cachedSlow.diskFreeGb = diskInfo.diskFreeGb;
        }
        if (!output) return;
        const parsed = JSON.parse(output) as {
          vol?: number;
          muted?: boolean;
          batPct?: number;
          ac?: string;
          rxTotal?: number;
          txTotal?: number;
          idleMs?: number;
          isFullscreen?: boolean;
        };
        if (typeof parsed.vol === "number" && Number.isFinite(parsed.vol)) {
          this.cachedSlow.volumePercent = Math.max(0, Math.min(100, Math.round(parsed.vol)));
        }
        if (typeof parsed.muted === "boolean") {
          this.cachedSlow.volumeMuted = parsed.muted || this.cachedSlow.volumePercent === 0;
        }
        if (typeof parsed.batPct === "number") {
          this.cachedSlow.batteryPercent = Math.max(0, Math.min(100, parsed.batPct));
        }
        this.cachedSlow.powerStatus = parsed.ac === "Battery" ? "Battery" : "AC";
        if (typeof parsed.idleMs === "number" && Number.isFinite(parsed.idleMs) && parsed.idleMs >= 0) {
          this.cachedSlow.userIdleMs = Math.floor(parsed.idleMs);
        }
        if (typeof parsed.isFullscreen === "boolean") {
          this.cachedSlow.isFullscreen = parsed.isFullscreen;
        }

        const sampleAt = Date.now();
        if (typeof parsed.rxTotal === "number" && typeof parsed.txTotal === "number") {
          if (this.prevNetSample && sampleAt > this.prevNetSample.atMs) {
            const dtSec = (sampleAt - this.prevNetSample.atMs) / 1000;
            this.cachedSlow.netRxBytesPerSec = Math.max(
              0,
              Math.round((parsed.rxTotal - this.prevNetSample.rx) / dtSec)
            );
            this.cachedSlow.netTxBytesPerSec = Math.max(
              0,
              Math.round((parsed.txTotal - this.prevNetSample.tx) / dtSec)
            );
          }
          this.prevNetSample = { rx: parsed.rxTotal, tx: parsed.txTotal, atMs: sampleAt };
        }
      })
      .catch(() => {})
      .finally(() => {
        this.refreshing = false;
      });
  }

  public getSnapshot(): SystemTelemetrySnapshot {
    this.refreshSlowMetricsInBackground();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const memoryPercent = Math.max(1, Math.min(100, Math.round((usedMem / totalMem) * 100)));

    return {
      cpuPercent: sampleCpuPercentInstant(),
      memoryPercent,
      memoryUsedGb: Number((usedMem / 1024 ** 3).toFixed(1)),
      memoryTotalGb: Number((totalMem / 1024 ** 3).toFixed(1)),
      netRxBytesPerSec: this.cachedSlow.netRxBytesPerSec,
      netTxBytesPerSec: this.cachedSlow.netTxBytesPerSec,
      powerStatus: this.cachedSlow.powerStatus,
      batteryPercent: this.cachedSlow.batteryPercent,
      diskUsedPercent: this.cachedSlow.diskUsedPercent,
      diskFreeGb: this.cachedSlow.diskFreeGb,
      volumePercent: this.cachedSlow.volumePercent,
      volumeMuted: this.cachedSlow.volumeMuted,
      uptimeSeconds: Math.max(0, Math.floor(os.uptime())),
      userIdleMs: this.cachedSlow.userIdleMs,
      isFullscreen: this.cachedSlow.isFullscreen,
    };
  }

  public async executeControl(cmd: LedgeControlAction): Promise<{ ok: boolean; message: string; value?: number }> {
    switch (cmd.action) {
      case "SET_VOLUME": {
        const clamped = Math.max(0, Math.min(100, Math.round(cmd.value)));
        const scalar = (clamped / 100).toFixed(3);
        const raw = await sendWinBridgeCommand(`SET_VOL:${scalar}`, 5500);
        let appliedOk = false;
        let actualVol = clamped;
        try {
          const parsed = JSON.parse(raw) as { ok?: boolean; vol?: number };
          if (parsed.ok) {
            appliedOk = true;
            if (typeof parsed.vol === "number" && Number.isFinite(parsed.vol)) {
              actualVol = Math.max(0, Math.min(100, Math.round(parsed.vol)));
            }
          }
        } catch {}

        // Fallback sekali jalan jika daemon baru saja dingin/restart
        if (!appliedOk && process.platform === "win32") {
          const retryRaw = await sendWinBridgeCommand(`SET_VOL:${scalar}`, 6000);
          try {
            const parsed2 = JSON.parse(retryRaw) as { ok?: boolean; vol?: number };
            if (parsed2.ok) {
              appliedOk = true;
              if (typeof parsed2.vol === "number" && Number.isFinite(parsed2.vol)) {
                actualVol = Math.max(0, Math.min(100, Math.round(parsed2.vol)));
              }
            }
          } catch {}
        }

        this.cachedSlow.volumePercent = actualVol;
        this.cachedSlow.volumeMuted = actualVol === 0;
        return {
          ok: appliedOk || process.platform !== "win32",
          message: appliedOk
            ? `Volume Windows berhasil diatur ke ${actualVol}%`
            : `Gagal mengubah volume Windows (perangkat audio tidak merespons)`,
          value: actualVol,
        };
      }

      case "SET_BRIGHTNESS": {
        const target = Math.max(5, Math.min(100, Math.round(cmd.value)));
        this.brightnessStep = target;
        await runOneShotPowerShell(
          `(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue).WmiSetBrightness(1, ${target})`,
          3500
        );
        return { ok: true, message: `Kecerahan layar diatur ke ${target}%`, value: target };
      }

      case "CYCLE_BRIGHTNESS": {
        this.brightnessStep = this.brightnessStep >= 100 ? 25 : this.brightnessStep + 25;
        const target = this.brightnessStep;
        await runOneShotPowerShell(
          `(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue).WmiSetBrightness(1, ${target})`,
          3000
        );
        return { ok: true, message: `Kecerahan layar: ${target}%`, value: target };
      }

      case "TAKE_SCREENSHOT": {
        if (process.platform === "win32") {
          const child = spawn("explorer.exe", ["ms-screenclip:"], { detached: true, stdio: "ignore" });
          child.unref();
        }
        return { ok: true, message: "Membuka tangkapan layar Windows..." };
      }

      case "TOGGLE_DARK_MODE": {
        const out = await runOneShotPowerShell(
          `$p = 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'; $cur = (Get-ItemProperty -Path $p -Name AppsUseLightTheme).AppsUseLightTheme; $next = if ($cur -eq 0) { 1 } else { 0 }; Set-ItemProperty -Path $p -Name AppsUseLightTheme -Value $next; Set-ItemProperty -Path $p -Name SystemUsesLightTheme -Value $next; Write-Output $next`,
          3500
        );
        const isDark = out.trim() === "0";
        return { ok: true, message: isDark ? "Mode Gelap Windows aktif" : "Mode Terang Windows aktif" };
      }

      case "LOCK_SCREEN": {
        if (process.platform === "win32") {
          const child = spawn("rundll32.exe", ["user32.dll,LockWorkStation"], {
            detached: true,
            stdio: "ignore",
          });
          child.unref();
        }
        return { ok: true, message: "Mengunci layar..." };
      }

      case "TOGGLE_KEEP_AWAKE": {
        if (!cmd.enabled) {
          if (this.awakeProc && !this.awakeProc.killed) {
            try {
              this.awakeProc.kill();
            } catch {}
          }
          this.awakeProc = null;
          return { ok: true, message: "Mode Keep Awake dimatikan" };
        }
        if (process.platform === "win32" && (!this.awakeProc || this.awakeProc.killed)) {
          this.awakeProc = spawn(
            "powershell.exe",
            [
              "-NoProfile",
              "-WindowStyle",
              "Hidden",
              "-Command",
              `Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);' -Name WinAwake -Namespace Aiku; while ($true) { [Aiku.WinAwake]::SetThreadExecutionState(0x80000003) | Out-Null; Start-Sleep -Seconds 30 }`,
            ],
            { stdio: "ignore", windowsHide: true }
          );
          this.awakeProc.unref();
        }
        return { ok: true, message: "Keep Awake aktif — layar tidak akan tidur otomatis" };
      }
    }
  }
}
