/* ============================================================================
   aiku — Top-Mounted Dynamic Ledge 9-Tab Hub & Multi-Theme Engine
   Tabs: AI • Home • Timer • Clipboard • File Tray • Notes • Monitor • Calendar • Settings
   ============================================================================ */

(function () {
  const STORAGE_KEYS = {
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

  const CIRCUMFERENCE = 2 * Math.PI * 54; // 339.292

  // ===========================================================================
  // LIVE ACTIVITY SIMPLE CONTROLS REGISTRY (Dynamic Island Idle Hover Capsule)
  // Hanya menampilkan kontrol esensial untuk fitur yang sedang aktif berjalan,
  // dengan pembaruan teks in-place (tanpa me-render ulang tombol saat timer berdetak).
  // ===========================================================================
  const liveActivityMap = new Map();
  let liveSecondaryOffset = 0;
  let lastLiveStructureSig = "";
  let liveHitBoxNotify = null;

  function renderIdleLiveControlsBar() {
    const container = document.getElementById("idle-live-controls");
    const islandEl = document.getElementById("island");
    if (!container) return;

    const sorted = Array.from(liveActivityMap.values()).sort(
      (a, b) => (b.priority || 0) - (a.priority || 0)
    );

    const hasItems = sorted.length > 0;
    container.classList.toggle("hidden", !hasItems);
    islandEl?.classList.toggle("has-live-controls", hasItems);

    if (!hasItems) {
      if (lastLiveStructureSig !== "") {
        lastLiveStructureSig = "";
        container.innerHTML = "";
        liveHitBoxNotify?.(260);
      }
      return;
    }

    const visible = [];
    visible.push(sorted[0]);
    if (sorted.length === 2) {
      visible.push(sorted[1]);
    } else if (sorted.length > 2) {
      const rest = sorted.slice(1);
      const idx = liveSecondaryOffset % rest.length;
      visible.push({ ...rest[idx], _cycleTotal: rest.length, _cycleIdx: idx });
    }

    const nextSig = visible
      .map((it) => {
        const acts = (it.actions || [])
          .map(
            (a) =>
              `${a.id}:${a.label || ""}:${a.tone || "default"}:${a.disabled ? 1 : 0}:${a.iconOnly ? 1 : 0}`
          )
          .join(",");
        return `${it.id}:${it.variant || "neutral"}:${it.iconKey || ""}:${it._cycleTotal || 0}:${acts}`;
      })
      .join("|");

    if (nextSig === lastLiveStructureSig) {
      // Update teks judul & angka timer in-place tanpa menyentuh elemen <button> agar klik selalu responsif!
      visible.forEach((it) => {
        const rowEl = container.querySelector(`.ilc-row[data-live-id="${it.id}"]`);
        if (!rowEl) return;
        const titleEl = rowEl.querySelector(".ilc-title");
        const metaEl = rowEl.querySelector(".ilc-meta");
        if (titleEl && titleEl.textContent !== (it.title || "")) {
          titleEl.textContent = it.title || "";
        }
        if (metaEl) {
          const m = it.meta || "";
          if (metaEl.textContent !== m) metaEl.textContent = m;
          metaEl.classList.toggle("hidden", !m);
        }
      });
      return;
    }

    lastLiveStructureSig = nextSig;
    const frag = document.createDocumentFragment();

    visible.forEach((it) => {
      const row = document.createElement("div");
      row.className = `ilc-row variant-${it.variant || "neutral"}`;
      row.dataset.liveId = it.id;

      const infoBtn = document.createElement("button");
      infoBtn.type = "button";
      infoBtn.className = "ilc-info";
      if (it.tip) infoBtn.dataset.tip = it.tip;
      infoBtn.innerHTML = `
        <span class="ilc-icon">${it.iconHtml || '<span class="ilc-dot"></span>'}</span>
        <span class="ilc-title truncate">${esc(it.title || "")}</span>
        <span class="ilc-meta mono${it.meta ? "" : " hidden"}">${esc(it.meta || "")}</span>
      `;
      infoBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        it.onOpen?.();
      });

      const actionsWrap = document.createElement("div");
      actionsWrap.className = "ilc-actions";

      (it.actions || []).forEach((act) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ilc-btn tone-${act.tone || "default"}${act.iconOnly ? " icon-only" : ""}`;
        b.disabled = Boolean(act.disabled);
        if (act.tip) b.dataset.tip = act.tip;
        b.innerHTML = `${act.iconHtml || ""}${act.label ? `<span>${esc(act.label)}</span>` : ""}`;
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          act.onClick?.();
        });
        actionsWrap.appendChild(b);
      });

      if (it._cycleTotal && it._cycleTotal > 1) {
        const cyc = document.createElement("button");
        cyc.type = "button";
        cyc.className = "ilc-btn tone-default icon-only ilc-cycle-btn mono";
        cyc.dataset.tip = "Ganti fitur aktif lainnya";
        cyc.textContent = "›";
        cyc.addEventListener("click", (ev) => {
          ev.stopPropagation();
          liveSecondaryOffset = (liveSecondaryOffset + 1) % it._cycleTotal;
          lastLiveStructureSig = "";
          renderIdleLiveControlsBar();
        });
        actionsWrap.appendChild(cyc);
      }

      row.appendChild(infoBtn);
      row.appendChild(actionsWrap);
      frag.appendChild(row);
    });

    container.innerHTML = "";
    container.appendChild(frag);
    liveHitBoxNotify?.(280);
  }

  window.aikuLiveControls = {
    upsert(id, item) {
      if (!item) {
        this.remove(id);
        return;
      }
      liveActivityMap.set(id, { ...item, id });
      renderIdleLiveControlsBar();
    },
    remove(id) {
      if (!liveActivityMap.has(id)) return;
      liveActivityMap.delete(id);
      renderIdleLiveControlsBar();
    },
    has(id) {
      return liveActivityMap.has(id);
    },
    hasAny() {
      return liveActivityMap.size > 0;
    },
    setHitBoxNotifier(fn) {
      liveHitBoxNotify = fn;
    },
  };

  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function formatBytesRate(bps) {
    const n = Number(bps) || 0;
    if (n < 1024) return `${Math.round(n)} B/s`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB/s`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB/s`;
  }

  function formatClockSec(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function getIsoWeek(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  }

  function initAikuLedgeHub(bridge) {
    // bridge: { rpc, showToast, setIslandState, trackHitBox }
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

    // -------------------------------------------------------------------------
    // 5. PANE 3: CLIPBOARD MANAGER (SEARCH + PIN)
    // -------------------------------------------------------------------------
    let clipItems = [];
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.clips) || "[]");
      if (Array.isArray(saved)) clipItems = saved.slice(0, 30);
    } catch {}

    function saveClips() {
      try {
        localStorage.setItem(STORAGE_KEYS.clips, JSON.stringify(clipItems.slice(0, 30)));
      } catch {}
    }

    function recordClip(rawText) {
      const text = String(rawText ?? "").trim();
      if (!text) return;
      const existing = clipItems.find((c) => c.text === text);
      if (existing) {
        existing.ts = Date.now();
      } else {
        clipItems.unshift({ id: `c_${Date.now()}`, text: text.slice(0, 1200), pinned: false, ts: Date.now() });
      }
      clipItems.sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.ts - a.ts));
      if (clipItems.length > 30) clipItems = clipItems.slice(0, 30);
      saveClips();
      if (activeTab === "clipboard") renderClipboardList();
    }

    async function tryGrabSystemClipboardSilent() {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) recordClip(text);
      } catch {}
    }

    function renderClipboardList() {
      const list = document.getElementById("lc-items-list");
      const query = (document.getElementById("lc-search-input")?.value || "").trim().toLowerCase();
      if (!list) return;
      list.innerHTML = "";

      const footerMeta = document.getElementById("lc-footer-meta");
      if (footerMeta) {
        footerMeta.textContent = `${clipItems.length} item · disimpan lokal`;
      }

      const filtered = clipItems.filter((c) => !query || c.text.toLowerCase().includes(query));
      if (filtered.length === 0) {
        list.innerHTML = `<div class="lc-item-row"><span class="lc-item-text" style="color:#71717a">Belum ada teks tersimpan. Salin teks atau klik tombol + di kanan atas.</span></div>`;
        return;
      }

      filtered.forEach((item) => {
        const row = document.createElement("div");
        row.className = "lc-item-row";
        row.innerHTML = `
          <div class="lc-item-left">
            <button type="button" class="lc-pin-btn ${item.pinned ? "pinned" : ""}" title="${item.pinned ? "Lepas Pin" : "Sematkan di atas"}">
              <svg viewBox="0 0 24 24" fill="${item.pinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" width="13" height="13">
                <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1z"/>
              </svg>
            </button>
            <span class="lc-item-text">${esc(item.text.replace(/\s+/g, " "))}</span>
          </div>
        `;
        row.querySelector(".lc-pin-btn")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          item.pinned = !item.pinned;
          clipItems.sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.ts - a.ts));
          saveClips();
          renderClipboardList();
        });
        row.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(item.text);
            bridge.showToast("Teks disalin ke clipboard!", "ok");
          } catch {}
        });
        list.appendChild(row);
      });
    }

    document.getElementById("lc-search-input")?.addEventListener("input", renderClipboardList);
    document.getElementById("lc-btn-grab")?.addEventListener("click", async () => {
      await tryGrabSystemClipboardSilent();
      renderClipboardList();
    });
    document.getElementById("lc-btn-clear")?.addEventListener("click", () => {
      clipItems = clipItems.filter((c) => c.pinned);
      saveClips();
      renderClipboardList();
    });

    // -------------------------------------------------------------------------
    // 6. PANE 4: FILE TRAY (4-SLOT DRAG & DROP SHELF)
    // -------------------------------------------------------------------------
    let trayFiles = [];
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.tray) || "[]");
      if (Array.isArray(saved)) trayFiles = saved.slice(0, 8);
    } catch {}

    function saveTray() {
      try {
        localStorage.setItem(STORAGE_KEYS.tray, JSON.stringify(trayFiles.slice(0, 8)));
      } catch {}
    }

    function renderTray() {
      const cardsEl = document.getElementById("lf-cards");
      const countEl = document.getElementById("lf-count");
      if (!cardsEl) return;
      if (countEl) countEl.textContent = String(trayFiles.length);
      cardsEl.innerHTML = "";

      const slots = Math.max(4, Math.min(4, trayFiles.length || 4));
      for (let i = 0; i < slots; i++) {
        const item = trayFiles[i];
        const card = document.createElement("div");
        if (!item) {
          card.className = "lf-card empty-slot";
          card.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" width="22" height="22">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 12v6M9 15h6"/>
            </svg>
            <span class="lf-name">Drop file</span>
          `;
          card.addEventListener("click", () => document.getElementById("lf-file-input")?.click());
        } else {
          const ext = (item.name.split(".").pop() || "FILE").slice(0, 4).toUpperCase();
          card.className = "lf-card";
          card.title = `${item.name} • Klik untuk tanya aiku / salin nama`;
          card.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="#d4d4d8" stroke-width="1.6" width="26" height="26">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>
            </svg>
            <span class="lf-ext-badge mono">${esc(ext)}</span>
            <span class="lf-name">${esc(item.name)}</span>
          `;
          card.addEventListener("click", () => {
            switchTab("ai");
            const inp = document.getElementById("palette-input");
            if (inp) {
              inp.value = `Analisis atau rangkum file ${item.name}`;
              inp.focus();
            }
          });
        }
        cardsEl.appendChild(card);
      }
    }

    function addFilesToTray(fileList) {
      Array.from(fileList || []).forEach((f) => {
        if (!f?.name) return;
        trayFiles = trayFiles.filter((x) => x.name !== f.name);
        trayFiles.unshift({ name: f.name, size: f.size || 0 });
      });
      trayFiles = trayFiles.slice(0, 8);
      saveTray();
      renderTray();
    }

    const dropzone = document.getElementById("lf-dropzone");
    dropzone?.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("drag-over");
    });
    dropzone?.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
    dropzone?.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) addFilesToTray(e.dataTransfer.files);
    });
    document.getElementById("lf-btn-add")?.addEventListener("click", () => {
      document.getElementById("lf-file-input")?.click();
    });
    document.getElementById("lf-file-input")?.addEventListener("change", (e) => {
      if (e.target.files?.length) addFilesToTray(e.target.files);
      e.target.value = "";
    });
    document.getElementById("lf-btn-clear")?.addEventListener("click", () => {
      trayFiles = [];
      saveTray();
      renderTray();
    });
    renderTray();

    // -------------------------------------------------------------------------
    // 7. PANE 5: NOTES / SCRATCHPAD
    // -------------------------------------------------------------------------
    const noteArea = document.getElementById("ln-textarea");
    const noteWordStats = document.getElementById("ln-word-stats");
    const noteSavedTime = document.getElementById("ln-saved-time");
    let noteSaveTimer = null;

    function updateScratchpadStats(justSaved = false) {
      if (!noteArea) return;
      const val = noteArea.value || "";
      const words = val.trim() ? val.trim().split(/\s+/).length : 0;
      if (noteWordStats) noteWordStats.textContent = `${words} kata · ${val.length} karakter`;
      if (justSaved && noteSavedTime) {
        const now = new Date();
        noteSavedTime.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      }
    }

    if (noteArea) {
      noteArea.value = localStorage.getItem(STORAGE_KEYS.notes) || "";
      updateScratchpadStats(false);
      noteArea.addEventListener("input", () => {
        updateScratchpadStats(false);
        if (noteSaveTimer) clearTimeout(noteSaveTimer);
        noteSaveTimer = setTimeout(() => {
          localStorage.setItem(STORAGE_KEYS.notes, noteArea.value);
          updateScratchpadStats(true);
        }, 200);
      });
    }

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
        return `<span class="stat-slot-item">${esc(valText)}</span>`;
      }
      if (statStyle === "label") {
        return `<span class="stat-slot-item"><span class="stat-slot-lbl">${esc(cat.short)}</span><span>${esc(valText)}</span></span>`;
      }
      if (statStyle === "ring") {
        const ringOrIco = pct !== null ? makeMiniRingSvg(pct) : `<span class="stat-slot-ico">${customIcon}</span>`;
        return `<span class="stat-slot-item">${ringOrIco}<span>${esc(valText)}</span></span>`;
      }
      // Default: "icon"
      return `<span class="stat-slot-item"><span class="stat-slot-ico">${customIcon}</span><span>${esc(valText)}</span></span>`;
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

    // -------------------------------------------------------------------------
    // 9. PANE 7: MODERN TO-DO + INTERACTIVE GOOGLE CALENDAR & LIVE CLOCK
    // -------------------------------------------------------------------------
    const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const ID_MONTHS = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    const ID_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

    function toDateKeyLocal(year, monthIdx, day) {
      return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    function getTodayDateKey() {
      const n = new Date();
      return toDateKeyLocal(n.getFullYear(), n.getMonth(), n.getDate());
    }
    function formatShortDateKey(dateKey) {
      if (!dateKey) return "Tanpa tgl";
      if (dateKey === getTodayDateKey()) return "Hari ini";
      const parts = dateKey.split("-");
      if (parts.length !== 3) return dateKey;
      const mIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
      return `${Number(parts[2])} ${ID_MONTHS_SHORT[mIdx]}`;
    }
    function openGoogleCalendarComposer(title, dateKey, timeStr = "") {
      const cleanDate = (dateKey || getTodayDateKey()).replace(/-/g, "");
      let datesParam = `${cleanDate}/${cleanDate}`;
      if (/^\d{2}:\d{2}$/.test(timeStr)) {
        const [hh, mm] = timeStr.split(":").map(Number);
        const startStr = `${cleanDate}T${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
        const endH = (hh + 1) % 24;
        const endStr = `${cleanDate}T${String(endH).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
        datesParam = `${startStr}/${endStr}`;
      }
      const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
        title || "Agenda Baru"
      )}&dates=${encodeURIComponent(datesParam)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    }

    let calViewYear = new Date().getFullYear();
    let calViewMonth = new Date().getMonth();
    let calSelectedDateKey = getTodayDateKey();

    // Load persisted To-Dos, Google Calendar cache & local quick events
    let todoItems = [];
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.todos) || "[]");
      if (Array.isArray(raw)) todoItems = raw;
    } catch {}

    let gcalIcsUrl = localStorage.getItem(STORAGE_KEYS.gcalUrl) || "";
    let gcalCache = { calendarName: "Google Calendar", syncedAt: "", events: [] };
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.gcalCache) || "null");
      if (raw && Array.isArray(raw.events)) gcalCache = raw;
    } catch {}

    let localCalEvents = [];
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.localEvents) || "[]");
      if (Array.isArray(raw)) localCalEvents = raw;
    } catch {}

    let todoFilter = "all";
    let todoDraftPrio = "normal";
    let todoLinkDateEnabled = true;

    function persistTodos() {
      localStorage.setItem(STORAGE_KEYS.todos, JSON.stringify(todoItems));
    }
    function persistLocalEvents() {
      localStorage.setItem(STORAGE_KEYS.localEvents, JSON.stringify(localCalEvents));
    }

    // Left Card Segmented Switcher (To-Do vs Catatan)
    const tabTodoBtn = document.getElementById("ncal-tab-todo");
    const tabNoteBtn = document.getElementById("ncal-tab-note");
    const panelTodo = document.getElementById("ncal-panel-todo");
    const panelNote = document.getElementById("ncal-panel-note");
    const leftStatusEl = document.getElementById("ncal-left-status");

    function switchLeftNotesTab(mode) {
      const isTodo = mode !== "note";
      tabTodoBtn?.classList.toggle("active", isTodo);
      tabTodoBtn?.setAttribute("aria-selected", String(isTodo));
      tabNoteBtn?.classList.toggle("active", !isTodo);
      tabNoteBtn?.setAttribute("aria-selected", String(!isTodo));
      panelTodo?.classList.toggle("hidden", !isTodo);
      panelNote?.classList.toggle("hidden", isTodo);
      if (leftStatusEl) {
        if (isTodo) {
          leftStatusEl.textContent = gcalOAuthState?.connected ? "✓ Auto-Sync GCal" : "✓ Sinkron Lokal";
        } else {
          leftStatusEl.textContent = "✓ Tersimpan otomatis";
        }
      }
      bridge.trackHitBox(220);
    }

    tabTodoBtn?.addEventListener("click", () => switchLeftNotesTab("todo"));
    tabNoteBtn?.addEventListener("click", () => switchLeftNotesTab("note"));

    function syncTodoDateChip() {
      const chip = document.getElementById("ltodo-link-date-btn");
      const label = document.getElementById("ltodo-link-date-label");
      if (!chip || !label) return;
      chip.classList.toggle("is-linked", todoLinkDateEnabled);
      label.textContent = todoLinkDateEnabled ? formatShortDateKey(calSelectedDateKey) : "Bebas";
    }

    function renderTodoList() {
      const listEl = document.getElementById("ltodo-list");
      const countBadge = document.getElementById("ltodo-count-badge");
      const progFill = document.getElementById("ltodo-progress-fill");
      const progText = document.getElementById("ltodo-progress-text");
      const clearDoneBtn = document.getElementById("ltodo-clear-done");
      if (!listEl) return;

      const total = todoItems.length;
      const doneCount = todoItems.filter((t) => t.done).length;
      const activeCount = total - doneCount;
      const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

      if (countBadge) countBadge.textContent = String(activeCount);
      if (progFill) progFill.style.width = `${pct}%`;
      if (progText) progText.textContent = total > 0 ? `${doneCount}/${total} (${pct}%)` : "0%";
      if (clearDoneBtn) clearDoneBtn.classList.toggle("hidden", doneCount === 0);

      const visible = todoItems.filter((item) => {
        if (todoFilter === "active") return !item.done;
        if (todoFilter === "done") return item.done;
        return true;
      });

      listEl.innerHTML = "";
      if (visible.length === 0) {
        const empty = document.createElement("div");
        empty.className = "ltodo-empty";
        empty.textContent =
          todoFilter === "done"
            ? "Belum ada tugas yang selesai."
            : "Belum ada tugas. Ketik di atas lalu tekan Enter.";
        listEl.appendChild(empty);
        return;
      }

      const prioOrder = { urgent: 0, high: 1, normal: 2 };
      const sorted = [...visible].sort((a, b) => {
        if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
        const pa = prioOrder[a.priority] ?? 2;
        const pb = prioOrder[b.priority] ?? 2;
        if (pa !== pb) return pa - pb;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

      sorted.forEach((item) => {
        const row = document.createElement("div");
        row.className = `ltodo-item${item.done ? " is-done" : ""}`;
        row.setAttribute("role", "listitem");

        const chk = document.createElement("button");
        chk.type = "button";
        chk.className = "ltodo-check";
        chk.setAttribute("aria-label", item.done ? "Tandai belum selesai" : "Tandai selesai");
        chk.innerHTML = item.done
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" width="10" height="10"><polyline points="20 6 9 17 4 12" /></svg>`
          : "";
        chk.addEventListener("click", () => {
          item.done = !item.done;
          persistTodos();
          renderTodoList();
          renderCalendar();
        });

        const body = document.createElement("div");
        body.className = "ltodo-item-body";
        const titleEl = document.createElement("div");
        titleEl.className = "ltodo-item-title";
        titleEl.textContent = item.title;
        body.appendChild(titleEl);

        if (item.dueDate || item.gcalEventId || (item.priority && item.priority !== "normal")) {
          const metaEl = document.createElement("div");
          metaEl.className = "ltodo-item-meta mono";
          const dot = document.createElement("span");
          dot.className = `ltodo-prio-pill prio-${item.priority || "normal"}`;
          metaEl.appendChild(dot);
          const lbl = document.createElement("span");
          const prioLabel = item.priority === "urgent" ? "Mendesak" : item.priority === "high" ? "Penting" : "";
          const dateLabel = item.dueDate ? formatShortDateKey(item.dueDate) : "";
          lbl.textContent = [prioLabel, dateLabel].filter(Boolean).join(" · ");
          metaEl.appendChild(lbl);
          if (item.gcalEventId) {
            const syncTag = document.createElement("span");
            syncTag.className = "ltodo-synced-badge";
            syncTag.textContent = "GCal ✓";
            metaEl.appendChild(syncTag);
          }
          body.appendChild(metaEl);
        }

        const actions = document.createElement("div");
        actions.className = "ltodo-item-actions";

        if (!item.gcalEventId) {
          const gcalBtn = document.createElement("button");
          gcalBtn.type = "button";
          gcalBtn.className = "ltodo-act-btn";
          gcalBtn.title = gcalOAuthState.connected
            ? "Simpan langsung ke Google Calendar"
            : "Tambahkan ke Google Calendar";
          gcalBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>`;
          gcalBtn.addEventListener("click", () => {
            if (gcalOAuthState.connected) {
              void pushTodoToGoogleCalendar(item, false);
            } else {
              openGoogleCalendarComposer(item.title, item.dueDate || calSelectedDateKey);
            }
          });
          actions.appendChild(gcalBtn);
        }

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "ltodo-act-btn is-del";
        delBtn.title = "Hapus tugas";
        delBtn.textContent = "×";
        delBtn.addEventListener("click", () => {
          const linkedEventId = item.gcalEventId;
          todoItems = todoItems.filter((t) => t.id !== item.id);
          persistTodos();
          renderTodoList();
          renderCalendar();
          if (linkedEventId && gcalOAuthState.connected) {
            void deleteEventFromGoogleCalendar(linkedEventId, true);
          }
        });

        actions.appendChild(delBtn);
        row.appendChild(chk);
        row.appendChild(body);
        row.appendChild(actions);
        listEl.appendChild(row);
      });
    }

    const prioBtn = document.getElementById("ltodo-prio-btn");
    prioBtn?.addEventListener("click", () => {
      const order = ["normal", "high", "urgent"];
      const labels = { normal: "Normal", high: "Penting", urgent: "Mendesak" };
      const next = order[(order.indexOf(todoDraftPrio) + 1) % order.length];
      todoDraftPrio = next;
      prioBtn.dataset.prio = next;
      prioBtn.className = `ltodo-prio-btn prio-${next}`;
      prioBtn.title = `Prioritas: ${labels[next]} (Klik untuk ubah)`;
    });

    document.getElementById("ltodo-link-date-btn")?.addEventListener("click", () => {
      todoLinkDateEnabled = !todoLinkDateEnabled;
      syncTodoDateChip();
    });

    document.getElementById("ltodo-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("ltodo-input");
      const text = inp?.value.trim() || "";
      if (!text) return;
      const newTodo = {
        id: `td_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: text,
        done: false,
        priority: todoDraftPrio,
        dueDate: todoLinkDateEnabled ? calSelectedDateKey : "",
        gcalEventId: "",
        createdAt: Date.now(),
      };
      todoItems.unshift(newTodo);
      if (inp) inp.value = "";
      persistTodos();
      renderTodoList();
      renderCalendar();

      // Otomatis simpan ke Google Calendar jika OAuth 2-arah terhubung & Auto-Sync aktif
      if (gcalOAuthState.connected && gcalAutoSyncTodo) {
        void pushTodoToGoogleCalendar(newTodo, true);
      }
    });

    document.querySelectorAll(".ltodo-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        todoFilter = btn.dataset.todoFilter || "all";
        document.querySelectorAll(".ltodo-filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderTodoList();
      });
    });

    document.getElementById("ltodo-clear-done")?.addEventListener("click", () => {
      todoItems = todoItems.filter((t) => !t.done);
      persistTodos();
      renderTodoList();
      renderCalendar();
    });

    // Google Calendar Quiet Background Sync & 1-Click Connect
    let gcalOAuthState = {
      connected: false,
      email: "",
      calendarName: "Google Calendar",
      clientId: "",
    };
    const gcalAutoSyncTodo = true;

    const connectQuietBtn = document.getElementById("btn-gcal-connect-quiet");
    const refreshQuietBtn = document.getElementById("btn-gcal-refresh-quiet");

    function updateGcalSyncBadge() {
      const connected = Boolean(gcalOAuthState.connected);
      connectQuietBtn?.classList.toggle("hidden", connected);
      refreshQuietBtn?.classList.toggle("hidden", !connected);
      if (refreshQuietBtn && connected) {
        refreshQuietBtn.title = `Sinkronkan ulang (${gcalOAuthState.email || "Google Calendar"}) · Klik kanan untuk putus`;
      }
      if (leftStatusEl && !panelTodo?.classList.contains("hidden")) {
        leftStatusEl.textContent = connected ? "✓ Auto-Sync GCal" : "✓ Sinkron Lokal";
      }
    }

    async function refreshGoogleCalendarApi(silent = false) {
      refreshQuietBtn?.classList.add("is-spinning");
      try {
        const res = await bridge.rpc("gcalListEvents", {});
        gcalCache = {
          calendarName: res?.calendarName || gcalOAuthState.calendarName || "Google Calendar",
          syncedAt: res?.syncedAt || new Date().toISOString(),
          events: Array.isArray(res?.events) ? res.events : [],
        };
        localStorage.setItem(STORAGE_KEYS.gcalCache, JSON.stringify(gcalCache));
        updateGcalSyncBadge();
        renderCalendar();
        if (!silent) {
          bridge.showToast(`Kalender diperbarui (${gcalCache.events.length} acara).`, "ok");
        }
      } catch (err) {
        if (!silent) {
          bridge.showToast(err instanceof Error ? err.message : String(err), "err");
        }
      } finally {
        refreshQuietBtn?.classList.remove("is-spinning");
      }
    }

    async function pushTodoToGoogleCalendar(todoItem, isAuto = false) {
      try {
        const targetDate = todoItem.dueDate || calSelectedDateKey;
        const prioLabel =
          todoItem.priority === "urgent" ? "Mendesak" : todoItem.priority === "high" ? "Penting" : "Normal";
        const created = await bridge.rpc("gcalCreateEvent", {
          title: `[To-Do] ${todoItem.title}`,
          dateKey: targetDate,
          description: `Prioritas: ${prioLabel} · Dibuat dari aiku Dynamic Island`,
        });
        if (created && created.id) {
          todoItem.gcalEventId = created.id;
          todoItem.dueDate = targetDate;
          persistTodos();
          gcalCache.events = [
            ...(gcalCache.events || []).filter((e) => e.id !== created.id),
            created,
          ];
          localStorage.setItem(STORAGE_KEYS.gcalCache, JSON.stringify(gcalCache));
          updateGcalSyncBadge();
          renderTodoList();
          renderCalendar();
          bridge.showToast(
            isAuto
              ? `✓ "${todoItem.title}" otomatis tersimpan di Google Calendar!`
              : `✓ Tersimpan langsung ke Google Calendar!`,
            "ok"
          );
        }
      } catch (err) {
        bridge.showToast(`Gagal simpan ke Google Calendar: ${err instanceof Error ? err.message : String(err)}`, "err");
      }
    }

    async function deleteEventFromGoogleCalendar(eventId, silent = false) {
      try {
        await bridge.rpc("gcalDeleteEvent", { eventId });
        gcalCache.events = (gcalCache.events || []).filter((e) => e.id !== eventId);
        localStorage.setItem(STORAGE_KEYS.gcalCache, JSON.stringify(gcalCache));
        updateGcalSyncBadge();
        renderCalendar();
        if (!silent) bridge.showToast("Acara dihapus dari Google Calendar.", "info");
      } catch (err) {
        if (!silent) bridge.showToast(err instanceof Error ? err.message : String(err), "err");
      }
    }

    async function initGoogleCalendarOAuthStatus() {
      try {
        const st = await bridge.rpc("gcalGetStatus", {});
        gcalOAuthState = {
          connected: Boolean(st?.connected),
          email: st?.email || "",
          calendarName: st?.calendarName || "Google Calendar",
          clientId: st?.clientId || "",
        };
        updateGcalSyncBadge();
        renderTodoList();
        if (gcalOAuthState.connected) {
          await refreshGoogleCalendarApi(true);
        } else if (gcalIcsUrl) {
          await runGoogleCalendarSync(gcalIcsUrl, true);
        }
      } catch {
        // Fallback silently
      }
    }

    connectQuietBtn?.addEventListener("click", async () => {
      connectQuietBtn.disabled = true;
      const span = connectQuietBtn.querySelector("span");
      if (span) span.textContent = "Menunggu...";
      bridge.showToast("Browser dibuka — silakan pilih akun Google kamu.", "info");
      try {
        const st = await bridge.rpc("gcalConnectOAuth", {});
        gcalOAuthState = {
          connected: Boolean(st?.connected),
          email: st?.email || "",
          calendarName: st?.calendarName || "Google Calendar",
          clientId: "",
        };
        updateGcalSyncBadge();
        renderTodoList();
        await refreshGoogleCalendarApi(true);
        bridge.showToast("✓ Google Calendar terhubung! To-Do & Jadwal otomatis tersimpan.", "ok");
      } catch (err) {
        bridge.showToast(err instanceof Error ? err.message : String(err), "err");
      } finally {
        connectQuietBtn.disabled = false;
        if (span) span.textContent = "Hubungkan";
      }
    });

    refreshQuietBtn?.addEventListener("click", () => {
      void refreshGoogleCalendarApi(false);
    });

    refreshQuietBtn?.addEventListener("contextmenu", async (e) => {
      e.preventDefault();
      try {
        await bridge.rpc("gcalDisconnectOAuth", {});
      } catch {}
      gcalOAuthState = { connected: false, email: "", calendarName: "Google Calendar", clientId: "" };
      gcalCache = { calendarName: "Google Calendar", syncedAt: "", events: [] };
      localStorage.removeItem(STORAGE_KEYS.gcalCache);
      updateGcalSyncBadge();
      renderTodoList();
      renderCalendar();
      bridge.showToast("Akun Google Calendar diputus.", "info");
    });

    async function runGoogleCalendarSync(urlToSync, silent = false) {
      const cleanUrl = (urlToSync || "").trim();
      if (!cleanUrl) return;
      try {
        const res = await bridge.rpc("syncGoogleCalendar", { icsUrl: cleanUrl });
        gcalIcsUrl = cleanUrl;
        gcalCache = {
          calendarName: res?.calendarName || "Google Calendar",
          syncedAt: res?.syncedAt || new Date().toISOString(),
          events: Array.isArray(res?.events) ? res.events : [],
        };
        localStorage.setItem(STORAGE_KEYS.gcalUrl, gcalIcsUrl);
        localStorage.setItem(STORAGE_KEYS.gcalCache, JSON.stringify(gcalCache));
        updateGcalSyncBadge();
        renderCalendar();
      } catch {
        // Silent fallback
      }
    }

    document.getElementById("btn-gcal-open-web")?.addEventListener("click", () => {
      quickEvForm?.classList.toggle("hidden");
      if (quickEvForm && !quickEvForm.classList.contains("hidden")) {
        document.getElementById("gcal-ev-title")?.focus();
      }
      bridge.trackHitBox(220);
    });

    // Quick Schedule Event -> Otomatis simpan langsung ke Google Calendar bila OAuth aktif!
    const quickEvBtn = document.getElementById("btn-gcal-quick-event");
    const quickEvForm = document.getElementById("gcal-quick-event-form");
    quickEvBtn?.addEventListener("click", () => {
      quickEvForm?.classList.toggle("hidden");
      if (quickEvForm && !quickEvForm.classList.contains("hidden")) {
        document.getElementById("gcal-ev-title")?.focus();
      }
      bridge.trackHitBox(220);
    });

    quickEvForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const titleInp = document.getElementById("gcal-ev-title");
      const timeInp = document.getElementById("gcal-ev-time");
      const title = titleInp?.value.trim() || "";
      const timeVal = timeInp?.value || "09:00";
      if (!title) return;

      if (gcalOAuthState.connected) {
        const saveBtn = quickEvForm.querySelector(".gcal-ev-save");
        if (saveBtn) saveBtn.textContent = "...";
        try {
          const created = await bridge.rpc("gcalCreateEvent", {
            title,
            dateKey: calSelectedDateKey,
            startTime: timeVal,
          });
          if (created) {
            gcalCache.events = [
              ...(gcalCache.events || []).filter((ev) => ev.id !== created.id),
              created,
            ];
            localStorage.setItem(STORAGE_KEYS.gcalCache, JSON.stringify(gcalCache));
          }
          if (titleInp) titleInp.value = "";
          quickEvForm.classList.add("hidden");
          updateGcalSyncBadge();
          renderCalendar();
          bridge.showToast(`✓ "${title}" langsung tersimpan di Google Calendar!`, "ok");
        } catch (err) {
          bridge.showToast(err instanceof Error ? err.message : String(err), "err");
        } finally {
          if (saveBtn) saveBtn.textContent = "Simpan";
        }
        return;
      }

      localCalEvents.push({
        id: `ev_${Date.now()}`,
        title,
        dateKey: calSelectedDateKey,
        startTime: timeVal,
        source: "local",
      });
      persistLocalEvents();
      if (titleInp) titleInp.value = "";
      quickEvForm.classList.add("hidden");
      renderCalendar();
      bridge.showToast(`Acara "${title}" tersimpan lokal (hubungkan GCal OAuth untuk auto-sync).`, "ok");
    });

    function renderSelectedDateAgenda() {
      const labelEl = document.getElementById("gcal-agenda-date-label");
      const listEl = document.getElementById("gcal-agenda-list");
      if (labelEl) {
        labelEl.textContent = `Agenda · ${formatShortDateKey(calSelectedDateKey)}`;
      }
      if (!listEl) return;

      const dayGoogleEvents = (gcalCache.events || []).filter((e) => e.dateKey === calSelectedDateKey);
      const dayLocalEvents = localCalEvents.filter((e) => e.dateKey === calSelectedDateKey);
      const combined = [...dayGoogleEvents, ...dayLocalEvents];

      listEl.innerHTML = "";
      if (combined.length === 0) {
        const empty = document.createElement("div");
        empty.className = "gcal-agenda-empty";
        empty.textContent =
          gcalOAuthState.connected || gcalIcsUrl
            ? "Tidak ada agenda di tanggal ini."
            : "Belum ada agenda · Klik + Acara untuk menambah.";
        listEl.appendChild(empty);
        return;
      }

      combined.forEach((ev) => {
        const row = document.createElement("div");
        row.className = "gcal-agenda-item";
        const bar = document.createElement("span");
        bar.className = `gcal-agenda-bar${ev.source === "local" ? " is-local" : ""}`;
        const timeEl = document.createElement("span");
        timeEl.className = "gcal-agenda-time mono";
        timeEl.textContent = ev.allDay ? "All-day" : ev.startTime || "--:--";
        const titleEl = document.createElement("span");
        titleEl.className = "gcal-agenda-title";
        titleEl.textContent = ev.title;
        titleEl.title = ev.location ? `${ev.title} (${ev.location})` : ev.title;

        row.appendChild(bar);
        row.appendChild(timeEl);
        row.appendChild(titleEl);

        if (ev.source === "local") {
          const pushBtn = document.createElement("button");
          pushBtn.type = "button";
          pushBtn.className = "ltodo-act-btn";
          pushBtn.title = "Buka di Google Calendar";
          pushBtn.textContent = "↗";
          pushBtn.addEventListener("click", () => {
            openGoogleCalendarComposer(ev.title, ev.dateKey, ev.startTime);
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "ltodo-act-btn is-del";
          delBtn.title = "Hapus acara lokal";
          delBtn.textContent = "×";
          delBtn.addEventListener("click", () => {
            localCalEvents = localCalEvents.filter((x) => x.id !== ev.id);
            persistLocalEvents();
            renderCalendar();
          });

          row.appendChild(pushBtn);
          row.appendChild(delBtn);
        } else if (ev.source === "google" && gcalOAuthState.connected && ev.id) {
          const delGcalBtn = document.createElement("button");
          delGcalBtn.type = "button";
          delGcalBtn.className = "ltodo-act-btn is-del";
          delGcalBtn.title = "Hapus langsung dari Google Calendar";
          delGcalBtn.textContent = "×";
          delGcalBtn.addEventListener("click", () => {
            void deleteEventFromGoogleCalendar(ev.id, false);
          });
          row.appendChild(delGcalBtn);
        }
        listEl.appendChild(row);
      });
    }

    function renderCalendar() {
      const now = new Date();
      const wdEl = document.getElementById("lcal-weekday");
      const dnEl = document.getElementById("lcal-daynum");
      const myEl = document.getElementById("lcal-monthyear");
      const ckEl = document.getElementById("lcal-clock");
      const wkEl = document.getElementById("lcal-weeknum");
      const vtEl = document.getElementById("lcal-view-title");
      const gridEl = document.getElementById("lcal-days-grid");

      if (wdEl) wdEl.textContent = ID_DAYS[now.getDay()];
      if (dnEl) dnEl.textContent = String(now.getDate());
      if (myEl) myEl.textContent = `${ID_MONTHS_SHORT[now.getMonth()]} ${now.getFullYear()}`;
      if (ckEl) ckEl.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      if (wkEl) wkEl.textContent = `W${getIsoWeek(now)}`;
      if (vtEl) vtEl.textContent = `${ID_MONTHS[calViewMonth]} ${calViewYear}`;

      syncTodoDateChip();

      if (!gridEl) return;
      gridEl.innerHTML = "";

      const gcalDateSet = new Set((gcalCache.events || []).map((e) => e.dateKey));
      const todoOrLocalSet = new Set([
        ...todoItems.filter((t) => !t.done && t.dueDate).map((t) => t.dueDate),
        ...localCalEvents.map((e) => e.dateKey),
      ]);

      const firstDay = new Date(calViewYear, calViewMonth, 1).getDay();
      const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
      const prevMonthDays = new Date(calViewYear, calViewMonth, 0).getDate();

      for (let i = firstDay - 1; i >= 0; i--) {
        const s = document.createElement("button");
        s.type = "button";
        s.className = "lcal-day muted";
        s.textContent = String(prevMonthDays - i);
        s.disabled = true;
        gridEl.appendChild(s);
      }

      for (let d = 1; d <= daysInMonth; d++) {
        const key = toDateKeyLocal(calViewYear, calViewMonth, d);
        const s = document.createElement("button");
        s.type = "button";
        const isToday =
          d === now.getDate() && calViewMonth === now.getMonth() && calViewYear === now.getFullYear();
        const isSelected = key === calSelectedDateKey;
        s.className = `lcal-day${isToday ? " today" : ""}${isSelected ? " selected" : ""}`;
        s.textContent = String(d);

        const hasGcal = gcalDateSet.has(key);
        const hasTodo = todoOrLocalSet.has(key);
        if (hasGcal || hasTodo) {
          s.classList.add("has-dots");
          const dots = document.createElement("span");
          dots.className = "lcal-day-dots";
          if (hasGcal) {
            const dg = document.createElement("span");
            dg.className = "lcal-dot dot-gcal";
            dots.appendChild(dg);
          }
          if (hasTodo) {
            const dt = document.createElement("span");
            dt.className = "lcal-dot dot-todo";
            dots.appendChild(dt);
          }
          s.appendChild(dots);
        }

        s.addEventListener("click", () => {
          calSelectedDateKey = key;
          renderCalendar();
        });
        gridEl.appendChild(s);
      }

      renderSelectedDateAgenda();
    }

    document.getElementById("lcal-prev")?.addEventListener("click", () => {
      calViewMonth -= 1;
      if (calViewMonth < 0) {
        calViewMonth = 11;
        calViewYear -= 1;
      }
      renderCalendar();
    });
    document.getElementById("lcal-next")?.addEventListener("click", () => {
      calViewMonth += 1;
      if (calViewMonth > 11) {
        calViewMonth = 0;
        calViewYear += 1;
      }
      renderCalendar();
    });
    document.getElementById("lcal-today-btn")?.addEventListener("click", () => {
      const now = new Date();
      calViewYear = now.getFullYear();
      calViewMonth = now.getMonth();
      calSelectedDateKey = getTodayDateKey();
      renderCalendar();
    });

    setInterval(() => {
      if (island?.dataset.state === "palette" && (activeTab === "notes" || activeTab === "calendar")) {
        renderCalendar();
      }
      if (liveStatsWhenIdle && statSlots.includes("clock")) {
        syncIdleStatsPill();
      }
    }, 10000);

    updateGcalSyncBadge();
    renderTodoList();
    renderCalendar();
    setTimeout(() => void initGoogleCalendarOAuthStatus(), 1200);

    return {
      switchTab,
      recordClip,
      updateMediaView,
      addFilesToTray,
      shouldOpenFullOnHover: () => openOnHover,
      shouldShowMediaInIdle: () => showMediaInIdle,
      refreshTelemetry: pollTelemetry,
    };
  }

  window.initAikuLedgeHub = initAikuLedgeHub;
})();
