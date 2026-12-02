import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";

export interface GoogleCalendarEvent {
  id: string;
  title: string;
  dateKey: string; // YYYY-MM-DD in local time
  startTime: string; // "HH:MM" or "Sepanjang hari"
  endTime: string;
  allDay: boolean;
  location: string;
  source: "google";
}

export interface GoogleCalendarSyncResult {
  calendarName: string;
  eventCount: number;
  syncedAt: string;
  events: GoogleCalendarEvent[];
}

export interface GoogleOAuthStoredAuth {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  email: string;
  calendarName: string;
  connectedAt: string;
}

export interface GoogleOAuthStatus {
  connected: boolean;
  hasCredentials: boolean;
  clientId: string;
  email: string;
  calendarName: string;
  connectedAt: string;
}

export interface CreateGoogleCalendarEventInput {
  title: string;
  dateKey: string; // YYYY-MM-DD
  startTime?: string | undefined; // optional "HH:MM"
  durationMinutes?: number | undefined;
  description?: string | undefined;
}

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
].join(" ");

function getAuthStorePath(cwd = process.cwd()): string {
  return path.resolve(cwd, "data", "google-calendar-auth.json");
}

function openExternalBrowser(url: string): void {
  if (process.platform === "win32") {
    // Gunakan rundll32 langsung via argv agar karakter '&' pada query URL OAuth TIDAK pernah terpotong oleh cmd.exe!
    const child = spawn("rundll32", ["url.dll,FileProtocolHandler", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
    return;
  }
  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawn(opener, [url], { detached: true, stdio: "ignore" });
  child.unref();
}

async function readDotEnvFile(cwd = process.cwd()): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const envPath = path.resolve(cwd, ".env");
  try {
    const raw = await fs.readFile(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith("\"") && val.endsWith("\"")) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key) result[key] = val;
    }
  } catch {
    // .env file optional if env vars are already set in process.env
  }
  return result;
}

export async function resolveGoogleOAuthEnvCredentials(cwd = process.cwd()): Promise<{
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}> {
  const fileEnv = await readDotEnvFile(cwd);
  const pick = (...keys: string[]): string => {
    for (const k of keys) {
      const fromProc = process.env[k]?.trim();
      if (fromProc) return fromProc;
      const fromFile = fileEnv[k]?.trim();
      if (fromFile) return fromFile;
    }
    return "";
  };

  return {
    clientId: pick("GOOGLE_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_ID", "AIKU_GOOGLE_CLIENT_ID"),
    clientSecret: pick("GOOGLE_CLIENT_SECRET", "GOOGLE_OAUTH_CLIENT_SECRET", "AIKU_GOOGLE_CLIENT_SECRET"),
    redirectUri: pick("GOOGLE_REDIRECT_URI", "GOOGLE_OAUTH_REDIRECT_URI"),
  };
}

export async function readGoogleOAuthStore(cwd = process.cwd()): Promise<GoogleOAuthStoredAuth | null> {
  const filePath = getAuthStorePath(cwd);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<GoogleOAuthStoredAuth>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      clientId: String(parsed.clientId ?? ""),
      clientSecret: String(parsed.clientSecret ?? ""),
      accessToken: String(parsed.accessToken ?? ""),
      refreshToken: String(parsed.refreshToken ?? ""),
      expiresAtMs: Number(parsed.expiresAtMs ?? 0),
      email: String(parsed.email ?? ""),
      calendarName: String(parsed.calendarName ?? "Google Calendar"),
      connectedAt: String(parsed.connectedAt ?? ""),
    };
  } catch {
    return null;
  }
}

export async function writeGoogleOAuthStore(
  data: GoogleOAuthStoredAuth,
  cwd = process.cwd()
): Promise<void> {
  const filePath = getAuthStorePath(cwd);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

export async function clearGoogleOAuthStore(cwd = process.cwd()): Promise<void> {
  const filePath = getAuthStorePath(cwd);
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore if already deleted
  }
}

