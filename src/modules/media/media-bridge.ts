import { z } from "zod";
import { sendWinBridgeCommand } from "../ledge-system/win-telemetry.js";

export const MediaControlActionSchema = z.enum(["get", "toggle", "next", "prev", "play_pause"]);
export type MediaControlAction = z.infer<typeof MediaControlActionSchema>;

export const MediaSessionStatusSchema = z.object({
  active: z.boolean(),
  title: z.string().optional(),
  artist: z.string().optional(),
  status: z.string().optional(),
});

export type MediaSessionStatus = z.infer<typeof MediaSessionStatusSchema>;

let cachedMediaStatus: MediaSessionStatus = { active: false };
let lastMediaRefreshMs = 0;
let mediaRefreshInFlight = false;
const MEDIA_CACHE_TTL_MS = 10_000;

async function runBridgeMediaAction(safeAction: MediaControlAction): Promise<MediaSessionStatus> {
  if (process.platform !== "win32") {
    return { active: false };
  }
  const normalized = safeAction === "play_pause" ? "toggle" : safeAction;
  try {
    const line = await sendWinBridgeCommand(`MEDIA:${normalized}`, 3000);
    if (!line || !line.startsWith("{")) {
      return { active: false };
    }
    const parsed: unknown = JSON.parse(line);
    return MediaSessionStatusSchema.parse(parsed);
  } catch {
    return { active: false };
  }
}

/**
 * Deteksi & kontrol Music Player Windows 11 (Spotify, YouTube Music, Chrome, Edge, VLC).
 * Menggunakan daemon persisten (~2ms, ZERO spawn proses PowerShell baru!) dan mode "get" non-blocking.
 */
export async function queryWindowsMedia(
  action: MediaControlAction = "get"
): Promise<MediaSessionStatus> {
  const safeAction = MediaControlActionSchema.parse(action);
  if (process.platform !== "win32") {
    return { active: false };
  }

  if (safeAction === "get") {
    const now = Date.now();
    if (!mediaRefreshInFlight && now - lastMediaRefreshMs >= MEDIA_CACHE_TTL_MS) {
      mediaRefreshInFlight = true;
      lastMediaRefreshMs = now;
      void runBridgeMediaAction("get")
        .then((fresh) => {
          cachedMediaStatus = fresh;
        })
        .finally(() => {
          mediaRefreshInFlight = false;
        });
    }
    return cachedMediaStatus;
  }

  const updated = await runBridgeMediaAction(safeAction);
  cachedMediaStatus = updated;
  lastMediaRefreshMs = Date.now();
  return updated;
}
