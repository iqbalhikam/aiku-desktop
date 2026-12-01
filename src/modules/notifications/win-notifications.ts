import { execFile, spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export interface WindowsNotificationItem {
  id: string;
  appId: string;
  appName: string;
  isWhatsApp: boolean;
  category: "whatsapp" | "social" | "system";
  sender: string;
  body: string;
  arrivalTimeMs: number;
}

interface SqliteStatement {
  all: () => ReadonlyArray<Record<string, unknown>>;
}

interface SqliteDatabase {
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

interface NodeSqliteModule {
  DatabaseSync: new (location: string, options?: { readOnly?: boolean }) => SqliteDatabase;
}

let cachedSqliteModule: NodeSqliteModule | null | undefined = undefined;

async function loadNodeSqlite(): Promise<NodeSqliteModule | null> {
  if (cachedSqliteModule !== undefined) {
    return cachedSqliteModule;
  }
  try {
    const modName = "node:sqlite";
    const mod = (await import(modName)) as unknown as Partial<NodeSqliteModule>;
    if (typeof mod.DatabaseSync === "function") {
      cachedSqliteModule = { DatabaseSync: mod.DatabaseSync };
      return cachedSqliteModule;
    }
  } catch {
    // Node < 22.5 tidak memiliki node:sqlite bawaan
  }
  cachedSqliteModule = null;
  return null;
}

export function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function decodePayloadBuffer(raw: unknown): string {
  if (typeof raw === "string") {
    return raw;
  }
  if (raw instanceof Uint8Array || Buffer.isBuffer(raw)) {
    const buf = Buffer.from(raw);
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      return buf.subarray(2).toString("utf16le");
    }
    // Deteksi UTF-16LE tanpa BOM (banyak byte 0x00 selang-seling)
    let zeroCount = 0;
    const sampleLen = Math.min(buf.length, 64);
    for (let i = 1; i < sampleLen; i += 2) {
      if (buf[i] === 0) zeroCount++;
    }
    if (sampleLen >= 8 && zeroCount >= Math.floor(sampleLen / 4)) {
      return buf.toString("utf16le").replace(/\u0000/g, "");
    }
    return buf.toString("utf8").replace(/\u0000/g, "");
  }
  return "";
}

export interface ParsedToastPayload {
  sender: string;
  body: string;
  attribution: string;
}

export function parseToastXml(xml: string): ParsedToastPayload | null {
  if (!xml || !xml.trim()) return null;

  const textNodes: string[] = [];
  let attribution = "";

  const regex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xml)) !== null) {
    const attrs = (m[1] ?? "").toLowerCase();
    const decoded = decodeXmlEntities(m[2] ?? "");
    if (!decoded) continue;
    if (attrs.includes('placement="attribution"') || attrs.includes("placement='attribution'")) {
      attribution = decoded;
    } else {
      textNodes.push(decoded);
    }
  }

  // Fallback untuk payload non-standar atau raw JSON/plain toast
  if (textNodes.length === 0) {
    const plain = decodeXmlEntities(xml);
    if (!plain || plain.length < 2) return null;
    return {
      sender: "Notifikasi Sistem",
      body: plain.slice(0, 260),
      attribution,
    };
  }

  // Filter baris domain murni (seperti "web.whatsapp.com") dari body jika muncul sebagai node terpisah
  const domainNoiseRegex = /^(?:https?:\/\/)?(?:web\.whatsapp\.com|whatsapp\.com|web\.telegram\.org)$/i;
  const cleanNodes = textNodes.filter((n) => {
    if (domainNoiseRegex.test(n.trim())) {
      if (!attribution) attribution = n.trim();
      return false;
    }
    return true;
  });

  const finalNodes = cleanNodes.length > 0 ? cleanNodes : textNodes;
  const sender = finalNodes[0] ?? "Notifikasi";
  const body = finalNodes.slice(1).join(" — ") || sender;
  return { sender, body, attribution };
}

