import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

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
  DatabaseSync: new (
    location: string,
    options?: { readOnly?: boolean; readBigInts?: boolean }
  ) => SqliteDatabase;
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

/**
 * Membersihkan entitas XML, blok CDATA, tag sisipan, serta karakter kontrol arah Unicode tak terlihat
 * (seperti U+200E / U+200F yang sering disisipkan WhatsApp Desktop di sekitar teks/emoji).
 */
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
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function decodePayloadBuffer(raw: unknown): string {
  if (typeof raw === "string") {
    return raw;
  }
  if (raw instanceof Uint8Array || Buffer.isBuffer(raw)) {
    const buf = Buffer.from(raw);
    if (buf.length === 0) return "";
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      return buf.subarray(2).toString("utf16le");
    }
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

  if (textNodes.length === 0) {
    // Abaikan XML murni badge/kosong di sini (badge diproses oleh parseBadgeCount)
    if (/^\s*<badge\b/i.test(xml)) return null;
    const plain = decodeXmlEntities(xml);
    if (!plain || plain.length < 2) return null;
    return {
      sender: "Notifikasi Sistem",
      body: plain.slice(0, 260),
      attribution,
    };
  }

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
  const body = finalNodes.slice(1).join(" · ") || sender;
  return { sender, body, attribution };
}

