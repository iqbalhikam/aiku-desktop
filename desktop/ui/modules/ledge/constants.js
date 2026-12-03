/* ============================================================================
   aiku Ledge — Shared Constants & Formatting Utilities (ES Module)
   ============================================================================ */

export const STORAGE_KEYS = {
  theme: "aiku_ledge_theme_v1",
  size: "aiku_ledge_size_v1",
  radius: "aiku_ledge_radius_v1",
  notchStyle: "aiku_notch_style_v1",
  glassEnabled: "aiku_glass_enabled_v1",
  glassTint: "aiku_glass_tint_v1",
  statSlots: "aiku_stat_slots_v1",
  statStyle: "aiku_stat_style_v1",
  motionPreset: "aiku_motion_preset_v1",
  animDur: "aiku_anim_dur_ms_v1",
  animDelay: "aiku_anim_delay_ms_v1",
  rubberStretch: "aiku_rubber_stretch_v1",
  hoverDock: "aiku_hover_dock_v1",
  mediaIdle: "aiku_media_idle_v1",
  waterReminder: "aiku_water_reminder_v1",
  openHover: "aiku_ledge_open_hover_v1",
  idleStats: "aiku_ledge_idle_stats_v1",
  notes: "aiku_ledge_scratchpad_v1",
  todos: "aiku_ledge_todos_v1",
  gcalUrl: "aiku_gcal_ics_url_v1",
  gcalCache: "aiku_gcal_events_cache_v1",
  localEvents: "aiku_cal_local_events_v1",
  clips: "aiku_ledge_clipboard_v1",
  tray: "aiku_ledge_tray_v1",
};

export const CIRCUMFERENCE = 2 * Math.PI * 54; // 339.292

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function formatBytesRate(bps) {
  const n = Number(bps) || 0;
  if (n < 1024) return `${Math.round(n)} B/s`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB/s`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function formatClockSec(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function getIsoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}
