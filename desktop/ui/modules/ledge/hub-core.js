/* aiku Ledge — Core Hub (Appearance, Nav, Home/Media, System Monitor) (ES Module) */
import { STORAGE_KEYS, escapeHtml, formatBytesRate } from "./constants.js";

export function initLedgeCore(bridge) {
  const island = document.getElementById("island");
  window.aikuLiveControls?.setHitBoxNotifier((ms) => bridge.trackHitBox(ms));
  let activeTab = "ai";

  // -------------------------------------------------------------------------
  // 1. MULTI-THEME, NOTCH STYLE, GLASS, MOTION DELAY & 3-SLOT STATUS PREFS
  // -------------------------------------------------------------------------
  const VALID_THEMES = ["mono", "ledge", "ice", "rose", "emerald"];
  let currentTheme = localStorage.getItem(STORAGE_KEYS.theme) || "mono";
  let currentSize = localStorage.getItem(STORAGE_KEYS.size) || "M";
  const savedRadiusRaw = Number(localStorage.getItem(STORAGE_KEYS.radius));
  let currentRadius = Number.isFinite(savedRadiusRaw) && localStorage.getItem(STORAGE_KEYS.radius) !== null
    ? Math.max(0, Math.min(36, Math.round(savedRadiusRaw)))
    : 26;
  let currentNotchStyle = localStorage.getItem(STORAGE_KEYS.notchStyle) === "floating" ? "floating" : "classic";
  let glassEnabled = localStorage.getItem(STORAGE_KEYS.glassEnabled) === "1";
  const savedTintRaw = Number(localStorage.getItem(STORAGE_KEYS.glassTint));
  let glassTint = Number.isFinite(savedTintRaw) && localStorage.getItem(STORAGE_KEYS.glassTint) !== null
    ? Math.max(0, Math.min(80, Math.round(savedTintRaw / 5) * 5))
    : 20;
  
  let openOnHover = localStorage.getItem(STORAGE_KEYS.openHover) === "1";
  let liveStatsWhenIdle = localStorage.getItem(STORAGE_KEYS.idleStats) !== "0";
  let hoverDockVisible = localStorage.getItem(STORAGE_KEYS.hoverDock) !== "0";
  let showMediaInIdle = localStorage.getItem(STORAGE_KEYS.mediaIdle) !== "0";
  let waterReminderEnabled = localStorage.getItem(STORAGE_KEYS.waterReminder) === "1";
  let waterReminderTimer = null;
  
  // Motion & Custom Transition Delay (Default: "smooth" -> 560ms morph + 260ms gentle delay)
  const MOTION_PRESET_MAP = {
    fast: { dur: 240, delay: 40 },
    normal: { dur: 380, delay: 120 },
    smooth: { dur: 560, delay: 260 },
    cinematic: { dur: 840, delay: 420 },
  };
  let motionPreset = localStorage.getItem(STORAGE_KEYS.motionPreset) || "smooth";
  const savedDurRaw = Number(localStorage.getItem(STORAGE_KEYS.animDur));
  let animDurMs = Number.isFinite(savedDurRaw) && savedDurRaw >= 180
    ? Math.max(200, Math.min(1100, Math.round(savedDurRaw)))
    : (MOTION_PRESET_MAP[motionPreset]?.dur ?? 560);
  const savedDelayRaw = Number(localStorage.getItem(STORAGE_KEYS.animDelay));
  let animDelayMs = Number.isFinite(savedDelayRaw) && localStorage.getItem(STORAGE_KEYS.animDelay) !== null
    ? Math.max(0, Math.min(800, Math.round(savedDelayRaw)))
    : (MOTION_PRESET_MAP[motionPreset]?.delay ?? 260);
  let rubberStretchEnabled = localStorage.getItem(STORAGE_KEYS.rubberStretch) !== "0";
  
  // Custom 3-Slot Status Bar Metrics (Default: Baterai · Jam · CPU -> 3 sekaligus!)
  const STAT_METRICS_CATALOG = [
    {
      id: "battery",
      label: "Baterai",
      short: "BAT",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1.5" y="4.5" width="11" height="7" rx="1.6"/><path d="M14 6.5v3" stroke-linecap="round"/></svg>',
      svgCharging: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 1.8L4.2 8.5h3.8L7 14.2l4.8-6.7H8L9 1.8z" stroke-linejoin="round"/></svg>',
    },
    {
      id: "clock",
      label: "Jam Live",
      short: "JAM",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.4l2.2 1.4" stroke-linecap="round"/></svg>',
    },
    {
      id: "cpu",
      label: "CPU",
      short: "CPU",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="9" height="9" rx="1.6"/><rect x="6.2" y="6.2" width="3.6" height="3.6" rx="0.6"/></svg>',
    },
    {
      id: "ram",
      label: "Memori %",
      short: "RAM",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="5" width="12" height="6" rx="1.4"/><path d="M5 5v6M8 5v6M11 5v6"/></svg>',
    },
    {
      id: "ram_gb",
      label: "RAM (GB)",
      short: "MEM",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="4.5" width="12" height="7" rx="1.5"/><circle cx="5.5" cy="8" r="1" fill="currentColor"/></svg>',
    },
    {
      id: "net_down",
      label: "Internet ↓",
      short: "NET",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v9.5M4.5 9L8 12.5 11.5 9"/></svg>',
    },
    {
      id: "net_up",
      label: "Upload ↑",
      short: "UP",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3.5M4.5 7L8 3.5 11.5 7"/></svg>',
    },
    {
      id: "disk",
      label: "Disk SSD",
      short: "SSD",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><ellipse cx="8" cy="4.5" rx="5.5" ry="2.2"/><path d="M2.5 4.5v7c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2v-7"/></svg>',
    },
    {
      id: "date",
      label: "Tanggal",
      short: "TGL",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="3" width="12" height="11" rx="1.8"/><path d="M5 1.8v2.4M11 1.8v2.4M2 6.5h12" stroke-linecap="round"/></svg>',
    },
    {
      id: "volume",
      label: "Volume",
      short: "VOL",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.2h2.5L9 3.5v9l-3.5-2.7H3z"/><path d="M11.5 5.8a3.2 3.2 0 0 1 0 4.4"/></svg>',
    },
    {
      id: "notif",
      label: "Notifikasi",
      short: "NTF",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 5.5a4 4 0 0 0-8 0c0 4.2-1.8 5.5-1.8 5.5h11.6S12 9.7 12 5.5"/><path d="M9.2 13.2a1.4 1.4 0 0 1-2.4 0"/></svg>',
    },
    {
      id: "uptime",
      label: "Uptime PC",
      short: "ON",
      svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2.2v4.2"/><path d="M4.3 4.3a5.5 5.5 0 1 0 7.4 0"/></svg>',
    },
  ];
  const VALID_STAT_IDS = new Set(STAT_METRICS_CATALOG.map((m) => m.id));
  
  function loadStatSlots() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.statSlots);
      if (!raw) return ["battery", "clock", "cpu"];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter((id, idx) => typeof id === "string" && VALID_STAT_IDS.has(id) && parsed.indexOf(id) === idx).slice(0, 3);
        if (clean.length > 0) return clean;
      }
    } catch {}
    return ["battery", "clock", "cpu"];
  }
  
  let statSlots = loadStatSlots();
  let statStyle = ["minimal", "icon", "ring", "label"].includes(localStorage.getItem(STORAGE_KEYS.statStyle) || "")
    ? localStorage.getItem(STORAGE_KEYS.statStyle)
    : "icon";
  
  function applyTheme(theme) {
    currentTheme = VALID_THEMES.includes(theme) ? theme : "mono";
    document.body.dataset.aikuTheme = currentTheme;
    localStorage.setItem(STORAGE_KEYS.theme, currentTheme);
    document.querySelectorAll("#ls-theme-pills .ls-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.theme === currentTheme);
    });
  }
  
  function applyNotchStyle(style) {
    currentNotchStyle = style === "floating" ? "floating" : "classic";
    document.body.dataset.notchStyle = currentNotchStyle;
    localStorage.setItem(STORAGE_KEYS.notchStyle, currentNotchStyle);
    document.querySelectorAll("#sw-notch-style-cards .sw-notch-card").forEach((card) => {
      card.classList.toggle("active", card.dataset.notchStyle === currentNotchStyle);
    });
    bridge.trackHitBox(animDurMs + 220);
  }
  
  function applyGlass(enabled, tintVal) {
    glassEnabled = Boolean(enabled);
    const parsedTint = Number(tintVal);
    if (Number.isFinite(parsedTint)) {
      glassTint = Math.max(0, Math.min(80, Math.round(parsedTint / 5) * 5));
    }
    document.body.classList.toggle("aiku-glass-on", glassEnabled);
    const bgAlpha = Math.max(0.46, 0.9 - (glassTint / 100) * 0.42);
    const tintAlpha = Math.min(0.32, (glassTint / 100) * 0.34);
    document.documentElement.style.setProperty("--glass-bg-alpha", bgAlpha.toFixed(3));
    document.documentElement.style.setProperty("--glass-tint-alpha", tintAlpha.toFixed(3));
    localStorage.setItem(STORAGE_KEYS.glassEnabled, glassEnabled ? "1" : "0");
    localStorage.setItem(STORAGE_KEYS.glassTint, String(glassTint));
    const chk = document.getElementById("sw-glass-toggle");
    const valEl = document.getElementById("sw-glass-val");
    if (chk) chk.checked = glassEnabled;
    if (valEl) valEl.textContent = `${glassTint}%`;
  }
  
  function applySize(size) {
    currentSize = ["S", "M", "L", "XL"].includes(size) ? size : "M";
    if (island) island.dataset.ledgeSize = currentSize;
    localStorage.setItem(STORAGE_KEYS.size, currentSize);
    document.querySelectorAll("#ls-size-pills .ls-size-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.size === currentSize);
    });
    bridge.trackHitBox(animDurMs + 200);
  }
  
  function applyRadius(radiusVal) {
    const parsed = Number(radiusVal);
    currentRadius = Number.isFinite(parsed) ? Math.max(0, Math.min(36, Math.round(parsed))) : 26;
    const idleRadius = Math.min(currentRadius, 24);
    document.documentElement.style.setProperty("--island-radius", `${currentRadius}px`);
    document.documentElement.style.setProperty("--island-idle-radius", `${idleRadius}px`);
    if (island) {
      island.style.setProperty("--island-radius", `${currentRadius}px`);
      island.style.setProperty("--island-idle-radius", `${idleRadius}px`);
    }
    localStorage.setItem(STORAGE_KEYS.radius, String(currentRadius));
    const slider = document.getElementById("ls-radius-slider");
    const valEl = document.getElementById("ls-radius-val");
    if (slider && Number(slider.value) !== currentRadius) slider.value = String(currentRadius);
    if (valEl) valEl.textContent = `${currentRadius}px`;
    document.querySelectorAll("#ls-radius-presets .ls-radius-chip").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.radius) === currentRadius);
    });
  }
  
  function applyMotion({ preset, dur, delay, rubber } = {}) {
    if (preset && MOTION_PRESET_MAP[preset]) {
      motionPreset = preset;
      animDurMs = MOTION_PRESET_MAP[preset].dur;
      animDelayMs = MOTION_PRESET_MAP[preset].delay;
    } else {
      if (dur !== undefined && Number.isFinite(Number(dur))) {
        animDurMs = Math.max(200, Math.min(1100, Math.round(Number(dur))));
      }
      if (delay !== undefined && Number.isFinite(Number(delay))) {
        animDelayMs = Math.max(0, Math.min(800, Math.round(Number(delay))));
      }
      const matchedEntry = Object.entries(MOTION_PRESET_MAP).find(
        ([, v]) => Math.abs(v.dur - animDurMs) <= 20 && Math.abs(v.delay - animDelayMs) <= 20
      );
      motionPreset = matchedEntry ? matchedEntry[0] : "custom";
    }
    if (rubber !== undefined) {
      rubberStretchEnabled = Boolean(rubber);
    }
  
    document.documentElement.style.setProperty("--island-anim-dur", `${animDurMs}ms`);
    document.documentElement.style.setProperty("--island-view-dur", `${Math.round(animDurMs * 0.86)}ms`);
    document.documentElement.style.setProperty("--island-enter-delay", `${Math.round(animDelayMs * 0.18)}ms`);
  
    localStorage.setItem(STORAGE_KEYS.motionPreset, motionPreset);
    localStorage.setItem(STORAGE_KEYS.animDur, String(animDurMs));
    localStorage.setItem(STORAGE_KEYS.animDelay, String(animDelayMs));
    localStorage.setItem(STORAGE_KEYS.rubberStretch, rubberStretchEnabled ? "1" : "0");
  
    document.querySelectorAll("#sw-motion-presets .sw-seg-opt").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.motion === motionPreset);
    });
    const durSlider = document.getElementById("sw-anim-dur-slider");
    const durVal = document.getElementById("sw-anim-dur-val");
    const delSlider = document.getElementById("sw-anim-delay-slider");
    const delVal = document.getElementById("sw-anim-delay-val");
    const rubChk = document.getElementById("sw-rubber-toggle");
    if (durSlider && Number(durSlider.value) !== animDurMs) durSlider.value = String(animDurMs);
    if (durVal) durVal.textContent = `${animDurMs}ms`;
    if (delSlider && Number(delSlider.value) !== animDelayMs) delSlider.value = String(animDelayMs);
    if (delVal) delVal.textContent = `${animDelayMs}ms`;
    if (rubChk) rubChk.checked = rubberStretchEnabled;
  }
  
  function syncOpenNotchSeg() {
    document.querySelectorAll("#sw-open-notch-seg .sw-seg-opt").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.openMode === (openOnHover ? "hover" : "click"));
    });
    const chk = document.getElementById("ls-open-hover");
    if (chk) chk.checked = openOnHover;
  }
  
  function applyHoverDock(visible) {
    hoverDockVisible = Boolean(visible);
    document.body.classList.toggle("hide-hover-dock", !hoverDockVisible);
    localStorage.setItem(STORAGE_KEYS.hoverDock, hoverDockVisible ? "1" : "0");
    const chk = document.getElementById("sw-hover-dock-toggle");
    if (chk) chk.checked = hoverDockVisible;
  }
  
  function applyWaterReminder(enabled) {
    waterReminderEnabled = Boolean(enabled);
    localStorage.setItem(STORAGE_KEYS.waterReminder, waterReminderEnabled ? "1" : "0");
    const chk = document.getElementById("sw-water-toggle");
    if (chk) chk.checked = waterReminderEnabled;
    if (waterReminderTimer) {
      clearInterval(waterReminderTimer);
      waterReminderTimer = null;
    }
    if (waterReminderEnabled) {
      waterReminderTimer = setInterval(() => {
        bridge.showToast(
          "Waktunya Minum Air & Istirahat Mata",
          "info",
          "Sudah 45 menit fokus — regangkan bahu sejenak",
          true
        );
      }, 45 * 60 * 1000);
    }
  }
  
  function renderStatMetricsGrid() {
    const grid = document.getElementById("sw-stat-metrics-grid");
    if (!grid) return;
    grid.innerHTML = "";
    STAT_METRICS_CATALOG.forEach((m, i) => {
      const slotIdx = statSlots.indexOf(m.id);
      const isSelected = slotIdx !== -1;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sw-metric-chip${isSelected ? " active" : ""}`;
      btn.style.setProperty("--stagger-i", String(i));
      btn.dataset.metricId = m.id;
      btn.innerHTML = `
        <span class="sw-mc-ico">${m.svg}</span>
        <span class="sw-mc-name">${m.label}</span>
        ${isSelected ? `<span class="sw-mc-badge mono">${slotIdx + 1}</span>` : ""}
      `;
      btn.addEventListener("click", () => {
        const idx = statSlots.indexOf(m.id);
        if (idx !== -1) {
          if (statSlots.length === 1) {
            bridge.showToast("Minimal 1 indikator aktif (matikan saklar di atas jika ingin menyembunyikan).", "info");
            return;
          }
          statSlots.splice(idx, 1);
        } else {
          if (statSlots.length >= 3) {
            // Geser slot terakhir atau beri tahu user
            bridge.showToast("Maksimal 3 indikator sekaligus. Lepas 1 indikator terlebih dahulu.", "warn");
            return;
          }
          statSlots.push(m.id);
        }
        localStorage.setItem(STORAGE_KEYS.statSlots, JSON.stringify(statSlots));
        if (island) island.dataset.statCount = String(statSlots.length);
        renderStatMetricsGrid();
        syncIdleStatsPill();
        bridge.trackHitBox(320);
      });
      grid.appendChild(btn);
    });
  }
  
  function applyStatStyle(style) {
    statStyle = ["minimal", "icon", "ring", "label"].includes(style) ? style : "icon";
    localStorage.setItem(STORAGE_KEYS.statStyle, statStyle);
    document.querySelectorAll("#sw-stat-style-pills .sw-seg-opt").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.statStyle === statStyle);
    });
    syncIdleStatsPill();
    bridge.trackHitBox(300);
  }
  
  window.aikuMotionPrefs = {
    getDurMs: () => animDurMs,
    getDelayMs: () => animDelayMs,
    isRubberEnabled: () => rubberStretchEnabled,
  };
  
  applyTheme(currentTheme);
  applyNotchStyle(currentNotchStyle);
  applyGlass(glassEnabled, glassTint);
  applySize(currentSize);
  applyRadius(currentRadius);
  applyMotion({ dur: animDurMs, delay: animDelayMs, rubber: rubberStretchEnabled });
  syncOpenNotchSeg();
  applyHoverDock(hoverDockVisible);
  applyWaterReminder(waterReminderEnabled);
  if (island) island.dataset.statCount = String(statSlots.length);
  
  const chkIdleStats = document.getElementById("ls-idle-stats");
  const chkMediaIdle = document.getElementById("sw-media-idle-toggle");
  if (chkIdleStats) chkIdleStats.checked = liveStatsWhenIdle;
  if (chkMediaIdle) chkMediaIdle.checked = showMediaInIdle;
  document.querySelectorAll("#sw-stat-style-pills .sw-seg-opt").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.statStyle === statStyle);
  });
  renderStatMetricsGrid();
  
  document.getElementById("ls-theme-pills")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".ls-pill");
    if (btn?.dataset.theme) applyTheme(btn.dataset.theme);
  });
  document.getElementById("sw-notch-style-cards")?.addEventListener("click", (e) => {
    const card = e.target?.closest?.(".sw-notch-card");
    if (card?.dataset.notchStyle) applyNotchStyle(card.dataset.notchStyle);
  });
  document.getElementById("sw-glass-toggle")?.addEventListener("change", (e) => {
    applyGlass(e.target.checked, glassTint);
  });
  document.getElementById("sw-glass-minus")?.addEventListener("click", () => {
    applyGlass(glassEnabled, glassTint - 5);
  });
  document.getElementById("sw-glass-plus")?.addEventListener("click", () => {
    applyGlass(glassEnabled, glassTint + 5);
  });
  document.getElementById("ls-size-pills")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".ls-size-btn");
    if (btn?.dataset.size) applySize(btn.dataset.size);
  });
  document.getElementById("ls-radius-presets")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".ls-radius-chip");
    if (btn?.dataset.radius !== undefined) applyRadius(btn.dataset.radius);
  });
  document.getElementById("ls-radius-slider")?.addEventListener("input", (e) => {
    applyRadius(e.target.value);
  });
  document.getElementById("sw-stat-style-pills")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".sw-seg-opt");
    if (btn?.dataset.statStyle) applyStatStyle(btn.dataset.statStyle);
  });
  document.getElementById("sw-motion-presets")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".sw-seg-opt");
    if (btn?.dataset.motion) applyMotion({ preset: btn.dataset.motion });
  });
  document.getElementById("sw-anim-dur-slider")?.addEventListener("input", (e) => {
    applyMotion({ dur: Number(e.target.value) });
  });
  document.getElementById("sw-anim-delay-slider")?.addEventListener("input", (e) => {
    applyMotion({ delay: Number(e.target.value) });
  });
  document.getElementById("sw-rubber-toggle")?.addEventListener("change", (e) => {
    applyMotion({ rubber: e.target.checked });
  });
  document.getElementById("sw-open-notch-seg")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".sw-seg-opt");
    if (!btn?.dataset.openMode) return;
    openOnHover = btn.dataset.openMode === "hover";
    localStorage.setItem(STORAGE_KEYS.openHover, openOnHover ? "1" : "0");
    syncOpenNotchSeg();
  });
  document.getElementById("sw-hover-dock-toggle")?.addEventListener("change", (e) => {
    applyHoverDock(e.target.checked);
  });
  chkIdleStats?.addEventListener("change", () => {
    liveStatsWhenIdle = Boolean(chkIdleStats.checked);
    localStorage.setItem(STORAGE_KEYS.idleStats, liveStatsWhenIdle ? "1" : "0");
    syncIdleStatsPill();
    if (liveStatsWhenIdle) void pollTelemetry();
  });
  chkMediaIdle?.addEventListener("change", () => {
    showMediaInIdle = Boolean(chkMediaIdle.checked);
    localStorage.setItem(STORAGE_KEYS.mediaIdle, showMediaInIdle ? "1" : "0");
  });
  document.getElementById("sw-water-toggle")?.addEventListener("change", (e) => {
    applyWaterReminder(e.target.checked);
  });
  document.getElementById("sw-btn-reset-appearance")?.addEventListener("click", () => {
    statSlots = ["battery", "clock", "cpu"];
    localStorage.setItem(STORAGE_KEYS.statSlots, JSON.stringify(statSlots));
    if (island) island.dataset.statCount = "3";
    applyTheme("mono");
    applyNotchStyle("classic");
    applyGlass(false, 20);
    applySize("M");
    applyRadius(26);
    applyStatStyle("icon");
    applyMotion({ preset: "smooth", rubber: true });
    openOnHover = false;
    localStorage.setItem(STORAGE_KEYS.openHover, "0");
    syncOpenNotchSeg();
    applyHoverDock(true);
    renderStatMetricsGrid();
    syncIdleStatsPill();
    bridge.showToast("Tampilan & animasi dikembalikan ke default.", "ok");
  });
  

  // -------------------------------------------------------------------------
  // 2. TOP ICON NAVIGATION BAR (Dynamic Customizable Pins: Default 5, Max 8)
  // -------------------------------------------------------------------------
  const SUBTOOL_TITLES = {
    home: "Home",
    timer: "Timer & Fokus",
    clipboard: "Clipboard Manager",
    "screen-rec": "Screen Recorder Pro",
    ocr: "OCR Offline",
    "img-conv": "Gambar & Tray",
    "pdf-tools": "DocForge PDF",
    translate: "Translate",
    converter: "Smart Converter",
    ports: "Dev Port Manager",
    "net-diag": "Dev Toolkit",
    diff: "Dev Toolkit",
    tray: "Gambar & Tray",
    notes: "Catatan & Waktu",
    monitor: "Sistem & Monitor",
    calendar: "Catatan & Waktu",
    "ledge-settings": "Pengaturan Tampilan",
  };
  
  function normalizeCombinedTab(tabId) {
    if (tabId === "tray") return "img-conv";
    if (tabId === "calendar") return "notes";
    if (tabId === "diff") return "net-diag";
    return tabId;
  }
  
  function isTabInTopNav(tabId) {
    return Boolean(document.querySelector(`#ledge-nav .ledge-nav-btn[data-ledge-tab="${tabId}"]`));
  }
  
  function switchTab(rawTabId) {
    const tabId = normalizeCombinedTab(rawTabId);
    activeTab = tabId;
  
    const applySwitchDom = () => {
      document.getElementById("engine-quick-popover")?.classList.add("hidden");
      const isTop = isTabInTopNav(tabId) || isTabInTopNav(rawTabId);
      const navTarget = isTabInTopNav(tabId)
        ? tabId
        : isTabInTopNav(rawTabId)
          ? rawTabId
          : "all-features";
  
      document.querySelectorAll("#ledge-nav .ledge-nav-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.ledgeTab === navTarget);
      });
      document.querySelectorAll("#view-palette .ledge-pane").forEach((pane) => {
        const isMatch = pane.id === `ledge-pane-${tabId}`;
        pane.classList.toggle("active", isMatch);
        if (isMatch) {
          pane.classList.remove("pane-bloom");
          void pane.offsetWidth;
          pane.classList.add("pane-bloom");
        }
      });
  
      const backBar = document.getElementById("subtool-back-bar");
      const titleEl = document.getElementById("subtool-active-title");
      if (backBar) {
        backBar.classList.toggle("hidden", isTop);
        if (!isTop && titleEl) {
          titleEl.textContent = SUBTOOL_TITLES[rawTabId] || SUBTOOL_TITLES[tabId] || "Modul";
        }
      }
  
      if (tabId === "clipboard") {
        void tryGrabSystemClipboardSilent();
        renderClipboardList();
      } else if (tabId === "monitor" || tabId === "home" || tabId === "all-features") {
        void pollTelemetry();
      } else if (tabId === "notes") {
        renderCalendar();
      }
    };
  
    if (typeof window.aikuMorphIslandHeight === "function") {
      window.aikuMorphIslandHeight(applySwitchDom);
    } else {
      applySwitchDom();
    }
  
    if (tabId === "ai") {
      setTimeout(() => document.getElementById("palette-input")?.focus(), 75);
    }
  
    if (typeof window.aikuOnSubtoolOpened === "function") {
      window.aikuOnSubtoolOpened(tabId);
    }
  
    bridge.trackHitBox((window.aikuMotionPrefs?.getDurMs?.() ?? 560) + 200);
  }
  
  document.getElementById("btn-brand-home")?.addEventListener("click", () => {
    switchTab("ai");
  });
  
  document.getElementById("btn-back-all-features")?.addEventListener("click", () => {
    switchTab("all-features");
  });
  
  document.getElementById("ledge-nav")?.addEventListener("click", (e) => {
    const btn = e.target?.closest?.(".ledge-nav-btn");
    if (!btn?.dataset.ledgeTab) return;
    if (btn.dataset.ledgeTab === "action:graph-widget") {
      document.getElementById("btn-palette-graph")?.click();
      return;
    }
    switchTab(btn.dataset.ledgeTab);
  });
  

  // -------------------------------------------------------------------------
  // 3. PANE 1: HOME (MEDIA + QUICK CONTROLS + VOLUME)
  // -------------------------------------------------------------------------
  let keepAwakeOn = false;
  let volDebounce = null;
  let currentMediaRef = null;
  
  const SVG_PREV_MINI = '<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>';
  const SVG_NEXT_MINI = '<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>';
  const SVG_PLAY_MINI = '<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11"><path d="M8 5v14l11-7z"/></svg>';
  const SVG_PAUSE_MINI = '<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const SVG_NOTE_MINI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="12" height="12"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const SVG_TIMER_MINI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="12" height="12"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg>';
  const SVG_AWAKE_MINI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="12" height="12"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  
  function syncMediaLiveControl(media) {
    currentMediaRef = media;
    if (!media || !media.active || !media.title) {
      window.aikuLiveControls?.remove("media");
      return;
    }
    const playing = media.status === "Playing";
    window.aikuLiveControls?.upsert("media", {
      priority: playing ? 72 : 52,
      variant: "media",
      iconKey: playing ? "media-play" : "media-pause",
      iconHtml: SVG_NOTE_MINI,
      title: media.title,
      meta: "",
      tip: `${media.title}${media.artist ? ` — ${media.artist}` : ""} (Klik untuk buka pemutar)`,
      onOpen: () => {
        bridge.setIslandState("palette");
        switchTab("home");
      },
      actions: [
        {
          id: "prev",
          iconOnly: true,
          iconHtml: SVG_PREV_MINI,
          tip: "Lagu sebelumnya",
          onClick: () => {
            void bridge.rpc("mediaControl", { action: "prev" }).then((m) => updateMediaView(m)).catch(() => {});
          },
        },
        {
          id: playing ? "pause" : "play",
          iconOnly: true,
          tone: playing ? "default" : "ok",
          iconHtml: playing ? SVG_PAUSE_MINI : SVG_PLAY_MINI,
          tip: playing ? "Jeda lagu" : "Putar lagu",
          onClick: () => {
            if (currentMediaRef) {
              syncMediaLiveControl({
                ...currentMediaRef,
                status: playing ? "Paused" : "Playing",
              });
            }
            void bridge
              .rpc("mediaControl", { action: "play_pause" })
              .then((m) => updateMediaView(m))
              .catch(() => {});
          },
        },
        {
          id: "next",
          iconOnly: true,
          iconHtml: SVG_NEXT_MINI,
          tip: "Lagu berikutnya",
          onClick: () => {
            void bridge.rpc("mediaControl", { action: "next" }).then((m) => updateMediaView(m)).catch(() => {});
          },
        },
      ],
    });
  }
  
  function updateMediaView(media) {
    const titleEl = document.getElementById("lh-title");
    const artistEl = document.getElementById("lh-artist");
    const eqEl = document.getElementById("lh-eq");
    const playIcon = document.getElementById("lh-play-icon");
    syncMediaLiveControl(media);
    if (!titleEl || !artistEl) return;
  
    if (media && media.active && media.title) {
      titleEl.textContent = media.title;
      artistEl.textContent = media.artist || "Sedang diputar";
      const playing = media.status === "Playing";
      eqEl?.classList.toggle("paused", !playing);
      if (playIcon) {
        playIcon.innerHTML = playing
          ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
          : '<path d="M8 5v14l11-7z"/>';
      }
    } else {
      titleEl.textContent = "Tidak ada media diputar";
      artistEl.textContent = "Putar lagu di Spotify / YouTube / Browser";
      eqEl?.classList.add("paused");
      if (playIcon) playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
    }
  }
  
  document.getElementById("lh-prev")?.addEventListener("click", () => {
    void bridge.rpc("mediaControl", { action: "prev" }).then((m) => updateMediaView(m)).catch(() => {});
  });
  document.getElementById("lh-play")?.addEventListener("click", () => {
    void bridge.rpc("mediaControl", { action: "play_pause" }).then((m) => updateMediaView(m)).catch(() => {});
  });
  document.getElementById("lh-next")?.addEventListener("click", () => {
    void bridge.rpc("mediaControl", { action: "next" }).then((m) => updateMediaView(m)).catch(() => {});
  });
  
  async function applyKeepAwakeState(nextEnabled) {
    keepAwakeOn = Boolean(nextEnabled);
    document.getElementById("qc-awake")?.classList.toggle("active", keepAwakeOn);
    if (keepAwakeOn) {
      window.aikuLiveControls?.upsert("keep-awake", {
        priority: 62,
        variant: "accent",
        iconKey: "awake-on",
        iconHtml: SVG_AWAKE_MINI,
        title: "Keep Awake",
        meta: "ON",
        tip: "Layar dicegah tidur otomatis • Klik untuk membuka Home",
        onOpen: () => {
          bridge.setIslandState("palette");
          switchTab("home");
        },
        actions: [
          {
            id: "off",
            label: "Matikan",
            tone: "danger",
            tip: "Matikan mode Keep Awake",
            onClick: () => void applyKeepAwakeState(false),
          },
        ],
      });
    } else {
      window.aikuLiveControls?.remove("keep-awake");
    }
  
    try {
      const res = await bridge.rpc("ledgeControl", { action: "TOGGLE_KEEP_AWAKE", enabled: keepAwakeOn });
      bridge.showToast(res.message, "ok");
    } catch (err) {
      bridge.showToast(`Gagal mengatur Keep Awake: ${err}`, "err");
    }
  }
  
  document.getElementById("qc-awake")?.addEventListener("click", () => {
    void applyKeepAwakeState(!keepAwakeOn);
  });
  document.getElementById("qc-shot")?.addEventListener("click", async () => {
    bridge.setIslandState("idle");
    setTimeout(() => {
      void bridge.rpc("ledgeControl", { action: "TAKE_SCREENSHOT" }).catch(() => {});
    }, 180);
  });
  document.getElementById("qc-dark")?.addEventListener("click", async () => {
    try {
      const res = await bridge.rpc("ledgeControl", { action: "TOGGLE_DARK_MODE" });
      bridge.showToast(res.message, "ok");
    } catch (err) {
      bridge.showToast(`Gagal ubah tema Windows: ${err}`, "err");
    }
  });
  document.getElementById("qc-bright")?.addEventListener("click", async () => {
    try {
      const res = await bridge.rpc("ledgeControl", { action: "CYCLE_BRIGHTNESS" });
      bridge.showToast(res.message, "ok");
    } catch (err) {
      bridge.showToast(`Gagal ubah kecerahan: ${err}`, "err");
    }
  });
  document.getElementById("qc-lock")?.addEventListener("click", () => {
    void bridge.rpc("ledgeControl", { action: "LOCK_SCREEN" }).catch(() => {});
  });
  
  const volSlider = document.getElementById("lh-vol-slider");
  const volVal = document.getElementById("lh-vol-val");
  volSlider?.addEventListener("input", () => {
    const v = Number(volSlider.value) || 0;
    if (volVal) volVal.textContent = String(v);
    if (volDebounce) clearTimeout(volDebounce);
    volDebounce = setTimeout(() => {
      void bridge.rpc("ledgeControl", { action: "SET_VOLUME", value: v }).catch(() => {});
    }, 150);
  });
  

  // -------------------------------------------------------------------------
  // 8. PANE 6: SYSTEM MONITOR (LIVE SPARKLINES)
  // -------------------------------------------------------------------------
  const cpuHist = Array(22).fill(8);
  const memHist = Array(22).fill(45);
  const netHist = Array(22).fill(0);
  let latestTelemetry = null;
  
  function drawSparkline(svgId, values, maxScale) {
    const svg = document.getElementById(svgId);
    if (!svg || values.length < 2) return;
    const w = 120;
    const h = 28;
    const hi = Math.max(maxScale, ...values, 1);
    const pts = values.map((v, idx) => {
      const x = (idx / (values.length - 1)) * w;
      const y = h - 2 - (Math.min(hi, Math.max(0, v)) / hi) * (h - 5);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const polyPoints = pts.join(" ");
    const areaPoints = `0,${h} ${polyPoints} ${w},${h}`;
    svg.innerHTML = `
      <polygon points="${areaPoints}" fill="currentColor" fill-opacity="0.12"></polygon>
      <polyline points="${polyPoints}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></polyline>
    `;
  }
  
  function formatShortRate(bytesPerSec) {
    const b = Number(bytesPerSec) || 0;
    if (b < 1024) return "0K";
    if (b < 1024 * 1024) return `${Math.round(b / 1024)}K`;
    return `${(b / (1024 * 1024)).toFixed(1)}M`;
  }
  
  function formatShortUptime(totalSec) {
    const s = Math.max(0, Number(totalSec) || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (hrs > 0) return `${hrs}j${mins > 0 ? ` ${mins}m` : ""}`;
    return `${mins}m`;
  }
  
  function makeMiniRingSvg(pct) {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = 4.5;
    const circ = 2 * Math.PI * r;
    const dash = (clamped / 100) * circ;
    return `<svg class="stat-mini-ring" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><circle cx="6" cy="6" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.8"/><circle cx="6" cy="6" r="${r}" fill="none" stroke="var(--accent-primary)" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 6 6)"/></svg>`;
  }
  
  function evaluateMetricSlot(metricId, snap) {
    const cat = STAT_METRICS_CATALOG.find((m) => m.id === metricId);
    if (!cat) return null;
    const now = new Date();
    const dayShort = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][now.getDay()];
    const monShort = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][now.getMonth()];
  
    let valText = "—";
    let pct = null;
    let customIcon = cat.svg;
  
    switch (metricId) {
      case "battery": {
        const bp = snap ? snap.batteryPercent : 100;
        pct = bp;
        valText = `${bp}%`;
        if (snap?.powerStatus === "AC") customIcon = cat.svgCharging || cat.svg;
        break;
      }
      case "clock": {
        valText = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        break;
      }
      case "cpu": {
        const cp = snap ? snap.cpuPercent : 10;
        pct = cp;
        valText = `${cp}%`;
        break;
      }
      case "ram": {
        const mp = snap ? snap.memoryPercent : 55;
        pct = mp;
        valText = `${mp}%`;
        break;
      }
      case "ram_gb": {
        valText = snap ? `${snap.memoryUsedGb}G` : "—";
        pct = snap ? snap.memoryPercent : null;
        break;
      }
      case "net_down": {
        valText = `${formatShortRate(snap?.netRxBytesPerSec)}/s`;
        break;
      }
      case "net_up": {
        valText = `${formatShortRate(snap?.netTxBytesPerSec)}/s`;
        break;
      }
      case "disk": {
        const dp = snap ? snap.diskUsedPercent : 50;
        pct = dp;
        valText = `${dp}%`;
        break;
      }
      case "date": {
        valText = `${dayShort} ${now.getDate()} ${monShort}`;
        break;
      }
      case "volume": {
        const vp = snap ? snap.volumePercent : 60;
        pct = vp;
        valText = snap?.volumeMuted ? "Mute" : `${vp}%`;
        break;
      }
      case "notif": {
        const cnt = typeof window.aikuGetUnreadNotifCount === "function" ? window.aikuGetUnreadNotifCount() : 0;
        valText = String(cnt);
        break;
      }
      case "uptime": {
        valText = formatShortUptime(snap?.uptimeSeconds ?? 3600);
        break;
      }
    }
  
    if (statStyle === "minimal") {
      return `<span class="stat-slot-item">${escapeHtml(valText)}</span>`;
    }
    if (statStyle === "label") {
      return `<span class="stat-slot-item"><span class="stat-slot-lbl">${escapeHtml(cat.short)}</span><span>${escapeHtml(valText)}</span></span>`;
    }
    if (statStyle === "ring") {
      const ringOrIco = pct !== null ? makeMiniRingSvg(pct) : `<span class="stat-slot-ico">${customIcon}</span>`;
      return `<span class="stat-slot-item">${ringOrIco}<span>${escapeHtml(valText)}</span></span>`;
    }
    // Default: "icon"
    return `<span class="stat-slot-item"><span class="stat-slot-ico">${customIcon}</span><span>${escapeHtml(valText)}</span></span>`;
  }
  
  function buildStatusPillHtml() {
    const rendered = statSlots
      .slice(0, 3)
      .map((id) => evaluateMetricSlot(id, latestTelemetry))
      .filter(Boolean);
    return rendered.join('<span class="stat-sep">·</span>');
  }
  
  function syncIdleStatsPill() {
    const el = document.getElementById("idle-live-stats");
    const headerStats = document.getElementById("header-live-stats");
    const previewEl = document.getElementById("sw-status-live-preview");
    const html = buildStatusPillHtml();
  
    if (previewEl) {
      previewEl.innerHTML = html;
    }
    if (headerStats) {
      headerStats.innerHTML = html;
    }
    if (!el) return;
    if (!liveStatsWhenIdle) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    el.innerHTML = html;
  }
  
  window.aikuRefreshStatusPill = syncIdleStatsPill;
  syncIdleStatsPill();
  
  async function pollTelemetry() {
    try {
      const snap = await bridge.rpc("getSystemTelemetry");
      if (!snap) return;
      latestTelemetry = snap;
  
      cpuHist.push(snap.cpuPercent);
      if (cpuHist.length > 22) cpuHist.shift();
      memHist.push(snap.memoryPercent);
      if (memHist.length > 22) memHist.shift();
      netHist.push((snap.netRxBytesPerSec || 0) / 1024);
      if (netHist.length > 22) netHist.shift();
  
      const cpuEl = document.getElementById("lm-cpu-val");
      const memEl = document.getElementById("lm-mem-val");
      const netEl = document.getElementById("lm-net-val");
      const netUpEl = document.getElementById("lm-net-up");
      const pwrEl = document.getElementById("lm-power-val");
      const pwrFill = document.getElementById("lm-power-fill");
      const dskEl = document.getElementById("lm-disk-val");
      const dskFill = document.getElementById("lm-disk-fill");
  
      if (cpuEl) cpuEl.textContent = `${snap.cpuPercent}%`;
      if (memEl) memEl.textContent = `${snap.memoryPercent}%`;
      if (netEl) netEl.textContent = formatBytesRate(snap.netRxBytesPerSec);
      if (netUpEl) netUpEl.textContent = `↑ ${formatBytesRate(snap.netTxBytesPerSec)}`;
      if (pwrEl) pwrEl.textContent = `${snap.powerStatus} · ${snap.batteryPercent}%`;
      if (pwrFill) pwrFill.style.width = `${snap.batteryPercent}%`;
      if (dskEl) dskEl.textContent = `${snap.diskUsedPercent}%`;
      if (dskFill) dskFill.style.width = `${snap.diskUsedPercent}%`;
  
      // Sync Drawer Live System Card (Sheet 01 - 05)
      const afCpu = document.getElementById("af-sys-cpu");
      const afMem = document.getElementById("af-sys-mem");
      const afNet = document.getElementById("af-sys-net");
      const afPwr = document.getElementById("af-sys-pwr");
      const afPwrBar = document.getElementById("af-pwr-bar");
      if (afCpu) afCpu.textContent = `${snap.cpuPercent}%`;
      if (afMem) afMem.textContent = `${snap.memoryPercent}%`;
      if (afNet) afNet.textContent = formatBytesRate(snap.netRxBytesPerSec);
      if (afPwr) afPwr.textContent = `${snap.powerStatus} ${snap.batteryPercent}%`;
      if (afPwrBar) afPwrBar.style.width = `${snap.batteryPercent}%`;
  
      drawSparkline("lm-cpu-spark", cpuHist, 100);
      drawSparkline("lm-mem-spark", memHist, 100);
      drawSparkline("lm-net-spark", netHist, 64);
      drawSparkline("af-cpu-spark", cpuHist, 100);
      drawSparkline("af-mem-spark", memHist, 100);
      drawSparkline("af-net-spark", netHist, 64);
  
      if (volSlider && document.activeElement !== volSlider && typeof snap.volumePercent === "number") {
        volSlider.value = String(snap.volumePercent);
        if (volVal) volVal.textContent = String(snap.volumePercent);
      }
  
      syncIdleStatsPill();
    } catch {}
  }
  
  void pollTelemetry();
  
  setInterval(() => {
    const isPaletteOpen = island?.dataset.state === "palette";
    if ((isPaletteOpen && (activeTab === "monitor" || activeTab === "home")) || liveStatsWhenIdle) {
      void pollTelemetry();
    }
  }, 2600);
  

  return {
    island,
    switchTab,
    updateMediaView,
    syncIdleStatsPill,
    pollTelemetry,
    getActiveTab: () => activeTab,
    getLiveStatsWhenIdle: () => liveStatsWhenIdle,
    getStatSlots: () => statSlots,
    shouldOpenFullOnHover: () => openOnHover,
    shouldShowMediaInIdle: () => showMediaInIdle,
  };
}