export async function getGoogleOAuthStatus(cwd = process.cwd()): Promise<GoogleOAuthStatus> {
  const [store, envCreds] = await Promise.all([
    readGoogleOAuthStore(cwd),
    resolveGoogleOAuthEnvCredentials(cwd),
  ]);
  const hasEnv = Boolean(envCreds.clientId && envCreds.clientSecret);
  if (!store) {
    return {
      connected: false,
      hasCredentials: hasEnv,
      clientId: "",
      email: "",
      calendarName: "Google Calendar",
      connectedAt: "",
    };
  }
  return {
    connected: Boolean(store.refreshToken || (store.accessToken && store.expiresAtMs > Date.now())),
    hasCredentials: hasEnv || Boolean(store.clientId && store.clientSecret),
    clientId: "",
    email: store.email,
    calendarName: store.calendarName || "Google Calendar",
    connectedAt: store.connectedAt,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatLocalIsoWithOffset(d: Date): string {
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMin);
  const offH = pad2(Math.floor(absMin / 60));
  const offM = pad2(absMin % 60);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00${sign}${offH}:${offM}`;
}

export function buildGoogleCalendarEventPayload(
  input: CreateGoogleCalendarEventInput
): Record<string, unknown> {
  const title = input.title.trim();
  if (!title) {
    throw new Error("Judul acara/tugas tidak boleh kosong.");
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.dateKey.trim());
  if (!m) {
    throw new Error("Format tanggal harus YYYY-MM-DD.");
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);

  const timeMatch = input.startTime ? /^(\d{2}):(\d{2})$/.exec(input.startTime.trim()) : null;
  if (timeMatch) {
    const hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2]);
    const dur = Math.max(15, Math.min(480, input.durationMinutes ?? 60));
    const startDt = new Date(year, month - 1, day, hh, mm, 0);
    const endDt = new Date(startDt.getTime() + dur * 60 * 1000);
    return {
      summary: title,
      description: input.description ?? "Dibuat otomatis dari aiku Dynamic Island",
      start: { dateTime: formatLocalIsoWithOffset(startDt) },
      end: { dateTime: formatLocalIsoWithOffset(endDt) },
    };
  }

  // All-day event (Google Calendar API requires exclusive end.date = next day)
  const nextDay = new Date(year, month - 1, day + 1, 12, 0, 0);
  return {
    summary: title,
    description: input.description ?? "Dibuat otomatis dari aiku Dynamic Island",
    start: { date: input.dateKey.trim() },
    end: { date: toLocalDateKey(nextDay) },
  };
}

async function ensureValidAccessToken(cwd = process.cwd()): Promise<GoogleOAuthStoredAuth> {
  const store = await readGoogleOAuthStore(cwd);
  if (!store || (!store.accessToken && !store.refreshToken)) {
    throw new Error("Akun Google Calendar belum terhubung. Klik tombol GCal untuk login terlebih dahulu.");
  }

  // Still valid for at least 60 seconds
  if (store.accessToken && store.expiresAtMs > Date.now() + 60_000) {
    return store;
  }

  if (!store.refreshToken) {
    throw new Error("Sesi Google Calendar kedaluwarsa. Silakan hubungkan ulang akun Google.");
  }

  const envCreds = await resolveGoogleOAuthEnvCredentials(cwd);
  const effectiveClientId = envCreds.clientId || store.clientId;
  const effectiveClientSecret = envCreds.clientSecret || store.clientSecret;

  const body = new URLSearchParams({
    client_id: effectiveClientId,
    client_secret: effectiveClientSecret,
    refresh_token: store.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(
      `Gagal memperbarui token Google: ${json.error_description || json.error || `HTTP ${res.status}`}`
    );
  }

  const updated: GoogleOAuthStoredAuth = {
    ...store,
    accessToken: json.access_token,
    expiresAtMs: Date.now() + Math.max(300, Number(json.expires_in ?? 3500)) * 1000,
  };
  await writeGoogleOAuthStore(updated, cwd);
  return updated;
}

export async function connectGoogleCalendarOAuth(
  overrideClientId?: string,
  overrideClientSecret?: string,
  cwd = process.cwd()
): Promise<GoogleOAuthStatus> {
  const envCreds = await resolveGoogleOAuthEnvCredentials(cwd);
  const cleanId = (overrideClientId?.trim() || envCreds.clientId).trim();
  const cleanSecret = (overrideClientSecret?.trim() || envCreds.clientSecret).trim();
  if (!cleanId || !cleanSecret) {
    throw new Error(
      "Kredensial Google Calendar belum dikonfigurasi di file .env (GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET)."
    );
  }

  let preferredHost = "127.0.0.1";
  let preferredPort = 48271;
  let preferredPath = "/oauth2callback";
  if (envCreds.redirectUri) {
    try {
      const u = new URL(envCreds.redirectUri);
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
        preferredHost = u.hostname;
        preferredPort = u.port ? Number(u.port) : 48271;
        preferredPath = u.pathname || "/oauth2callback";
      }
    } catch {
      // Ignore malformed optional override
    }
  }

  const stateToken = crypto.randomBytes(16).toString("hex");

  const { code, redirectUri } = await new Promise<{ code: string; redirectUri: string }>(
    (resolve, reject) => {
      let settled = false;
      let activeRedirectUri = "";
      const finish = (fn: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        server.close();
        fn();
      };

      const server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url ?? "/", `http://${preferredHost}`);
        if (reqUrl.pathname !== preferredPath) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        const errParam = reqUrl.searchParams.get("error");
        const returnedState = reqUrl.searchParams.get("state");
        const authCode = reqUrl.searchParams.get("code");

        if (errParam) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            `<!doctype html><html><body style="background:#000;color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;border:1px solid #333;padding:24px 32px;border-radius:16px"><h2>Login Dibatalkan</h2><p style="color:#999">${errParam}</p></div></body></html>`
          );
          finish(() => reject(new Error(`OAuth dibatalkan oleh pengguna (${errParam}).`)));
          return;
        }

        if (!authCode || returnedState !== stateToken) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("Invalid OAuth state/code.");
          finish(() => reject(new Error("Kode OAuth atau state tidak valid.")));
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          `<!doctype html><html><body style="background:#000;color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;border:1px solid #222;padding:28px 36px;border-radius:18px"><div style="font-size:28px;color:#34d399;margin-bottom:8px">✓</div><h2 style="margin:0 0 6px">Google Calendar Terhubung!</h2><p style="color:#8e8e98;margin:0;font-size:14px">Kamu bisa menutup tab ini dan kembali ke aiku Dynamic Island.</p></div></body></html>`
        );
        finish(() => resolve({ code: authCode, redirectUri: activeRedirectUri }));
      });

      const timeout = setTimeout(() => {
        finish(() => reject(new Error("Waktu login Google habis (2 menit). Silakan coba lagi.")));
      }, 120_000);

      const startOAuthInBrowser = (): void => {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : preferredPort;
        activeRedirectUri = `http://${preferredHost}:${port}${preferredPath}`;
        const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
        authUrl.searchParams.set("client_id", cleanId);
        authUrl.searchParams.set("redirect_uri", activeRedirectUri);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", GOOGLE_SCOPES);
        authUrl.searchParams.set("access_type", "offline");
        authUrl.searchParams.set("prompt", "consent");
        authUrl.searchParams.set("state", stateToken);
        openExternalBrowser(authUrl.toString());
      };

      server.on("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE" && preferredPort !== 0) {
          preferredPort = 0;
          server.listen(0, "127.0.0.1", startOAuthInBrowser);
        } else {
          finish(() => reject(err));
        }
      });

      server.listen(preferredPort, "127.0.0.1", startOAuthInBrowser);
    }
  );

  // Exchange code for access_token + refresh_token
  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cleanId,
      client_secret: cleanSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      `Gagal menukar kode OAuth Google: ${tokenJson.error_description || tokenJson.error || `HTTP ${tokenRes.status}`}`
    );
  }

  // Fetch primary calendar metadata (email/summary)
  let email = "";
  let calendarName = "Google Calendar";
  try {
    const metaRes = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary`, {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (metaRes.ok) {
      const meta = (await metaRes.json()) as { id?: string; summary?: string };
      if (meta.id) email = meta.id;
      if (meta.summary) calendarName = meta.summary;
    }
  } catch {
    // Non-fatal
  }

  const prev = await readGoogleOAuthStore(cwd);
  const stored: GoogleOAuthStoredAuth = {
    clientId: cleanId,
    clientSecret: cleanSecret,
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token || prev?.refreshToken || "",
    expiresAtMs: Date.now() + Math.max(300, Number(tokenJson.expires_in ?? 3500)) * 1000,
    email,
    calendarName,
    connectedAt: new Date().toISOString(),
  };
  await writeGoogleOAuthStore(stored, cwd);
  return getGoogleOAuthStatus(cwd);
}

function normalizeGoogleApiEvent(item: Record<string, unknown>): GoogleCalendarEvent | null {
  const id = String(item.id ?? "");
  const title = String(item.summary ?? "(Tanpa Judul)").trim() || "(Tanpa Judul)";
  const location = String(item.location ?? "").trim();
  const start = item.start as { date?: string; dateTime?: string } | undefined;
  const end = item.end as { date?: string; dateTime?: string } | undefined;
  if (!start) return null;

  if (start.date) {
    return {
      id,
      title,
      dateKey: start.date,
      startTime: "Sepanjang hari",
      endTime: "",
      allDay: true,
      location,
      source: "google",
    };
  }
  if (start.dateTime) {
    const startDt = new Date(start.dateTime);
    const endDt = end?.dateTime ? new Date(end.dateTime) : null;
    if (Number.isNaN(startDt.getTime())) return null;
    return {
      id,
      title,
      dateKey: toLocalDateKey(startDt),
      startTime: `${pad2(startDt.getHours())}:${pad2(startDt.getMinutes())}`,
      endTime: endDt && !Number.isNaN(endDt.getTime()) ? `${pad2(endDt.getHours())}:${pad2(endDt.getMinutes())}` : "",
      allDay: false,
      location,
      source: "google",
    };
  }
  return null;
}

export async function listGoogleCalendarApiEvents(cwd = process.cwd()): Promise<GoogleCalendarSyncResult> {
  const auth = await ensureValidAccessToken(cwd);
  const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const timeMax = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();

  const url = new URL(`${GOOGLE_CALENDAR_API}/calendars/primary/events`);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("maxResults", "250");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });
  const json = (await res.json().catch(() => ({}))) as {
    summary?: string;
    items?: Array<Record<string, unknown>>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `Gagal memuat acara Google Calendar (HTTP ${res.status}).`);
  }

  const events: GoogleCalendarEvent[] = [];
  for (const raw of json.items ?? []) {
    const normalized = normalizeGoogleApiEvent(raw);
    if (normalized) events.push(normalized);
  }

  return {
    calendarName: json.summary || auth.calendarName || "Google Calendar",
    eventCount: events.length,
    syncedAt: new Date().toISOString(),
    events,
  };
}

export async function createGoogleCalendarApiEvent(
  input: CreateGoogleCalendarEventInput,
  cwd = process.cwd()
): Promise<GoogleCalendarEvent> {
  const auth = await ensureValidAccessToken(cwd);
  const payload = buildGoogleCalendarEventPayload(input);

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `Gagal menyimpan ke Google Calendar (HTTP ${res.status}).`);
  }

  const normalized = normalizeGoogleApiEvent(json);
  if (!normalized) {
    return {
      id: String(json.id ?? `gcal_${Date.now()}`),
      title: input.title.trim(),
      dateKey: input.dateKey,
      startTime: input.startTime || "Sepanjang hari",
      endTime: "",
      allDay: !input.startTime,
      location: "",
      source: "google",
    };
  }
  return normalized;
}

export async function deleteGoogleCalendarApiEvent(
  eventId: string,
  cwd = process.cwd()
): Promise<{ deleted: boolean; eventId: string }> {
  const cleanId = eventId.trim();
  if (!cleanId) throw new Error("ID acara Google Calendar kosong.");
  const auth = await ensureValidAccessToken(cwd);

  const res = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/primary/events/${encodeURIComponent(cleanId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${auth.accessToken}` },
    }
  );
  // 204 No Content or 410 Gone (already deleted) are both fine
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(json.error?.message || `Gagal menghapus acara di Google Calendar (HTTP ${res.status}).`);
  }
  return { deleted: true, eventId: cleanId };
}

