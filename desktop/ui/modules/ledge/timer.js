/* aiku Ledge — Circular Countdown Timer (ES Module) */
import { CIRCUMFERENCE, formatClockSec } from "./constants.js";

const SVG_TIMER_MINI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="12" height="12"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg>';

export function initLedgeTimer({ bridge, switchTab }) {
  // -------------------------------------------------------------------------
  // 4. PANE 2: CIRCULAR COUNTDOWN TIMER
  // -------------------------------------------------------------------------
  let timerTotalSec = 25 * 60;
  let timerRemSec = 25 * 60;
  let timerRunning = false;
  let timerInterval = null;
  
  function syncTimerUi() {
    const disp = document.getElementById("lt-time-display");
    const stateLbl = document.getElementById("lt-state-label");
    const subCap = document.getElementById("lt-sub-caption");
    const prog = document.getElementById("lt-ring-prog");
    const toggleIcon = document.getElementById("lt-toggle-icon");
    const idlePill = document.getElementById("idle-timer-pill");
  
    if (disp) disp.textContent = formatClockSec(timerRemSec);
    if (stateLbl) stateLbl.textContent = timerRunning ? "running" : timerRemSec < timerTotalSec ? "paused" : "ready";
    if (subCap) subCap.textContent = `Counting down from ${formatClockSec(timerTotalSec)}`;
    if (prog) {
      const ratio = timerTotalSec > 0 ? Math.max(0, Math.min(1, timerRemSec / timerTotalSec)) : 0;
      prog.style.strokeDashoffset = (CIRCUMFERENCE * (1 - ratio)).toFixed(2);
    }
    if (toggleIcon) {
      toggleIcon.innerHTML = timerRunning
        ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
        : '<path d="M8 5v14l11-7z"/>';
    }
    const showIdle = timerRunning || timerRemSec < timerTotalSec;
    if (idlePill && !idlePill.classList.contains("is-rec") && !idlePill.classList.contains("is-rec-paused")) {
      idlePill.classList.toggle("hidden", !showIdle);
      if (showIdle) idlePill.textContent = formatClockSec(timerRemSec);
    }
  
    if (showIdle) {
      window.aikuLiveControls?.upsert("ledge-timer", {
        priority: 84,
        variant: timerRunning ? "timer" : "paused",
        iconKey: timerRunning ? "lt-run" : "lt-pause",
        iconHtml: SVG_TIMER_MINI,
        title: timerRunning ? "Timer" : "Jeda",
        meta: formatClockSec(timerRemSec),
        tip: "Klik untuk membuka Timer & Fokus",
        onOpen: () => {
          bridge.setIslandState("palette");
          switchTab("timer");
        },
        actions: [
          {
            id: timerRunning ? "pause" : "resume",
            label: timerRunning ? "Jeda" : "Lanjut",
            tone: timerRunning ? "amber" : "ok",
            onClick: () => document.getElementById("lt-btn-toggle")?.click(),
          },
          {
            id: "plus1",
            label: "+1m",
            tone: "default",
            tip: "Tambah 1 menit",
            onClick: () => {
              timerRemSec = Math.min(180 * 60, timerRemSec + 60);
              if (timerRemSec > timerTotalSec) timerTotalSec = timerRemSec;
              syncTimerUi();
            },
          },
          {
            id: "done",
            label: "Selesai",
            tone: "danger",
            onClick: () => stopLedgeTimer(true),
          },
        ],
      });
    } else {
      window.aikuLiveControls?.remove("ledge-timer");
    }
  }
  
  function stopLedgeTimer(reset = false) {
    timerRunning = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (reset) timerRemSec = timerTotalSec;
    syncTimerUi();
  }
  
  document.getElementById("lt-btn-toggle")?.addEventListener("click", () => {
    if (timerRunning) {
      stopLedgeTimer(false);
      return;
    }
    if (timerRemSec <= 0) timerRemSec = timerTotalSec;
    timerRunning = true;
    syncTimerUi();
    timerInterval = setInterval(() => {
      timerRemSec = Math.max(0, timerRemSec - 1);
      syncTimerUi();
      if (timerRemSec <= 0) {
        stopLedgeTimer(true);
        bridge.showToast("Waktu Timer selesai!", "ok");
      }
    }, 1000);
  });
  
  document.getElementById("lt-btn-reset")?.addEventListener("click", () => {
    stopLedgeTimer(true);
  });
  
  document.querySelector(".lt-delta-pills")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".lt-delta-btn");
    if (!btn) return;
    const delta = Number(btn.dataset.delta) || 0;
    timerRemSec = Math.max(60, Math.min(180 * 60, timerRemSec + delta));
    if (!timerRunning || timerRemSec > timerTotalSec) {
      timerTotalSec = timerRemSec;
    }
    syncTimerUi();
  });
  syncTimerUi();
  
}