export function parseBadgeCount(xml: string): number | null {
  if (!xml) return null;
  const m = /<badge\b[^>]*\bvalue=["'](\d+)["']/i.exec(xml);
  if (!m?.[1]) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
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

  const isWaAppId =
    lower.includes("whatsapp") ||
    lower.includes("5319275a.") ||
    xmlLower.includes("web.whatsapp.com") ||
    xmlLower.includes("static.whatsapp.net") ||
    xmlLower.includes("whatsapp_windows") ||
    xmlLower.includes("whatsapp://") ||
    attribution.toLowerCase().includes("whatsapp");

  if (isWaAppId) {
    const isWeb =
      !appId.toLowerCase().includes("whatsapp") &&
      !appId.toLowerCase().includes("5319275a.") &&
      (xmlLower.includes("web.whatsapp.com") ||
        lower.includes("chrome") ||
        lower.includes("edge") ||
        lower.includes("firefox") ||
        lower.includes("brave"));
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
  if (lower.includes("msteams") || lower.includes("teams")) {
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
  if (lower.includes("outlook") || lower.includes("windowslive.mail") || lower.includes("mail") || xmlLower.includes("mail.google.com")) {
    return {
      appName: xmlLower.includes("mail.google.com") ? "Gmail" : "Mail / Outlook",
      isWhatsApp: false,
      category: "social",
    };
  }
  if (lower.includes("screensketch") || lower.includes("snippingtool")) {
    return { appName: "Snipping Tool", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("defender") || lower.includes("securitycenter")) {
    return { appName: "Windows Security", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("powershell")) {
    return { appName: "PowerShell", isWhatsApp: false, category: "system" };
  }
  if (lower.includes("electron.app.")) {
    const name = appId.replace(/^.*electron\.app\./i, "").split(/[!._]/)[0] || "App";
    return { appName: name.slice(0, 24), isWhatsApp: false, category: "system" };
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

  const withoutPath = appId.split("\\").pop() ?? appId;
  const withoutExe = withoutPath.replace(/\.exe$/i, "");
  const cleaned = withoutExe.split("!").pop() ?? withoutExe;
  const parts = cleaned.split(".").filter(Boolean);
  const candidate =
    parts.find((p) => !/^(app|exe|microsoft|windows|com|org|net|desktop|client|stable)$/i.test(p)) ??
    parts[parts.length - 1] ??
    cleaned;
  const fallbackName = candidate || sender || "Windows";

  return {
    appName: fallbackName.slice(0, 24) || "Windows",
    isWhatsApp: false,
    category: "system",
  };
}

/**
 * Konversi 64-bit Windows FILETIME (100-ns sejak 1601-01-01, mis. "134406524061660571")
 * menggunakan BigInt murni agar bebas dari RangeError [ERR_OUT_OF_RANGE] pada node:sqlite!
 */
export function filetimeToUnixMs(rawTime: unknown): number {
  try {
    if (typeof rawTime === "bigint") {
      if (rawTime <= 0n) return Date.now();
      if (rawTime > 946_684_800_000n && rawTime < 7_258_118_400_000n) {
        return Number(rawTime);
      }
      const ms = Number(rawTime / 10_000n - 11_644_473_600_000n);
      return ms > 946_684_800_000 ? ms : Date.now();
    }
    const str = String(rawTime ?? "").trim();
    if (/^\d+$/.test(str)) {
      const bi = BigInt(str);
      if (bi > 946_684_800_000n && bi < 7_258_118_400_000n) {
        return Number(bi);
      }
      const ms = Number(bi / 10_000n - 11_644_473_600_000n);
      return ms > 946_684_800_000 ? ms : Date.now();
    }
  } catch {
    // Fallback ke Date.now()
  }
  return Date.now();
}

let cachedNotifSignature = "";
let cachedNotifLimit = 0;
let cachedNotifItems: WindowsNotificationItem[] = [];
const lastSeenBadgeByApp = new Map<string, number>();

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

export async function pollWindowsNotifications(limit = 30): Promise<{
  supported: boolean;
  items: WindowsNotificationItem[];
}> {
  if (process.platform !== "win32") {
    return { supported: false, items: [] };
  }

  const safeLimit = Math.max(1, Math.min(60, Math.floor(limit)));
  const localAppData = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
  const wpnDir = path.join(localAppData, "Microsoft", "Windows", "Notifications");
  const dbPath = path.join(wpnDir, "wpndatabase.db");

  const sqlite = await loadNodeSqlite();
  const dbStat = await fs.stat(dbPath).catch(() => null);
  if (!sqlite || !dbStat) {
    return { supported: false, items: [] };
  }

  const walStat = await fs.stat(`${dbPath}-wal`).catch(() => null);
  const shmStat = await fs.stat(`${dbPath}-shm`).catch(() => null);
  const sig = `${dbStat.mtimeMs}:${dbStat.size}:${walStat?.mtimeMs ?? 0}:${walStat?.size ?? 0}:${shmStat?.mtimeMs ?? 0}`;

  if (sig === cachedNotifSignature && safeLimit <= cachedNotifLimit && cachedNotifItems.length > 0) {
    return { supported: true, items: cachedNotifItems.slice(0, safeLimit) };
  }

  let db: SqliteDatabase | null = null;
  try {
    const snapPath = await copyWpnSnapshot(wpnDir);
    db = snapPath
      ? new sqlite.DatabaseSync(snapPath)
      : new sqlite.DatabaseSync(dbPath, { readOnly: true });

    // PENTING: CAST kolom 64-bit integer (Id, [Order], ArrivalTime, DataVersion) menjadi TEXT
    // agar node:sqlite TIDAK PERNAH melempar RangeError [ERR_OUT_OF_RANGE] pada Windows FILETIME!
    const stmt = db.prepare(`
      SELECT
        CAST(n.Id AS TEXT) AS IdStr,
        CAST(n.[Order] AS TEXT) AS OrdStr,
        CAST(n.ArrivalTime AS TEXT) AS ArrivalTimeStr,
        CAST(COALESCE(n.DataVersion, 0) AS TEXT) AS DataVerStr,
        LOWER(COALESCE(n.Type, 'toast')) AS NotifType,
        COALESCE(h.PrimaryId, '') AS AppId,
        n.Payload AS PayloadRaw
      FROM Notification n
      LEFT JOIN NotificationHandler h ON n.HandlerId = h.RecordId
      WHERE n.Payload IS NOT NULL
        AND LOWER(COALESCE(n.Type, 'toast')) IN ('toast', 'toastcondensed', 'actioncenter', 'raw', 'badge')
      ORDER BY n.[Order] DESC
      LIMIT 80
    `);

    const rows = stmt.all();
    const parsedItems: WindowsNotificationItem[] = [];
    let latestWaToastMs = 0;
    const badgeCandidates: Array<{
      id: string;
      appId: string;
      appName: string;
      isWhatsApp: boolean;
      category: "whatsapp" | "social" | "system";
      count: number;
      arrivalTimeMs: number;
    }> = [];

    for (const row of rows) {
      const xml = decodePayloadBuffer(row.PayloadRaw);
      if (!xml) continue;

      const notifType = String(row.NotifType ?? "toast");
      const appId = String(row.AppId ?? "");
      const arrivalTimeMs = filetimeToUnixMs(row.ArrivalTimeStr);
      const idStr = String(row.IdStr ?? "0");
      const ordStr = String(row.OrdStr ?? "0");
      const verStr = String(row.DataVerStr ?? "0");

      if (notifType === "badge") {
        const count = parseBadgeCount(xml);
        const appInfo = resolveFriendlyApp(appId, xml);
        if (count !== null && (appInfo.isWhatsApp || appInfo.category === "social")) {
          badgeCandidates.push({
            id: `wpn-badge-${appInfo.appName}-${count}-${ordStr}`,
            appId,
            appName: appInfo.appName,
            isWhatsApp: appInfo.isWhatsApp,
            category: appInfo.category,
            count,
            arrivalTimeMs,
          });
        }
        continue;
      }

      const parsed = parseToastXml(xml);
      if (!parsed) continue;

      const { appName, isWhatsApp, category } = resolveFriendlyApp(
        appId,
        xml,
        parsed.attribution,
        parsed.sender
      );
      if (isWhatsApp && arrivalTimeMs > latestWaToastMs) {
        latestWaToastMs = arrivalTimeMs;
      }

      // Sertakan OrdStr + ArrivalTimeStr + DataVerStr agar saat WhatsApp menimpa grup/chat yang sama
      // (mis. "30 unread messages" -> "31 unread messages"), ID-nya selalu baru & memunculkan pop-up!
      const uniqueId = `wpn-${idStr}-${ordStr}-${String(row.ArrivalTimeStr ?? "")}-${verStr}`;

      parsedItems.push({
        id: uniqueId,
        appId,
        appName,
        isWhatsApp,
        category,
        sender: parsed.sender.slice(0, 80),
        body: parsed.body.slice(0, 260),
        arrivalTimeMs,
      });
    }

    // Tangkap kenaikan badge pesan (mis. saat Windows Do Not Disturb / Focus Assist aktif atau chat di-mute)
    for (const b of badgeCandidates) {
      const prev = lastSeenBadgeByApp.get(b.appName);
      lastSeenBadgeByApp.set(b.appName, b.count);
      const noRecentWaToast = !b.isWhatsApp || b.arrivalTimeMs > latestWaToastMs + 3000;
      if (b.count > 0 && prev !== undefined && b.count > prev && noRecentWaToast) {
        parsedItems.push({
          id: b.id,
          appId: b.appId,
          appName: b.appName,
          isWhatsApp: b.isWhatsApp,
          category: b.category,
          sender: `${b.appName}`,
          body: `${b.count} pesan belum dibaca (+${b.count - prev} pesan baru)`,
          arrivalTimeMs: b.arrivalTimeMs,
        });
      }
    }

    parsedItems.sort((a, b) => b.arrivalTimeMs - a.arrivalTimeMs);
    const trimmed = parsedItems.slice(0, safeLimit);

    cachedNotifSignature = sig;
    cachedNotifLimit = safeLimit;
    cachedNotifItems = trimmed;

    return { supported: true, items: trimmed };
  } catch {
    return { supported: false, items: [] };
  } finally {
    try {
      db?.close();
    } catch {
      // Abaikan error close
    }
  }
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