/* ============================================================================
   READ-ONLY iCAL (.ics) FALLBACK SUPPORT
   ============================================================================ */

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(lower);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function validateGoogleCalendarIcsUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("URL iCal Google Calendar tidak boleh kosong.");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Format URL iCal tidak valid. Pastikan diawali https://");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("URL iCal harus menggunakan protokol HTTPS.");
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error("Host lokal/privat tidak diizinkan untuk sinkronisasi kalender.");
  }
  return parsed;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDateValue(rawVal: string): { dateKey: string; time: string; allDay: boolean; sortMs: number } | null {
  const clean = rawVal.trim();
  const allDayMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (allDayMatch) {
    const y = Number(allDayMatch[1]);
    const m = Number(allDayMatch[2]);
    const d = Number(allDayMatch[3]);
    const dt = new Date(y, m - 1, d, 0, 0, 0);
    return {
      dateKey: `${allDayMatch[1]}-${allDayMatch[2]}-${allDayMatch[3]}`,
      time: "Sepanjang hari",
      allDay: true,
      sortMs: dt.getTime(),
    };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(clean);
  if (!dtMatch) return null;

  const y = Number(dtMatch[1]);
  const m = Number(dtMatch[2]);
  const d = Number(dtMatch[3]);
  const hh = Number(dtMatch[4]);
  const mm = Number(dtMatch[5]);
  const ss = Number(dtMatch[6]);
  const isUtc = Boolean(dtMatch[7]);

  const dt = isUtc
    ? new Date(Date.UTC(y, m - 1, d, hh, mm, ss))
    : new Date(y, m - 1, d, hh, mm, ss);

  return {
    dateKey: toLocalDateKey(dt),
    time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`,
    allDay: false,
    sortMs: dt.getTime(),
  };
}

export function parseIcsCalendarText(icsText: string): {
  calendarName: string;
  events: GoogleCalendarEvent[];
} {
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  let calendarName = "Google Calendar";
  let inEvent = false;
  let cur: Record<string, string> = {};
  const parsed: Array<GoogleCalendarEvent & { _sortMs: number }> = [];

  for (const line of lines) {
    if (!inEvent && line.startsWith("X-WR-CALNAME:")) {
      const name = unescapeIcsText(line.slice("X-WR-CALNAME:".length));
      if (name) calendarName = name;
      continue;
    }
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      cur = {};
      continue;
    }
    if (line === "END:VEVENT") {
      inEvent = false;
      const startInfo = cur.DTSTART ? parseIcsDateValue(cur.DTSTART) : null;
      if (startInfo) {
        const endInfo = cur.DTEND ? parseIcsDateValue(cur.DTEND) : null;
        const title = cur.SUMMARY ? unescapeIcsText(cur.SUMMARY) : "(Tanpa Judul)";
        const location = cur.LOCATION ? unescapeIcsText(cur.LOCATION) : "";
        const id = cur.UID ? cur.UID.trim() : `${startInfo.dateKey}-${title}-${parsed.length}`;
        parsed.push({
          id,
          title,
          dateKey: startInfo.dateKey,
          startTime: startInfo.time,
          endTime: endInfo && !endInfo.allDay ? endInfo.time : "",
          allDay: startInfo.allDay,
          location,
          source: "google",
          _sortMs: startInfo.sortMs,
        });
      }
      cur = {};
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const rawKey = line.slice(0, colonIdx);
    const keyName = rawKey.split(";")[0]?.toUpperCase() ?? "";
    const val = line.slice(colonIdx + 1);
    if (
      keyName === "UID" ||
      keyName === "SUMMARY" ||
      keyName === "DTSTART" ||
      keyName === "DTEND" ||
      keyName === "LOCATION"
    ) {
      cur[keyName] = val;
    }
  }

  const nowMs = Date.now();
  const minMs = nowMs - 45 * 24 * 60 * 60 * 1000;
  const maxMs = nowMs + 365 * 24 * 60 * 60 * 1000;

  const filtered = parsed
    .filter((ev) => ev._sortMs >= minMs && ev._sortMs <= maxMs)
    .sort((a, b) => a._sortMs - b._sortMs)
    .slice(0, 300)
    .map(({ _sortMs: _unused, ...rest }) => rest);

  return { calendarName, events: filtered };
}

export async function fetchAndParseGoogleCalendarIcs(rawUrl: string): Promise<GoogleCalendarSyncResult> {
  const url = validateGoogleCalendarIcsUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Accept: "text/calendar, text/plain;q=0.9, */*;q=0.8",
        "User-Agent": "aiKu-Desktop-Calendar/1.0",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Gagal mengambil kalender (HTTP ${res.status}). Pastikan URL iCal benar.`);
    }
    const text = await res.text();
    if (text.length > 3 * 1024 * 1024) {
      throw new Error("File iCal terlalu besar (> 3 MB).");
    }
    if (!text.includes("BEGIN:VCALENDAR")) {
      throw new Error("Respons bukan format iCalendar (.ics) yang valid.");
    }
    const { calendarName, events } = parseIcsCalendarText(text);
    return {
      calendarName,
      eventCount: events.length,
      syncedAt: new Date().toISOString(),
      events,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Sinkronisasi Google Calendar timeout (10 detik).");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
