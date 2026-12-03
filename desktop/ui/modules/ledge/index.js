/* ============================================================================
   aiku Ledge — Modular ES Entrypoint
   Orchestrates Appearance, Navigation, Home/Media, Timer, Clipboard, File Tray,
   Notes/To-Do, Calendar, System Monitor, and Live Activity Controls.
   ============================================================================ */

import "./live-controls.js";
import { initLedgeCore } from "./hub-core.js";
import { initLedgeTimer } from "./timer.js";
import { initClipboardAndTray } from "./clipboard-tray.js";
import { initNotesAndCalendar } from "./notes-calendar.js";
import { initSmartClipboardPipeline } from "./smart-clipboard-pill.js";
import { initIndexedSearchUi } from "../search/indexed-search-ui.js";
import { initUpdaterUi } from "../updater/updater-ui.js";

export function initAikuLedgeHub(bridge) {
  const core = initLedgeCore(bridge);
  initLedgeTimer({ bridge, switchTab: core.switchTab });
  const clipTray = initClipboardAndTray({
    bridge,
    switchTab: core.switchTab,
    getActiveTab: core.getActiveTab,
  });
  const notesCal = initNotesAndCalendar({
    bridge,
    island: core.island,
    getActiveTab: core.getActiveTab,
    syncIdleStatsPill: core.syncIdleStatsPill,
    getLiveStatsWhenIdle: core.getLiveStatsWhenIdle,
    getStatSlots: core.getStatSlots,
  });

  const smartClipboard = initSmartClipboardPipeline({
    bridge,
    switchTab: core.switchTab,
    recordClip: clipTray.recordClip,
    appendNote: notesCal.appendNote,
    addTodoItems: notesCal.addTodoItems,
  });

  const indexedSearch = initIndexedSearchUi({ bridge });
  const updater = initUpdaterUi({ bridge });

  const api = {
    switchTab: core.switchTab,
    recordClip: clipTray.recordClip,
    updateMediaView: core.updateMediaView,
    addFilesToTray: clipTray.addFilesToTray,
    appendNote: notesCal.appendNote,
    addTodoItems: notesCal.addTodoItems,
    smartClipboard,
    indexedSearch,
    updater,
    shouldOpenFullOnHover: core.shouldOpenFullOnHover,
    shouldShowMediaInIdle: core.shouldShowMediaInIdle,
    refreshTelemetry: core.pollTelemetry,
  };

  window.aikuLedgeHub = api;
  return api;
}

window.initAikuLedgeHub = initAikuLedgeHub;