export function resolveFriendlyApp(
  appId: string,
  xmlHint = "",
  attribution = "",
  sender = ""
): {
  appName: string;
  isWhatsApp: boolean;
  category: "whatsapp" | "social" | "system";
} {
  const lower = `${appId} ${attribution}`.toLowerCase();
  const xmlLower = xmlHint.toLowerCase();

  // Deteksi menyeluruh WhatsApp Desktop (MSIX 5319275A.WhatsAppDesktop), WhatsApp Beta, Electron, & WhatsApp Web di Browser
  const isWaAppId =
    lower.includes("whatsapp") ||
    lower.includes("5319275a.") ||
    xmlLower.includes("web.whatsapp.com") ||
    xmlLower.includes("whatsapp://") ||
    attribution.toLowerCase().includes("whatsapp");

  if (isWaAppId) {
    const isWeb =
      !appId.toLowerCase().includes("whatsapp") &&
      !appId.toLowerCase().includes("5319275a.") &&
      (xmlLower.includes("web.whatsapp.com") || lower.includes("chrome") || lower.includes("edge") || lower.includes("firefox") || lower.includes("brave"));
    return {
      appName: isWeb ? "WhatsApp Web" : "WhatsApp",
      isWhatsApp: true,
      category: "whatsapp",
    };
  }

  if (lower.includes("telegram") || xmlLower.includes("web.telegram.org")) {
    return { appName: "Telegram", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("instagram") || xmlLower.includes("instagram.com")) {
    return { appName: "Instagram", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("discord") || xmlLower.includes("discord.com")) {
    return { appName: "Discord", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("teams")) {
    return { appName: "Microsoft Teams", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("slack") || xmlLower.includes("slack.com")) {
    return { appName: "Slack", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("line") && !lower.includes("commandline")) {
    return { appName: "LINE", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("signal")) {
    return { appName: "Signal", isWhatsApp: false, category: "social" };
  }
  if (lower.includes("outlook") || lower.includes("mail") || xmlLower.includes("mail.google.com")) {
    return {
      appName: xmlLower.includes("mail.google.com") ? "Gmail" : "Mail / Outlook",
      isWhatsApp: false,
      category: "social",
    };
  }
  if (lower.includes("chrome")) {
    return { appName: attribution || "Google Chrome", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("msedge") || lower.includes("edge")) {
    return { appName: attribution || "Microsoft Edge", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("brave")) {
    return { appName: attribution || "Brave", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("firefox")) {
    return { appName: attribution || "Firefox", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("spotify")) {
    return { appName: "Spotify", isWhatsApp: false, category: "system" };
  }

  // Ambil segmen nama aplikasi yang paling bersih dari AppUserModelId
  const cleaned = appId.split("!").pop() ?? appId;
  const parts = cleaned.split(".").filter(Boolean);
  const candidate = parts.find((p) => !/^(app|exe|microsoft|windows|com|org|net|desktop)$/i.test(p)) ?? parts[parts.length - 1] ?? cleaned;
  const fallbackName = candidate || sender || "Windows";

  return {
    appName: fallbackName.slice(0, 24) || "Windows",
    isWhatsApp: false,
    category: "system",
  };
}

function filetimeToUnixMs(rawTime: unknown): number {
  const num = typeof rawTime === "bigint" ? Number(rawTime) : Number(rawTime);
  if (!Number.isFinite(num) || num <= 0) {
    return Date.now();
  }
  // Jika sudah dalam milidetik Unix (mis. > tahun 2000 dan < tahun 2200)
  if (num > 946_684_800_000 && num < 7_258_118_400_000) {
    return Math.floor(num);
  }
  // Windows FILETIME (100-nanosecond intervals since 1601-01-01) -> Unix epoch ms
  const unixMs = Math.floor(num / 10_000 - 11_644_473_600_000);
  return unixMs > 946_684_800_000 ? unixMs : Date.now();
}

let cachedNotifSignature = "";
let cachedNotifLimit = 0;
let cachedNotifItems: WindowsNotificationItem[] = [];
let lastWinRtPollMs = 0;
let cachedWinRtItems: WindowsNotificationItem[] = [];

async function copyWpnSnapshot(wpnDir: string): Promise<string | null> {
  const snapDir = path.join(os.tmpdir(), "aiku-wpn-snap");
  const snapDb = path.join(snapDir, "wpndatabase.db");
  try {
    await fs.mkdir(snapDir, { recursive: true });
    await fs.copyFile(path.join(wpnDir, "wpndatabase.db"), snapDb);
    await fs
      .copyFile(path.join(wpnDir, "wpndatabase.db-wal"), `${snapDb}-wal`)
      .catch(() => fs.rm(`${snapDb}-wal`, { force: true }));
    await fs
      .copyFile(path.join(wpnDir, "wpndatabase.db-shm"), `${snapDb}-shm`)
      .catch(() => fs.rm(`${snapDb}-shm`, { force: true }));
    return snapDb;
  } catch {
    return null;
  }
}

async function pollWinRtLiveNotifications(limit: number): Promise<WindowsNotificationItem[]> {
  const now = Date.now();
  if (now - lastWinRtPollMs < 4500 && cachedWinRtItems.length > 0) {
    return cachedWinRtItems.slice(0, limit);
  }
  lastWinRtPollMs = now;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction SilentlyContinue
[Windows.UI.Notifications.Management.UserNotificationListener,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
[Windows.UI.Notifications.NotificationKinds,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*'
})[0]
$listener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
$accTask = $asTask.MakeGenericMethod([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus]).Invoke($null, @($listener.RequestAccessAsync()))
$accTask.Wait(1200) | Out-Null
if ($accTask.Result -ne [Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus]::Allowed) {
  Write-Output '[]'
  exit 0
}
$getTask = $asTask.MakeGenericMethod([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]).Invoke($null, @($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)))
$getTask.Wait(1500) | Out-Null
$list = $getTask.Result
$out = @()
if ($null -ne $list) {
  $start = [Math]::Max(0, $list.Count - ${Math.min(25, limit)})
  for ($i = $list.Count - 1; $i -ge $start; $i--) {
    $u = $list[$i]
    $appName = try { [string]$u.AppInfo.DisplayInfo.DisplayName } catch { '' }
    $appId = try { [string]$u.AppInfo.AppUserModelId } catch { '' }
    $binding = try { $u.Notification.Visual.GetBinding('ToastGeneric') } catch { $null }
    $texts = @()
    if ($null -ne $binding) {
      foreach ($t in $binding.GetTextElements()) {
        if ($null -ne $t.Text -and $t.Text.Trim().Length -gt 0) { $texts += [string]$t.Text.Trim() }
      }
    }
    if ($texts.Count -gt 0) {
      $ms = try { [int64]$u.CreationTime.ToUnixTimeMilliseconds() } catch { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
      $out += @{
        id = "winrt-$($u.Id)"
        appId = $appId
        appDisplay = $appName
        texts = $texts
        ms = $ms
      }
    }
  }
}
Write-Output ($out | ConvertTo-Json -Compress -Depth 4)
`;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", psScript],
      { timeout: 3200, windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    const trimmed = String(stdout || "").trim();
    if (!trimmed || trimmed === "null") return [];
    const rawParsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(rawParsed) ? rawParsed : [rawParsed];
    const mapped: WindowsNotificationItem[] = [];

    for (const entry of arr) {
      if (!entry || typeof entry !== "object") continue;
      const rec = entry as Record<string, unknown>;
      const texts = Array.isArray(rec.texts)
        ? rec.texts.map((t) => String(t ?? "").trim()).filter(Boolean)
        : [];
      if (texts.length === 0) continue;
      const appId = String(rec.appId ?? "");
      const appDisplay = String(rec.appDisplay ?? "");
      const joinedXmlHint = `${appDisplay} ${texts.join(" ")}`;
      const resolved = resolveFriendlyApp(`${appId} ${appDisplay}`, joinedXmlHint, "", texts[0] ?? "");
      const sender = texts[0] ?? (appDisplay || resolved.appName);
      const body = texts.slice(1).join(" — ") || sender;
      mapped.push({
        id: String(rec.id ?? `winrt-${appId}-${rec.ms ?? Date.now()}`),
        appId: appId || appDisplay,
        appName: resolved.isWhatsApp ? resolved.appName : appDisplay || resolved.appName,
        isWhatsApp: resolved.isWhatsApp,
        category: resolved.category,
        sender: sender.slice(0, 80),
        body: body.slice(0, 260),
        arrivalTimeMs: Number(rec.ms) || Date.now(),
      });
    }

    cachedWinRtItems = mapped;
    return mapped;
  } catch {
    return [];
  }
}

function deduplicateNotifications(items: WindowsNotificationItem[], limit: number): WindowsNotificationItem[] {
  const sorted = [...items].sort((a, b) => b.arrivalTimeMs - a.arrivalTimeMs);
  const result: WindowsNotificationItem[] = [];
  const seenSignatures = new Set<string>();

  for (const it of sorted) {
    // Dedup notifikasi yang sama dari jalur SQLite & WinRT (toleransi waktu 15 detik)
    const timeBucket = Math.floor(it.arrivalTimeMs / 15_000);
    const contentSig = `${it.isWhatsApp ? "wa" : it.appName.toLowerCase()}|${it.sender.toLowerCase()}|${it.body.toLowerCase()}|${timeBucket}`;
    if (seenSignatures.has(contentSig)) continue;
    seenSignatures.add(contentSig);
    result.push(it);
    if (result.length >= limit) break;
  }

  return result;
}

/**
 * Membaca daftar notifikasi terbaru (WhatsApp Desktop, WhatsApp Beta, WhatsApp Web,
 * Telegram, Discord, Email & seluruh aplikasi Windows 10/11) menggunakan kombinasi:
 * 1) Salinan snapshot aman (WAL-safe) dari wpndatabase.db milik Windows Notification Center
 * 2) Fallback/pelengkap live WinRT UserNotificationListener agar toast sementara tidak pernah terlewat!
 */
export async function pollWindowsNotifications(limit = 25): Promise<{
  supported: boolean;
  items: WindowsNotificationItem[];
}> {
  if (process.platform !== "win32") {
    return { supported: false, items: [] };
  }

  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const localAppData = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
  const wpnDir = path.join(localAppData, "Microsoft", "Windows", "Notifications");
  const dbPath = path.join(wpnDir, "wpndatabase.db");

  let sqliteItems: WindowsNotificationItem[] = [];
  let sqliteSupported = false;

  const sqlite = await loadNodeSqlite();
  const dbStat = await fs.stat(dbPath).catch(() => null);

  if (sqlite && dbStat) {
    const walStat = await fs.stat(`${dbPath}-wal`).catch(() => null);
    const shmStat = await fs.stat(`${dbPath}-shm`).catch(() => null);
    const sig = `${dbStat.mtimeMs}:${dbStat.size}:${walStat?.mtimeMs ?? 0}:${walStat?.size ?? 0}:${shmStat?.mtimeMs ?? 0}`;

    if (sig === cachedNotifSignature && safeLimit <= cachedNotifLimit && cachedNotifItems.length > 0) {
      sqliteSupported = true;
      sqliteItems = cachedNotifItems.slice(0, safeLimit);
    } else {
      let db: SqliteDatabase | null = null;
      try {
        // Salin db + wal + shm ke temp agar bebas SQLITE_BUSY & perubahan WAL terbaru langsung terbaca!
        const snapPath = await copyWpnSnapshot(wpnDir);
        db = snapPath
          ? new sqlite.DatabaseSync(snapPath)
          : new sqlite.DatabaseSync(dbPath, { readOnly: true });

        const stmt = db.prepare(`
          SELECT
            n.Id AS Id,
            n.ArrivalTime AS ArrivalTime,
            n.Type AS NotifType,
            COALESCE(h.PrimaryId, '') AS AppId,
            n.Payload AS PayloadRaw
          FROM Notification n
          LEFT JOIN NotificationHandler h ON n.HandlerId = h.RecordId
          WHERE n.Payload IS NOT NULL
            AND LOWER(COALESCE(n.Type, 'toast')) IN ('toast', 'actioncenter', 'raw')
          ORDER BY n.ArrivalTime DESC, n.Id DESC
          LIMIT ${Math.min(60, safeLimit * 2)}
        `);

        const rows = stmt.all();
        const parsedItems: WindowsNotificationItem[] = [];

        for (const row of rows) {
          const xml = decodePayloadBuffer(row.PayloadRaw);
          if (!xml) continue;
          const parsed = parseToastXml(xml);
          if (!parsed) continue;

          const appId = typeof row.AppId === "string" ? row.AppId : "";
          const { appName, isWhatsApp, category } = resolveFriendlyApp(
            appId,
            xml,
            parsed.attribution,
            parsed.sender
          );
          const id = `wpn-${String(row.Id ?? `${appId}-${row.ArrivalTime ?? Date.now()}`)}`;

          parsedItems.push({
            id,
            appId,
            appName,
            isWhatsApp,
            category,
            sender: parsed.sender.slice(0, 80),
            body: parsed.body.slice(0, 260),
            arrivalTimeMs: filetimeToUnixMs(row.ArrivalTime),
          });
        }

        cachedNotifSignature = sig;
        cachedNotifLimit = safeLimit;
        cachedNotifItems = parsedItems;
        sqliteItems = parsedItems;
        sqliteSupported = true;
      } catch {
        sqliteSupported = false;
      } finally {
        try {
          db?.close();
        } catch {
          // Abaikan error close
        }
      }
    }
  }

  // Jika SQLite kosong / terblokir atau untuk menangkap toast live WinRT yang belum di-flush ke disk
  let winRtItems: WindowsNotificationItem[] = [];
  if (!sqliteSupported || sqliteItems.length === 0) {
    winRtItems = await pollWinRtLiveNotifications(safeLimit);
  }

  const merged = deduplicateNotifications([...sqliteItems, ...winRtItems], safeLimit);
  return {
    supported: sqliteSupported || winRtItems.length > 0 || dbStat !== null,
    items: merged,
  };
}

const WhatsAppReplySchema = z
  .object({
    text: z.string().trim().min(1).max(1000),
    phone: z
      .string()
      .regex(/^\d{8,15}$/)
      .optional(),
  })
  .strict();

/**
 * Membuka WhatsApp Desktop dengan teks balasan siap kirim melalui protokol resmi whatsapp://
 * (tanpa cmd.exe -> zero shell injection, 100% aman dan resmi).
 */
export function openWhatsAppReply(input: { text: string; phone?: string }): {
  launched: boolean;
  message: string;
} {
  const parsed = WhatsAppReplySchema.parse(input);
  const query = parsed.phone
    ? `phone=${encodeURIComponent(parsed.phone)}&text=${encodeURIComponent(parsed.text)}`
    : `text=${encodeURIComponent(parsed.text)}`;
  const uri = `whatsapp://send?${query}`;

  if (process.platform === "win32") {
    const child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", uri], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  }

  return {
    launched: true,
    message: "WhatsApp Desktop dibuka dengan draf balasan siap kirim.",
  };
}
