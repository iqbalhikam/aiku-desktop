/* ============================================================================
   aiku — Vertical App Drawer ("Semua Fitur") + 100% Local Power Tools Engine
   Includes: Screen Recorder Pro (FPS/Res/Bitrate/Audio), Offline OCR,
   Image Compressor/Converter, Local PDF Merger/Splitter, Quick Translate,
   Smart Converter + Password/UUID, Dev Port Killer, Network Ping, Diff Checker
   ============================================================================ */

(function () {
  const NAV_PIN_STORAGE_KEY = "aiku_navbar_pins_v2";
  const DEFAULT_NAV_PINS = ["home", "timer", "clipboard", "screen-rec", "pdf-tools", "img-conv"];
  const MAX_NAV_TOTAL = 8; // 2 ikon tetap (aiku + Semua Fitur) + maksimal 6 pin kustom = 8
  const MAX_CUSTOM_PINS = MAX_NAV_TOTAL - 2;

  const AI_NAV_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3z" /><path d="M19 3v3M20.5 4.5h-3" stroke-width="1.7" /></svg>';
  const ALL_FEATURES_NAV_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" opacity="0.65" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" opacity="0.65" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></svg>';

  const DRAWER_CATALOG = [
    {
      catId: "produktivitas",
      category: "PRODUKTIVITAS & HARIAN",
      items: [
        {
          id: "home",
          title: "Home & Media",
          desc: "Media player, volume & kontrol cepat sistem Windows 11",
          keywords: "home media volume brightness kontrol cepat musik lagu",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5"/></svg>',
        },
        {
          id: "timer",
          title: "Timer & Fokus",
          desc: "Pomodoro countdown dengan cincin progres langsung di Dynamic Island",
          keywords: "timer fokus pomodoro countdown jam alarm istirahat",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg>',
        },
        {
          id: "notes",
          title: "Scratchpad & Jam",
          desc: "Catatan cepat otomatis berdampingan dengan Kalender & Jam live",
          keywords: "notes catatan scratchpad kalender calendar tanggal jam",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        },
        {
          id: "clipboard",
          title: "Clipboard Manager",
          desc: "Riwayat copy-paste instan dengan pencarian & fitur Pin",
          keywords: "clipboard copy paste salin riwayat teks",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1.2"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
        },
      ],
    },
    {
      catId: "media-dokumen",
      category: "DOKUMEN & STUDIO MEDIA",
      items: [
        {
          id: "screen-rec",
          title: "Snip & Screen Recorder",
          desc: "4 Mode Snipping Tool · Multi-Scene · 60 FPS WGC GPU & WASAPI Audio",
          keywords: "rekam layar screen recorder snipping tool freeform window rectangular fullscreen video gif gpu pause stealth",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg>',
        },
        {
          id: "pdf-tools",
          title: "DocForge PDF",
          desc: "Konversi JPG/Word/PPT/Excel/HTML ↔ PDF, Gabung, Potong & Kompres lokal",
          keywords: "docforge pdf word docx excel xlsx powerpoint pptx jpg html pdfa gabung merge potong split kompres",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6"/></svg>',
        },
        {
          id: "img-conv",
          title: "Gambar & Tray",
          desc: "Kompres gambar WEBP/JPG/PNG berdampingan dengan rak simpan cepat File Tray",
          keywords: "kompres gambar foto convert webp png jpg file tray rak shelf",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
        },
        {
          id: "ocr",
          title: "OCR Offline",
          desc: "Paste screenshot (Ctrl+V) atau drop gambar untuk ekstrak teks tanpa internet",
          keywords: "ocr teks gambar screenshot ekstrak baca",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
        },
        {
          id: "translate",
          title: "Translate",
          desc: "Terjemah Indo ↔ Inggris & perhalus kalimat real-time via AI Lokal / Cloud Pool",
          keywords: "translate terjemah inggris indonesia formal paraphrase bahasa",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg>',
        },
      ],
    },
    {
      catId: "dev-sistem",
      category: "DEVELOPER & SISTEM",
      items: [
        {
          id: "monitor",
          title: "Sistem & Monitor",
          desc: "Pantau grafik real-time CPU, RAM, Jaringan, Disk & Baterai laptop",
          keywords: "monitor sistem cpu ram memori baterai disk internet performa",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
        },
        {
          id: "converter",
          title: "Smart Converter",
          desc: "Konversi satuan instan (px/rem, MB/GB, suhu) + Password & UUID v4",
          keywords: "converter konversi kalkulator password uuid px rem suhu",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="16" x2="12" y2="16"/></svg>',
        },
        {
          id: "ports",
          title: "Dev Port Manager",
          desc: "Pantau port TCP lokal yang aktif (3000, 5432, 8080) & matikan proses 1-klik",
          keywords: "port process kill localhost 3000 5173 8080 node pid",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
        },
        {
          id: "net-diag",
          title: "Dev Toolkit",
          desc: "Ping & Wi-Fi Diagnostics, Diff Checker kode, serta Knowledge Graph interaktif",
          keywords: "network ping wifi diff compare kode graph widget",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.8"/><path d="M8.2 7.2 15.6 7.1M7.3 8.2l3.4 7.3M16.7 9.2l-3.3 6.3"/></svg>',
        },
      ],
    },
  ];

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Gagal membaca file"));
      reader.readAsDataURL(file);
    });
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function initAikuPowerTools(bridge) {
    // bridge: { rpc, showToast, switchTab, setIslandState, trackHitBox }

    // -------------------------------------------------------------------------
    // 1. ICON-ONLY "SEMUA FITUR" GRID + CUSTOMIZABLE NAVBAR PINS (DEFAULT 5, MAX 8)
    // -------------------------------------------------------------------------
    const drawerList = document.getElementById("af-drawer-list");
    const drawerSearch = document.getElementById("af-search-input");
    const navBarEl = document.getElementById("ledge-nav");
    const pinModeBtn = document.getElementById("af-btn-pin-mode");
    const pinCountEl = document.getElementById("af-pin-count");
    const pinResetBtn = document.getElementById("af-btn-pin-reset");
    const hoverTitleEl = document.getElementById("af-hover-title");
    const hoverDescEl = document.getElementById("af-hover-desc");

    const CATALOG_BY_ID = new Map();
    DRAWER_CATALOG.forEach((sec) => {
      sec.items.forEach((it) => CATALOG_BY_ID.set(it.id, it));
    });

    function loadNavbarPins() {
      try {
        const raw = localStorage.getItem(NAV_PIN_STORAGE_KEY);
        if (!raw) return [...DEFAULT_NAV_PINS];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = [];
          for (const id of parsed) {
            if (typeof id === "string" && CATALOG_BY_ID.has(id) && !valid.includes(id)) {
              valid.push(id);
            }
            if (valid.length >= MAX_CUSTOM_PINS) break;
          }
          return valid;
        }
      } catch {}
      return [...DEFAULT_NAV_PINS];
    }

    let pinnedNavIds = loadNavbarPins();
    let pinEditMode = false;
    let activeDrawerCategory = "all";

    function saveNavbarPins() {
      localStorage.setItem(NAV_PIN_STORAGE_KEY, JSON.stringify(pinnedNavIds));
    }

    function setHoverPreview(title, desc) {
      if (hoverTitleEl) hoverTitleEl.textContent = title;
      if (hoverDescEl) hoverDescEl.textContent = desc;
    }

    function resetHoverPreview() {
      const total = pinnedNavIds.length + 2;
      if (pinEditMode) {
        setHoverPreview(
          `Mode Atur Pin (${total}/${MAX_NAV_TOTAL})`,
          "Klik ikon mana saja untuk pasang/lepas dari navbar atas"
        );
      } else {
        setHoverPreview(
          "Semua Fitur",
          `Arahkan kursor ke ikon untuk deskripsi • Klik kanan / tombol Pin untuk atur navbar (${total}/${MAX_NAV_TOTAL})`
        );
      }
    }

    function renderNavbar() {
      if (!navBarEl) return;
      const activePane = document.querySelector("#view-palette .ledge-pane.active");
      const activePaneId = activePane ? activePane.id.replace(/^ledge-pane-/, "") : "ai";
      const total = pinnedNavIds.length + 2;

      if (pinCountEl) pinCountEl.textContent = `Pin ${total}/${MAX_NAV_TOTAL}`;

      const frag = document.createDocumentFragment();

      let navIdx = 0;
      const makeNavBtn = (tabId, svg, tip) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ledge-nav-btn";
        b.style.setProperty("--stagger-i", String(navIdx++));
        b.dataset.ledgeTab = tabId;
        b.dataset.tip = tip;
        b.setAttribute("aria-label", tip);
        b.innerHTML = svg;
        return b;
      };

      // 1. Fixed Start Anchor: aiku AI
      frag.appendChild(makeNavBtn("ai", AI_NAV_SVG, "aiku AI Assistant"));

      // 2. Custom Pinned Feature Icons (0..6)
      pinnedNavIds.forEach((id) => {
        const item = CATALOG_BY_ID.get(id);
        if (!item) return;
        frag.appendChild(makeNavBtn(item.id, item.svg, `${item.title} — ${item.desc}`));
      });

      // 3. Fixed End Anchor: Semua Fitur (icon-only)
      frag.appendChild(makeNavBtn("all-features", ALL_FEATURES_NAV_SVG, "Semua Fitur"));

      navBarEl.innerHTML = "";
      navBarEl.appendChild(frag);

      // Sync active pill highlight on the newly built navbar
      const isInNav = Boolean(navBarEl.querySelector(`.ledge-nav-btn[data-ledge-tab="${activePaneId}"]`));
      const targetNav = isInNav ? activePaneId : "all-features";
      navBarEl.querySelectorAll(".ledge-nav-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.ledgeTab === targetNav);
      });
    }

    function togglePinFeature(item) {
      const idx = pinnedNavIds.indexOf(item.id);
      if (idx !== -1) {
        pinnedNavIds.splice(idx, 1);
        saveNavbarPins();
        renderNavbar();
        renderDrawer();
        bridge.showToast(`"${item.title}" dilepas dari navbar (${pinnedNavIds.length + 2}/${MAX_NAV_TOTAL}).`, "info");
        return;
      }
      if (pinnedNavIds.length >= MAX_CUSTOM_PINS) {
        bridge.showToast(`Navbar sudah penuh (${MAX_NAV_TOTAL}/${MAX_NAV_TOTAL}). Lepas 1 ikon dulu.`, "warn");
        return;
      }
      pinnedNavIds.push(item.id);
      saveNavbarPins();
      renderNavbar();
      renderDrawer();
      bridge.showToast(`"${item.title}" di-pin ke navbar (${pinnedNavIds.length + 2}/${MAX_NAV_TOTAL})!`, "ok");
    }

    function renderDrawer() {
      if (!drawerList) return;
      const q = (drawerSearch?.value || "").trim().toLowerCase();
      drawerList.innerHTML = "";
      drawerList.classList.toggle("pin-editing", pinEditMode);

      let totalVisible = 0;
      let itemStaggerIdx = 0;
      DRAWER_CATALOG.forEach((sec) => {
        if (activeDrawerCategory !== "all" && sec.catId !== activeDrawerCategory) {
          return;
        }
        const matched = sec.items.filter(
          (it) =>
            !q ||
            it.title.toLowerCase().includes(q) ||
            it.desc.toLowerCase().includes(q) ||
            it.keywords.includes(q)
        );
        if (matched.length === 0) return;
        totalVisible += matched.length;

        const secEl = document.createElement("div");
        secEl.className = "af-section";
        secEl.innerHTML = `<div class="af-sec-title">${sec.category}</div>`;

        const gridEl = document.createElement("div");
        gridEl.className = "af-mod-grid";

        matched.forEach((it) => {
          const isPinned = pinnedNavIds.includes(it.id);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `af-mod-pill${isPinned ? " is-pinned" : ""}`;
          btn.style.setProperty("--stagger-i", String(Math.min(14, itemStaggerIdx++)));
          btn.dataset.tip = `${it.title} — ${it.desc}`;
          btn.setAttribute("aria-label", it.title);
          btn.innerHTML = `${it.svg}<span class="af-mod-label">${it.title}</span>${isPinned ? '<span class="af-pin-dot" aria-hidden="true"></span>' : ""}`;

          btn.addEventListener("mouseenter", () => {
            const suffix = pinEditMode
              ? isPinned
                ? " (Klik untuk lepas dari navbar)"
                : " (Klik untuk pin ke navbar)"
              : isPinned
                ? " · Terpasang di Navbar"
                : "";
            setHoverPreview(it.title, `${it.desc}${suffix}`);
          });
          btn.addEventListener("focus", () => {
            setHoverPreview(it.title, it.desc);
          });
          btn.addEventListener("mouseleave", () => {
            resetHoverPreview();
          });

          btn.addEventListener("click", () => {
            if (pinEditMode) {
              togglePinFeature(it);
              return;
            }
            if (it.id === "action:graph-widget") {
              document.getElementById("btn-palette-graph")?.click();
              return;
            }
            if (it.id === "action:ai-hub") {
              document.getElementById("btn-open-security")?.click();
              return;
            }
            bridge.switchTab(it.id);
          });

          btn.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            togglePinFeature(it);
          });

          gridEl.appendChild(btn);
        });

        secEl.appendChild(gridEl);
        drawerList.appendChild(secEl);
      });

      const modCountEl = document.getElementById("af-mod-count");
      if (modCountEl) modCountEl.textContent = `${totalVisible} modul`;
      resetHoverPreview();
    }

    document.querySelector(".af-top-tabs")?.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("[data-af-cat]");
      if (!btn) return;
      activeDrawerCategory = btn.dataset.afCat || "all";
      document.querySelectorAll(".af-top-tabs [data-af-cat]").forEach((el) => {
        el.classList.toggle("active", el.dataset.afCat === activeDrawerCategory);
      });
      renderDrawer();
      bridge.trackHitBox(260);
    });

    document.getElementById("af-open-ports-full")?.addEventListener("click", () => {
      bridge.switchTab("ports");
    });

    pinModeBtn?.addEventListener("click", () => {
      pinEditMode = !pinEditMode;
      pinModeBtn.classList.toggle("active", pinEditMode);
      pinResetBtn?.classList.toggle("hidden", !pinEditMode);
      renderDrawer();
    });

    pinResetBtn?.addEventListener("click", () => {
      pinnedNavIds = [...DEFAULT_NAV_PINS];
      saveNavbarPins();
      renderNavbar();
      renderDrawer();
      bridge.showToast("Navbar dikembalikan ke 5 ikon default.", "ok");
    });

    drawerSearch?.addEventListener("input", () => {
      renderDrawer();
      bridge.trackHitBox(260);
    });

    renderNavbar();
    renderDrawer();

    // -------------------------------------------------------------------------
    // 2. SNIPPING & SCREEN RECORDER STUDIO PRO (4 SNIPPING MODES + 60 FPS WGC D3D11 + WASAPI)
    // -------------------------------------------------------------------------
    const tauriInvoke = window.__TAURI__?.core?.invoke;
    let srTargetMode = "region"; // "region" | "freeform" | "window" | "desktop"
    let srCaptureKind = "video"; // "video" | "snip"
    let srEncoderPref = "auto"; // "auto" | "cpu"
    let srBestGpuLabel = "WGC · 60 FPS";
    let srHasHardwareGpu = true;
    let srSelectedRegion = { x: 120, y: 90, width: 1280, height: 720 };
    let srLockedHwnd = 0;
    let srLockedWindowTitle = "";
    let srFreeformMaskPath = "";
    let srWindowHwndMap = new Map();
    let srStealthEnabled = true; // true = Dynamic Island disembunyikan dari record, false = ditampilkan di record
    let srShowIslandInRecord = false;
    let srPreviewOpen = false;
    let srShowPreviewInRecord = false;
    let srCursorEnabled = true;
    let srClarityEnabled = true;
    let srCountdownEnabled = false;
    let srZoomEnabled = false;
    let srZoomManualLatched = false;
    let srLibraryOpen = false;
    let idlePreviewSyncTimer = null;

    const STUDIO_SCENES_STORAGE_KEY = "aiku_studio_scenes_v2";
    const DEFAULT_STUDIO_SCENES = [
      {
        id: "scene-full",
        name: "Layar Penuh",
        targetMode: "desktop",
        displayIndex: 0,
        x: 120,
        y: 90,
        width: 1280,
        height: 720,
        windowTitle: "",
        windowHwnd: 0,
        maskPath: "",
        zoomMode: "off",
        zoomScale: 2.0,
        zoomSpeed: "balanced",
      },
      {
        id: "scene-zoom",
        name: "Fokus Zoom",
        targetMode: "desktop",
        displayIndex: 0,
        x: 120,
        y: 90,
        width: 1280,
        height: 720,
        windowTitle: "",
        windowHwnd: 0,
        maskPath: "",
        zoomMode: "auto",
        zoomScale: 2.0,
        zoomSpeed: "balanced",
      },
      {
        id: "scene-rect",
        name: "Area Kotak",
        targetMode: "region",
        displayIndex: 0,
        x: 120,
        y: 90,
        width: 1280,
        height: 720,
        windowTitle: "",
        windowHwnd: 0,
        maskPath: "",
        zoomMode: "off",
        zoomScale: 2.0,
        zoomSpeed: "balanced",
      },
      {
        id: "scene-win",
        name: "Jendela App",
        targetMode: "window",
        displayIndex: 0,
        x: 120,
        y: 90,
        width: 1280,
        height: 720,
        windowTitle: "",
        windowHwnd: 0,
        maskPath: "",
        zoomMode: "off",
        zoomScale: 2.0,
        zoomSpeed: "balanced",
      },
    ];
    let srScenes = (() => {
      try {
        const raw = JSON.parse(localStorage.getItem(STUDIO_SCENES_STORAGE_KEY) || "null");
        if (Array.isArray(raw) && raw.length >= 1) return raw.slice(0, 9);
      } catch {}
      return DEFAULT_STUDIO_SCENES.map((s) => ({ ...s }));
    })();
    let srActiveSceneId = srScenes[0]?.id || "scene-full";

    let isNativeRecording = false;
    let isNativePaused = false;
    let isStoppingRec = false;
    let activeRecEngine = "none"; // "wgc" | "ffmpeg" | "none"
    let wgcMediaRecorder = null;
    let wgcSessionId = "";
    let wgcChunkQueue = Promise.resolve();
    let wgcMixAudioCtx = null;
    let wgcMicStream = null;
    let wgcCompositeCanvas = null;
    let wgcCompositeRaf = null;
    let wgcMicGainNode = null;
    let wgcDeskGainNode = null;
    let lastSavedRecPath = "";
    let recBaseElapsedMs = 0;
    let recResumedAtMs = 0;
    let recLiveBytes = 0;
    let recActiveEncoderLabel = "";
    let recActiveFormat = "mp4";
    let recTimer = null;
    let recStatusTick = 0;
    let countdownCancel = false;

    const srNewSnipBtn = document.getElementById("sr-btn-new-snip");
    const srCaptureKindPills = document.getElementById("sr-capture-kind");
    const srModePills = document.getElementById("sr-mode-pills");
    const srRegionBar = document.getElementById("sr-region-bar");
    const srCtxModeTag = document.getElementById("sr-ctx-mode-tag");
    const srRegionLabel = document.getElementById("sr-region-label");
    const srPickRegionBtn = document.getElementById("sr-btn-pick-region");
    const srWindowBar = document.getElementById("sr-window-bar");
    const srDesktopBar = document.getElementById("sr-desktop-bar");
    const srPickWindowBtn = document.getElementById("sr-btn-pick-window");
    const srPickScreenBtn = document.getElementById("sr-btn-pick-screen");
    const srVideoParamsGrid = document.getElementById("sr-video-params");
    const srTargetSel = document.getElementById("sr-target");
    const srRefreshWinBtn = document.getElementById("sr-btn-refresh-win");
    const srHwBadge = document.getElementById("sr-hw-badge");
    const srHwLabel = document.getElementById("sr-hw-label");
    const srLibBtn = document.getElementById("sr-btn-library");
    const srLibCount = document.getElementById("sr-lib-count");
    const srLibDrawer = document.getElementById("sr-library-drawer");
    const srRecentList = document.getElementById("sr-recent-list");

    const srFormatSel = document.getElementById("sr-format");
    const srFpsSel = document.getElementById("sr-fps");
    const srResSel = document.getElementById("sr-res");
    const srBitrateSel = document.getElementById("sr-bitrate");
    const srAudioSel = document.getElementById("sr-audio");

    const srOptStealth = document.getElementById("sr-opt-stealth");
    const srOptIslandRecLabel = document.getElementById("sr-opt-island-rec-label");
    const srOptPreviewRec = document.getElementById("sr-opt-preview-rec");
    const srOptPreviewRecLabel = document.getElementById("sr-opt-preview-rec-label");
    const srFloatPreviewBtn = document.getElementById("sr-btn-float-preview");
    const srScenesStrip = document.getElementById("sr-scenes-strip");
    const srScenesListEl = document.getElementById("sr-scenes-list");
    const srAddSceneBtn = document.getElementById("sr-btn-add-scene");
    const srDelSceneBtn = document.getElementById("sr-btn-del-scene");
    const srOptCursor = document.getElementById("sr-opt-cursor");
    const srOptClarity = document.getElementById("sr-opt-clarity");
    const srOptCountdown = document.getElementById("sr-opt-countdown");
    const srOptZoom = document.getElementById("sr-opt-zoom");
    const srZoomBar = document.getElementById("sr-zoom-bar");
    const srZoomModeSel = document.getElementById("sr-zoom-mode");
    const srZoomScaleSel = document.getElementById("sr-zoom-scale");
    const srZoomSpeedSel = document.getElementById("sr-zoom-speed");
    const srZoomLiveBtn = document.getElementById("sr-btn-zoom-live");

    const srBtn = document.getElementById("sr-btn-toggle");
    const srPauseBtn = document.getElementById("sr-btn-pause");
    const srFolderBtn = document.getElementById("sr-btn-folder");
    const srStatus = document.getElementById("sr-status-text");
    const srStatusDot = document.getElementById("sr-status-dot");
    const idleTimerPill = document.getElementById("idle-timer-pill");

    function formatDurationMmSs(ms) {
      const sec = Math.max(0, Math.floor(ms / 1000));
      const mm = String(Math.floor(sec / 60)).padStart(2, "0");
      const ss = String(sec % 60).padStart(2, "0");
      return `${mm}:${ss}`;
    }

    function targetModeToSnipMode(mode) {
      if (mode === "freeform") return "freeform";
      if (mode === "window") return "window";
      if (mode === "desktop") return "fullscreen";
      return "rect";
    }

    function snipModeToTargetMode(snipMode) {
      if (snipMode === "freeform") return "freeform";
      if (snipMode === "window") return "window";
      if (snipMode === "fullscreen") return "desktop";
      return "region";
    }

    function updateRegionLabelUi() {
      if (!srRegionLabel) return;
      if (srCtxModeTag) {
        srCtxModeTag.textContent = srTargetMode === "freeform" ? "BEBAS" : "RECT";
      }
      if (srTargetMode === "freeform") {
        srRegionLabel.textContent = srFreeformMaskPath
          ? `Bentuk bebas terkunci (${srSelectedRegion.width} × ${srSelectedRegion.height} px)`
          : "Klik + Baru atau Gambar Bentuk di layar";
      } else {
        srRegionLabel.textContent = `${srSelectedRegion.width} × ${srSelectedRegion.height} px @ (${srSelectedRegion.x}, ${srSelectedRegion.y})`;
      }
      if (srPickRegionBtn) {
        srPickRegionBtn.textContent = srTargetMode === "freeform" ? "Gambar Bentuk" : "Pilih di Layar";
      }
      srRegionBar?.querySelectorAll(".sr-preset-chip").forEach((c) => {
        c.classList.toggle("hidden", srTargetMode === "freeform");
      });
    }

    function syncPrimaryActionButtonLabel() {
      if (!srBtn || isNativeRecording) return;
      srBtn.textContent = srCaptureKind === "snip" ? "✂ Ambil Snip" : "● Mulai Rekam";
    }

    function setCaptureKindUi(nextKind) {
      srCaptureKind = nextKind === "snip" ? "snip" : "video";
      srCaptureKindPills?.querySelectorAll(".quiet-seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.srKind === srCaptureKind);
      });
      srScenesStrip?.classList.toggle("hidden", srCaptureKind === "snip");
      srVideoParamsGrid?.classList.toggle("hidden", srCaptureKind === "snip");
      srOptCountdown?.classList.toggle("hidden", srCaptureKind === "snip");
      srOptZoom?.classList.toggle("hidden", srCaptureKind === "snip");
      srOptPreviewRec?.classList.toggle("hidden", srCaptureKind === "snip");
      srZoomBar?.classList.toggle("hidden", srCaptureKind === "snip" || !srZoomEnabled);
      syncPrimaryActionButtonLabel();
      if (srStatus && !isNativeRecording) {
        srStatus.textContent =
          srCaptureKind === "snip"
            ? "SNIP PNG · Tersimpan ke Galeri & otomatis disalin ke Clipboard (Ctrl+V)"
            : `SIAP · ${srBestGpuLabel} · WASAPI Audio`;
      }
      bridge.trackHitBox(280);
    }

    function applyCenteredRegionPreset(w, h) {
      const dpr = window.devicePixelRatio || 1;
      const screenW = Math.round((window.screen?.width || 1920) * (typeof tauriInvoke === "function" ? dpr : 1));
      const screenH = Math.round((window.screen?.height || 1080) * (typeof tauriInvoke === "function" ? dpr : 1));
      const evenW = Math.max(64, Math.floor(Math.min(w, screenW) / 2) * 2);
      const evenH = Math.max(64, Math.floor(Math.min(h, screenH) / 2) * 2);
      srSelectedRegion = {
        x: Math.max(0, Math.round((screenW - evenW) / 2)),
        y: Math.max(0, Math.round((screenH - evenH) / 2)),
        width: evenW,
        height: evenH,
      };
      updateRegionLabelUi();
      saveCurrentControlsIntoActiveScene();
    }

    function syncCaptureStealth(enabled) {
      if (typeof tauriInvoke === "function") {
        void tauriInvoke("set_capture_stealth", { enabled: Boolean(enabled) }).catch(() => {});
      }
    }

    function syncVisibilityChipsUi() {
      srOptPreviewRec?.classList.toggle("active", srShowPreviewInRecord);
      if (srOptPreviewRecLabel) {
        srOptPreviewRecLabel.textContent = srShowPreviewInRecord ? "Preview: Tampil Rec" : "Preview: Sembunyi";
      }
      srOptStealth?.classList.toggle("active", srShowIslandInRecord);
      if (srOptIslandRecLabel) {
        srOptIslandRecLabel.textContent = srShowIslandInRecord ? "Island: Tampil Rec" : "Island: Sembunyi";
      }
      srFloatPreviewBtn?.classList.toggle("active", srPreviewOpen);
      if (srDelSceneBtn) {
        srDelSceneBtn.disabled = srScenes.length <= 1 || isNativeRecording;
      }
    }

    function persistStudioScenes() {
      try {
        localStorage.setItem(STUDIO_SCENES_STORAGE_KEY, JSON.stringify(srScenes.slice(0, 9)));
      } catch {}
    }

    function saveCurrentControlsIntoActiveScene({ pushPreview = true } = {}) {
      if (isNativeRecording) return;
      const sc = srScenes.find((s) => s.id === srActiveSceneId) || srScenes[0];
      if (!sc) return;
      const dispVal = Number(document.getElementById("obs-display-select")?.value ?? 0) || 0;
      const winTitle = srTargetSel?.value || srLockedWindowTitle || "";
      const winHwnd = srLockedHwnd || srWindowHwndMap.get(winTitle) || 0;
      sc.targetMode = srTargetMode;
      sc.displayIndex = Math.max(0, dispVal);
      sc.x = srSelectedRegion.x;
      sc.y = srSelectedRegion.y;
      sc.width = srSelectedRegion.width;
      sc.height = srSelectedRegion.height;
      sc.windowTitle = winTitle;
      sc.windowHwnd = winHwnd;
      sc.maskPath = srTargetMode === "freeform" ? srFreeformMaskPath : "";
      sc.zoomMode = srZoomEnabled ? (srZoomModeSel?.value || "auto") : "off";
      sc.zoomScale = Number.parseFloat(srZoomScaleSel?.value || "2.0") || 2.0;
      sc.zoomSpeed = srZoomSpeedSel?.value || "balanced";
      persistStudioScenes();
      if (pushPreview && srPreviewOpen) {
        void bridge
          .rpc("screenRecSetPreview", {
            activeSceneId: srActiveSceneId,
            scenes: srScenes,
          })
          .catch(() => {});
      }
    }

    function renderStudioScenesBar() {
      if (!srScenesListEl) return;
      srScenesListEl.innerHTML = "";
      srScenes.forEach((sc, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `sr-scene-pill${sc.id === srActiveSceneId ? " active" : ""}`;
        btn.title = isNativeRecording
          ? `Klik atau tekan Alt+${idx + 1} untuk pindah live ke "${sc.name}"`
          : `Klik pilih "${sc.name}" (Alt+${idx + 1}) · Klik 2× ubah nama`;

        const numEl = document.createElement("span");
        numEl.className = "sr-scene-num mono";
        numEl.textContent = String(idx + 1);

        const nameEl = document.createElement("span");
        nameEl.textContent = sc.name;

        btn.append(numEl, nameEl);

        btn.addEventListener("click", () => {
          void selectStudioSceneUi(sc.id, { syncBackend: true, announceLive: isNativeRecording });
        });

        btn.addEventListener("dblclick", (ev) => {
          ev.stopPropagation();
          if (isNativeRecording) return;
          const inp = document.createElement("input");
          inp.type = "text";
          inp.value = sc.name;
          inp.maxLength = 26;
          inp.style.cssText =
            "width:92px;height:18px;border:none;outline:none;border-radius:4px;padding:0 4px;font-size:10.5px;background:#09090d;color:#fff;";
          nameEl.replaceWith(inp);
          inp.focus();
          inp.select();
          const commit = () => {
            const nextName = inp.value.trim();
            if (nextName) {
              sc.name = nextName;
              persistStudioScenes();
              if (srPreviewOpen) {
                void bridge.rpc("screenRecSetPreview", { scenes: srScenes, activeSceneId: srActiveSceneId }).catch(() => {});
              }
            }
            renderStudioScenesBar();
          };
          inp.addEventListener("blur", commit, { once: true });
          inp.addEventListener("keydown", (ke) => {
            if (ke.key === "Enter") {
              ke.preventDefault();
              inp.blur();
            } else if (ke.key === "Escape") {
              inp.value = sc.name;
              inp.blur();
            }
          });
        });

        srScenesListEl.appendChild(btn);
      });
      syncVisibilityChipsUi();
    }

    async function selectStudioSceneUi(sceneId, { syncBackend = true, announceLive = false } = {}) {
      const sc = srScenes.find((s) => s.id === sceneId);
      if (!sc) return;
      srActiveSceneId = sc.id;

      if (isNativeRecording) {
        const hasZoom = Boolean(sc.zoomMode && sc.zoomMode !== "off");
        srZoomEnabled = hasZoom;
        if (srZoomLiveBtn) {
          srZoomLiveBtn.classList.toggle("hidden", !hasZoom);
        }
        renderStudioScenesBar();
        renderLiveRecordingHud();
        if (syncBackend) {
          try {
            await bridge.rpc("screenRecSelectScene", {
              sceneId: sc.id,
              scenes: srScenes,
            });
            if (announceLive) {
              bridge.showToast(`Scene aktif: ${sc.name}`, "info");
            }
          } catch (err) {
            bridge.showToast(`Gagal pindah scene: ${err}`, "err");
          }
        }
        return;
      }

      // Idle mode: muat konfigurasi scene ke dalam kontrol UI
      srSelectedRegion = {
        x: Number(sc.x ?? 120),
        y: Number(sc.y ?? 90),
        width: Number(sc.width ?? 1280),
        height: Number(sc.height ?? 720),
      };
      srLockedWindowTitle = sc.windowTitle || "";
      srLockedHwnd = Number(sc.windowHwnd || 0) || 0;
      srFreeformMaskPath = sc.maskPath || "";
      const dispSel = document.getElementById("obs-display-select");
      if (dispSel && typeof sc.displayIndex === "number") {
        dispSel.value = String(sc.displayIndex);
      }
      if (srTargetSel && srLockedWindowTitle) {
        let opt = Array.from(srTargetSel.options).find((o) => o.value === srLockedWindowTitle);
        if (!opt) {
          opt = document.createElement("option");
          opt.value = srLockedWindowTitle;
          opt.textContent = srLockedWindowTitle.slice(0, 56);
          srTargetSel.prepend(opt);
        }
        srTargetSel.value = srLockedWindowTitle;
      }

      srZoomEnabled = Boolean(sc.zoomMode && sc.zoomMode !== "off");
      srOptZoom?.classList.toggle("active", srZoomEnabled);
      if (srZoomModeSel && sc.zoomMode && sc.zoomMode !== "off") {
        srZoomModeSel.value = sc.zoomMode;
      }
      if (srZoomScaleSel && sc.zoomScale) {
        srZoomScaleSel.value = Number(sc.zoomScale).toFixed(1);
      }
      if (srZoomSpeedSel && sc.zoomSpeed) {
        srZoomSpeedSel.value = sc.zoomSpeed;
      }
      srZoomBar?.classList.toggle("hidden", !srZoomEnabled || srCaptureKind === "snip");

      setCaptureModeUi(sc.targetMode || "desktop", { skipAutoSave: true });
      renderStudioScenesBar();

      if (syncBackend && srPreviewOpen) {
        void bridge
          .rpc("screenRecSelectScene", {
            sceneId: sc.id,
            scenes: srScenes,
          })
          .catch(() => {});
      }
    }

    function cycleNextStudioSceneLive() {
      if (srScenes.length <= 1) return;
      const curIdx = srScenes.findIndex((s) => s.id === srActiveSceneId);
      const nextIdx = (curIdx + 1) % srScenes.length;
      const nextScene = srScenes[nextIdx];
      if (nextScene) {
        void selectStudioSceneUi(nextScene.id, { syncBackend: true, announceLive: true });
      }
    }

    function applyBackendStatusSnapshot(st) {
      if (!st || typeof st !== "object") return;
      let visDirty = false;
      if (typeof st.previewOpen === "boolean" && st.previewOpen !== srPreviewOpen) {
        srPreviewOpen = st.previewOpen;
        visDirty = true;
      }
      if (typeof st.showPreviewInRecord === "boolean" && st.showPreviewInRecord !== srShowPreviewInRecord) {
        srShowPreviewInRecord = st.showPreviewInRecord;
        visDirty = true;
      }
      if (visDirty) syncVisibilityChipsUi();

      if (typeof st.activeSceneId === "string" && st.activeSceneId && st.activeSceneId !== srActiveSceneId) {
        const exists = srScenes.some((s) => s.id === st.activeSceneId);
        if (exists) {
          void selectStudioSceneUi(st.activeSceneId, { syncBackend: false, announceLive: false });
        }
      }

      if (isNativeRecording && st.active) {
        recLiveBytes = Number(st.sizeBytes || 0);
        if (typeof st.paused === "boolean" && st.paused !== isNativePaused) {
          isNativePaused = st.paused;
          recBaseElapsedMs = Number(st.elapsedMs ?? recBaseElapsedMs);
          recResumedAtMs = Date.now();
          if (srPauseBtn) srPauseBtn.textContent = isNativePaused ? "Lanjut" : "Jeda";
        }
        if (typeof st.zoomActive === "boolean" && st.zoomActive !== srZoomManualLatched) {
          srZoomManualLatched = st.zoomActive;
          if (srZoomLiveBtn) {
            srZoomLiveBtn.classList.toggle("active", srZoomManualLatched);
            srZoomLiveBtn.textContent = srZoomManualLatched ? "Zoom On" : "Zoom";
          }
        }
        if (st.stopRequested && !isStoppingRec) {
          void stopAndSaveScreenRec();
        }
      } else if (!isNativeRecording && st.startRequested) {
        void executeNativeVideoRecordStart();
      }
    }

    function ensureIdlePreviewSyncLoop() {
      if (idlePreviewSyncTimer) {
        clearInterval(idlePreviewSyncTimer);
        idlePreviewSyncTimer = null;
      }
      if (!srPreviewOpen || isNativeRecording) return;
      idlePreviewSyncTimer = setInterval(async () => {
        if (!srPreviewOpen || isNativeRecording) {
          if (idlePreviewSyncTimer) {
            clearInterval(idlePreviewSyncTimer);
            idlePreviewSyncTimer = null;
          }
          return;
        }
        try {
          const st = await bridge.rpc("screenRecStatus");
          applyBackendStatusSnapshot(st);
        } catch {}
      }, 650);
    }

    function syncHwBadgeUi() {
      if (!srHwBadge || !srHwLabel) return;
      const useGpu = srEncoderPref !== "cpu" && srHasHardwareGpu;
      srHwBadge.classList.toggle("gpu-on", useGpu);
      srHwLabel.textContent = srEncoderPref === "cpu" ? "CPU x264" : srBestGpuLabel;
    }

    function setCaptureModeUi(nextMode, { skipAutoSave = false } = {}) {
      const valid = ["region", "freeform", "window", "desktop"];
      srTargetMode = valid.includes(nextMode) ? nextMode : "region";
      srModePills?.querySelectorAll(".sr-snip-card, .ls-pill, .quiet-seg-btn, .obs-mini-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.srMode === srTargetMode);
      });
      const isAreaLike = srTargetMode === "region" || srTargetMode === "freeform";
      srRegionBar?.classList.toggle("hidden", !isAreaLike);
      srWindowBar?.classList.toggle("hidden", srTargetMode !== "window");
      srDesktopBar?.classList.toggle("hidden", srTargetMode !== "desktop");
      if (srResSel) {
        srResSel.disabled = isAreaLike;
      }
      if (srTargetMode === "window") {
        void refreshRecordableWindows();
      }
      updateRegionLabelUi();
      if (!skipAutoSave) {
        saveCurrentControlsIntoActiveScene();
      }
      bridge.trackHitBox(300);
    }

    async function launchInteractiveSnipOverlay({ forceSnipMode, autoStartAfterPick = false } = {}) {
      if (isNativeRecording) return false;
      const overlayMode = forceSnipMode || targetModeToSnipMode(srTargetMode);
      if (srNewSnipBtn) srNewSnipBtn.disabled = true;
      if (srPickRegionBtn) srPickRegionBtn.disabled = true;

      if (srStealthEnabled) syncCaptureStealth(true);
      bridge.setIslandState("idle");
      await new Promise((r) => setTimeout(r, 140));

      try {
        const res = await bridge.rpc("screenRecPickRegion", {
          mode: overlayMode,
          kind: srCaptureKind,
        });

        if (!res || res.cancelled) {
          if (!isNativeRecording) syncCaptureStealth(false);
          bridge.setIslandState("palette");
          bridge.switchTab("screen-rec");
          return false;
        }

        const resolvedTarget = snipModeToTargetMode(res.mode || overlayMode);
        setCaptureModeUi(resolvedTarget);

        if (res.region) {
          srSelectedRegion = res.region;
        }
        if (resolvedTarget === "freeform") {
          srFreeformMaskPath = res.maskPath || "";
        } else {
          srFreeformMaskPath = "";
        }
        if (resolvedTarget === "window") {
          srLockedHwnd = Number(res.hwnd || 0) || 0;
          srLockedWindowTitle = String(res.windowTitle || "");
          if (srTargetSel && srLockedWindowTitle) {
            let opt = Array.from(srTargetSel.options).find((o) => o.value === srLockedWindowTitle);
            if (!opt) {
              opt = document.createElement("option");
              opt.value = srLockedWindowTitle;
              opt.textContent = srLockedWindowTitle.slice(0, 56);
              srTargetSel.prepend(opt);
            }
            srTargetSel.value = srLockedWindowTitle;
            if (srLockedHwnd > 0) srWindowHwndMap.set(srLockedWindowTitle, srLockedHwnd);
          }
        }
        const dispSel = document.getElementById("obs-display-select");
        if (dispSel && typeof res.displayIndex === "number") {
          dispSel.value = String(res.displayIndex);
        }
        updateRegionLabelUi();
        saveCurrentControlsIntoActiveScene();

        if (srCaptureKind === "snip") {
          syncCaptureStealth(false);
          if (res.snipSaved && res.fileName) {
            lastSavedRecPath = res.filePath || lastSavedRecPath;
            if (srStatus) {
              srStatus.textContent = `Snip tersimpan & disalin ke Clipboard: ${res.fileName}`;
            }
            bridge.showToast(
              `Snip ${res.region?.width || ""}×${res.region?.height || ""} tersimpan & disalin ke Clipboard!`,
              "ok"
            );
            void refreshRecentRecordings();
          }
          bridge.setIslandState("palette");
          bridge.switchTab("screen-rec");
          return true;
        }

        if (autoStartAfterPick) {
          await executeNativeVideoRecordStart();
          return true;
        }

        syncCaptureStealth(false);
        bridge.setIslandState("palette");
        bridge.switchTab("screen-rec");
        const desc =
          resolvedTarget === "window"
            ? `Jendela "${(srLockedWindowTitle || "Aplikasi").slice(0, 28)}" dikunci!`
            : resolvedTarget === "freeform"
              ? `Bentuk bebas ${srSelectedRegion.width}×${srSelectedRegion.height} px siap direkam!`
              : `Area ${srSelectedRegion.width}×${srSelectedRegion.height} px siap direkam!`;
        bridge.showToast(desc, "ok");
        return true;
      } catch (err) {
        if (!isNativeRecording) syncCaptureStealth(false);
        bridge.setIslandState("palette");
        bridge.switchTab("screen-rec");
        bridge.showToast(`Gagal membuka Snipping Overlay: ${err}`, "err");
        return false;
      } finally {
        if (srNewSnipBtn) srNewSnipBtn.disabled = false;
        if (srPickRegionBtn) srPickRegionBtn.disabled = false;
      }
    }

    srCaptureKindPills?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.(".quiet-seg-btn");
      if (!btn?.dataset.srKind || isNativeRecording) return;
      setCaptureKindUi(btn.dataset.srKind);
    });

    srModePills?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.(".sr-snip-card, .ls-pill, .quiet-seg-btn, .obs-mini-pill");
      if (!btn?.dataset.srMode || isNativeRecording) return;
      setCaptureModeUi(btn.dataset.srMode);
    });

    srModePills?.addEventListener("dblclick", (e) => {
      const btn = e.target?.closest?.(".sr-snip-card");
      if (!btn?.dataset.srMode || isNativeRecording) return;
      setCaptureModeUi(btn.dataset.srMode);
      void launchInteractiveSnipOverlay({
        forceSnipMode: btn.dataset.snipMode || targetModeToSnipMode(btn.dataset.srMode),
        autoStartAfterPick: true,
      });
    });

    srNewSnipBtn?.addEventListener("click", () => {
      if (isNativeRecording) return;
      void launchInteractiveSnipOverlay({ autoStartAfterPick: true });
    });

    srHwBadge?.addEventListener("click", () => {
      if (isNativeRecording) return;
      srEncoderPref = srEncoderPref === "auto" ? "cpu" : "auto";
      syncHwBadgeUi();
      bridge.showToast(
        srEncoderPref === "auto"
          ? `Engine Hardware diaktifkan (${srBestGpuLabel}).`
          : "Encoder dikunci ke CPU Fallback (x264).",
        "info"
      );
    });

    srRegionBar?.addEventListener("click", (e) => {
      const chip = e.target?.closest?.(".sr-preset-chip");
      if (!chip || isNativeRecording) return;
      const rw = Number(chip.dataset.rw) || 1280;
      const rh = Number(chip.dataset.rh) || 720;
      applyCenteredRegionPreset(rw, rh);
      bridge.showToast(`Preset area tengah ${srSelectedRegion.width}×${srSelectedRegion.height} dipilih.`, "info");
    });

    srPickRegionBtn?.addEventListener("click", () => {
      void launchInteractiveSnipOverlay({
        forceSnipMode: srTargetMode === "freeform" ? "freeform" : "rect",
        autoStartAfterPick: false,
      });
    });

    srPickWindowBtn?.addEventListener("click", () => {
      void launchInteractiveSnipOverlay({
        forceSnipMode: "window",
        autoStartAfterPick: false,
      });
    });

    srPickScreenBtn?.addEventListener("click", () => {
      void launchInteractiveSnipOverlay({
        forceSnipMode: "fullscreen",
        autoStartAfterPick: false,
      });
    });

    srTargetSel?.addEventListener("change", () => {
      const title = srTargetSel.value || "";
      srLockedWindowTitle = title;
      srLockedHwnd = srWindowHwndMap.get(title) || 0;
      saveCurrentControlsIntoActiveScene();
    });

    document.getElementById("obs-display-select")?.addEventListener("change", () => {
      saveCurrentControlsIntoActiveScene();
    });

    [srZoomModeSel, srZoomScaleSel, srZoomSpeedSel].forEach((el) => {
      el?.addEventListener("change", () => {
        saveCurrentControlsIntoActiveScene();
      });
    });

    srFloatPreviewBtn?.addEventListener("click", async () => {
      saveCurrentControlsIntoActiveScene({ pushPreview: false });
      const nextOpen = !srPreviewOpen;
      srFloatPreviewBtn.disabled = true;
      try {
        const res = await bridge.rpc("screenRecSetPreview", {
          open: nextOpen,
          showInRecord: srShowPreviewInRecord,
          activeSceneId: srActiveSceneId,
          scenes: srScenes,
        });
        srPreviewOpen = Boolean(res?.previewOpen);
        syncVisibilityChipsUi();
        ensureIdlePreviewSyncLoop();
        bridge.showToast(
          srPreviewOpen
            ? `Jendela Preview Mengambang dibuka (${srShowPreviewInRecord ? "Tampil di Record" : "Tersembunyi dari Record"}).`
            : "Jendela Preview Mengambang ditutup.",
          "info"
        );
      } catch (err) {
        bridge.showToast(`Gagal mengatur Preview Mengambang: ${err}`, "err");
      } finally {
        srFloatPreviewBtn.disabled = false;
      }
    });

    srAddSceneBtn?.addEventListener("click", () => {
      if (srScenes.length >= 9) {
        bridge.showToast("Maksimal 9 Scene Studio (Alt+1 s/d Alt+9).", "warn");
        return;
      }
      saveCurrentControlsIntoActiveScene({ pushPreview: false });
      const idx = srScenes.length + 1;
      const modeShort =
        srTargetMode === "window"
          ? "Jendela"
          : srTargetMode === "freeform"
            ? "Bebas"
            : srTargetMode === "region"
              ? "Kotak"
              : srZoomEnabled
                ? "Zoom"
                : "Layar";
      const dispVal = Number(document.getElementById("obs-display-select")?.value ?? 0) || 0;
      const winTitle = srTargetSel?.value || srLockedWindowTitle || "";
      const winHwnd = srLockedHwnd || srWindowHwndMap.get(winTitle) || 0;
      const newScene = {
        id: `scene-${Date.now().toString(36)}`,
        name: `Scene ${idx} (${modeShort})`,
        targetMode: srTargetMode,
        displayIndex: Math.max(0, dispVal),
        x: srSelectedRegion.x,
        y: srSelectedRegion.y,
        width: srSelectedRegion.width,
        height: srSelectedRegion.height,
        windowTitle: winTitle,
        windowHwnd: winHwnd,
        maskPath: srTargetMode === "freeform" ? srFreeformMaskPath : "",
        zoomMode: srZoomEnabled ? (srZoomModeSel?.value || "auto") : "off",
        zoomScale: Number.parseFloat(srZoomScaleSel?.value || "2.0") || 2.0,
        zoomSpeed: srZoomSpeedSel?.value || "balanced",
      };
      srScenes.push(newScene);
      srActiveSceneId = newScene.id;
      persistStudioScenes();
      renderStudioScenesBar();
      if (srPreviewOpen || isNativeRecording) {
        void bridge
          .rpc("screenRecSetPreview", {
            scenes: srScenes,
            activeSceneId: srActiveSceneId,
          })
          .catch(() => {});
      }
      bridge.showToast(`"${newScene.name}" ditambahkan! Klik 2× untuk ubah nama.`, "ok");
    });

    srDelSceneBtn?.addEventListener("click", () => {
      if (isNativeRecording || srScenes.length <= 1) return;
      const idx = srScenes.findIndex((s) => s.id === srActiveSceneId);
      if (idx < 0) return;
      const removed = srScenes[idx];
      srScenes.splice(idx, 1);
      const next = srScenes[Math.max(0, idx - 1)] || srScenes[0];
      srActiveSceneId = next.id;
      persistStudioScenes();
      void selectStudioSceneUi(srActiveSceneId, { syncBackend: true });
      bridge.showToast(`Scene "${removed.name}" dihapus.`, "info");
    });

    srFormatSel?.addEventListener("change", () => {
      const fmt = srFormatSel.value;
      if (fmt === "gif") {
        if (srFpsSel && Number(srFpsSel.value) > 24) srFpsSel.value = "24";
        if (srAudioSel) srAudioSel.disabled = true;
      } else if (srAudioSel) {
        srAudioSel.disabled = false;
      }
    });

    function wireToggleChip(el, getter, setter, onChange) {
      el?.addEventListener("click", () => {
        const next = !getter();
        setter(next);
        el.classList.toggle("active", next);
        onChange?.(next);
      });
    }

    srOptPreviewRec?.addEventListener("click", () => {
      srShowPreviewInRecord = !srShowPreviewInRecord;
      syncVisibilityChipsUi();
      void bridge
        .rpc("screenRecSetPreview", {
          showInRecord: srShowPreviewInRecord,
        })
        .catch(() => {});
      bridge.showToast(
        srShowPreviewInRecord
          ? "Preview Mengambang akan DITAMPILKAN di hasil rekaman."
          : "Preview Mengambang DISEMBUNYIKAN dari hasil rekaman.",
        "info"
      );
    });

    srOptStealth?.addEventListener("click", () => {
      srShowIslandInRecord = !srShowIslandInRecord;
      srStealthEnabled = !srShowIslandInRecord;
      syncVisibilityChipsUi();
      if (isNativeRecording) {
        syncCaptureStealth(srStealthEnabled);
      }
      bridge.showToast(
        srShowIslandInRecord
          ? "Dynamic Island akan DITAMPILKAN di hasil rekaman."
          : "Dynamic Island DISEMBUNYIKAN dari hasil rekaman (Stealth).",
        "info"
      );
    });
    wireToggleChip(
      srOptCursor,
      () => srCursorEnabled,
      (v) => {
        srCursorEnabled = v;
      }
    );
    wireToggleChip(
      srOptClarity,
      () => srClarityEnabled,
      (v) => {
        srClarityEnabled = v;
      }
    );
    wireToggleChip(
      srOptCountdown,
      () => srCountdownEnabled,
      (v) => {
        srCountdownEnabled = v;
      }
    );
    wireToggleChip(
      srOptZoom,
      () => srZoomEnabled,
      (v) => {
        srZoomEnabled = v;
      },
      (v) => {
        srZoomBar?.classList.toggle("hidden", !v || srCaptureKind === "snip");
        saveCurrentControlsIntoActiveScene();
        bridge.trackHitBox(310);
      }
    );

    async function refreshScreenRecCapabilities() {
      try {
        const caps = await bridge.rpc("screenRecCapabilities");
        if (caps?.bestEncoder) {
          srHasHardwareGpu = Boolean(caps.bestEncoder.isHardware || caps.nativeEngineAvailable);
          if (caps.nativeEngineAvailable) {
            srBestGpuLabel = caps.wgcAvailable ? "WGC D3D11 · 60 FPS" : "MF Hardware · 60 FPS";
          } else {
            const encShort = caps.bestEncoder.label.replace(/\s*\((GPU|HW)\)/i, "");
            srBestGpuLabel = caps.ddagrabAvailable ? `DXGI · ${encShort}` : encShort;
          }
          syncHwBadgeUi();
        }
        if (srAudioSel) {
          const prev = srAudioSel.value || "both";
          const baseOpts = [
            { val: "both", label: "Sistem + Mic" },
            { val: "system", label: "Suara PC Saja" },
            { val: "mic", label: "Mic Saja" },
            { val: "none", label: "Tanpa Suara" },
          ];
          srAudioSel.innerHTML = "";
          baseOpts.forEach((o) => {
            const el = document.createElement("option");
            el.value = o.val;
            el.textContent = o.label;
            srAudioSel.appendChild(el);
          });
          if (Array.isArray(caps?.audioDevices)) {
            caps.audioDevices.forEach((devName) => {
              const opt = document.createElement("option");
              opt.value = `dev:${devName}`;
              opt.textContent = `Mic: ${devName.length > 18 ? `${devName.slice(0, 18)}…` : devName}`;
              srAudioSel.appendChild(opt);
            });
          }
          if (Array.from(srAudioSel.options).some((o) => o.value === prev)) {
            srAudioSel.value = prev;
          }
        }
        const deskSel = document.getElementById("obs-desk-audio");
        if (deskSel && Array.isArray(caps?.audioDevices)) {
          const prevDesk = deskSel.value;
          deskSel.innerHTML = '<option value="none">Off</option>';
          caps.audioDevices.forEach((devName) => {
            const opt = document.createElement("option");
            opt.value = devName;
            opt.textContent = devName.length > 22 ? `${devName.slice(0, 22)}…` : devName;
            deskSel.appendChild(opt);
          });
          if (Array.from(deskSel.options).some((o) => o.value === prevDesk)) {
            deskSel.value = prevDesk;
          }
        }
        const camSel = document.getElementById("obs-webcam-select");
        if (camSel && Array.isArray(caps?.videoDevices)) {
          const prevCam = camSel.value;
          camSel.innerHTML =
            caps.videoDevices.length > 0
              ? '<option value="auto">Webcam Auto</option>'
              : '<option value="">Tidak ada kamera</option>';
          caps.videoDevices.forEach((devName) => {
            const opt = document.createElement("option");
            opt.value = devName;
            opt.textContent = devName.length > 22 ? `${devName.slice(0, 22)}…` : devName;
            camSel.appendChild(opt);
          });
          if (Array.from(camSel.options).some((o) => o.value === prevCam)) {
            camSel.value = prevCam;
          }
        }
        const dispSel = document.getElementById("obs-display-select");
        if (dispSel && Array.isArray(caps?.displays) && caps.displays.length > 0) {
          const prevDisp = dispSel.value;
          dispSel.innerHTML = "";
          caps.displays.forEach((d) => {
            const opt = document.createElement("option");
            opt.value = String(d.index);
            opt.textContent = `${d.name} (${d.width}×${d.height})`;
            dispSel.appendChild(opt);
          });
          if (caps.displays.length > 1) {
            const allOpt = document.createElement("option");
            allOpt.value = "-1";
            allOpt.textContent = "Semua Monitor";
            dispSel.appendChild(allOpt);
          }
          if (Array.from(dispSel.options).some((o) => o.value === prevDisp)) {
            dispSel.value = prevDisp;
          }
        }
      } catch {}
    }

    async function refreshRecordableWindows() {
      if (!srTargetSel) return;
      const prevVal = srTargetSel.value;
      try {
        const res = await bridge.rpc("screenRecListWindows");
        const list = Array.isArray(res?.windows) ? res.windows : [];
        srWindowHwndMap.clear();
        srTargetSel.innerHTML = "";
        if (list.length === 0) {
          srTargetSel.innerHTML = '<option value="">Klik "Hover Jendela" untuk memilih jendela di layar</option>';
          return;
        }
        list.forEach((w) => {
          if (w.hwnd) srWindowHwndMap.set(w.title, Number(w.hwnd));
          const opt = document.createElement("option");
          opt.value = w.title;
          const shortTitle = w.title.length > 50 ? `${w.title.slice(0, 50)}…` : w.title;
          opt.textContent = `${w.processName} — ${shortTitle}`;
          srTargetSel.appendChild(opt);
        });
        if (prevVal && Array.from(srTargetSel.options).some((o) => o.value === prevVal)) {
          srTargetSel.value = prevVal;
        } else if (list[0]?.title) {
          srTargetSel.value = list[0].title;
          srLockedWindowTitle = list[0].title;
          srLockedHwnd = srWindowHwndMap.get(list[0].title) || 0;
        }
      } catch {}
    }

    async function refreshRecentRecordings() {
      try {
        const res = await bridge.rpc("screenRecListFiles");
        const files = Array.isArray(res?.files) ? res.files : [];
        if (srLibCount) srLibCount.textContent = String(files.length);
        if (!srRecentList) return;
        srRecentList.innerHTML = "";

        if (files.length === 0) {
          srRecentList.innerHTML =
            '<div class="sr-empty-row mono">Belum ada rekaman / snip di Videos\\aiku-recordings.</div>';
          return;
        }

        files.forEach((f) => {
          const row = document.createElement("div");
          row.className = "sr-file-row";
          const isImage = f.format === "PNG";
          const canToGif = f.format !== "GIF" && !isImage;
          const openLabel = isImage ? "▶ Buka" : "▶ Putar";
          row.innerHTML = `
            <div class="sr-file-left">
              <span class="sr-fmt-tag fmt-${f.format.toLowerCase()} mono">${f.format}</span>
              <span class="sr-file-name truncate" title="${f.fileName}">${f.fileName}</span>
              <span class="sr-file-size mono">${formatSize(f.sizeBytes || 0)}</span>
            </div>
            <div class="sr-file-actions">
              <button type="button" class="sr-act-btn mono" data-act="play" data-tip="Buka file">${openLabel}</button>
              ${canToGif ? '<button type="button" class="sr-act-btn mono" data-act="to_gif" data-tip="Konversi ke GIF Animasi ringan">GIF</button>' : ""}
              <button type="button" class="sr-act-btn mono" data-act="reveal" data-tip="Tampilkan di Windows Explorer">Folder</button>
              <button type="button" class="sr-act-btn danger mono" data-act="delete" data-tip="Hapus rekaman">×</button>
            </div>
          `;

          row.querySelectorAll(".sr-act-btn").forEach((btn) => {
            btn.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              const action = btn.dataset.act;
              if (!action) return;
              if (action === "to_gif") {
                btn.disabled = true;
                btn.textContent = "...";
              }
              try {
                const actRes = await bridge.rpc("screenRecFileAction", {
                  fileName: f.fileName,
                  action,
                });
                if (action === "to_gif" || action === "delete") {
                  bridge.showToast(actRes?.message || "Selesai", "ok");
                  await refreshRecentRecordings();
                }
              } catch (err) {
                bridge.showToast(`Gagal: ${err}`, "err");
                if (action === "to_gif") {
                  btn.disabled = false;
                  btn.textContent = "GIF";
                }
              }
            });
          });

          srRecentList.appendChild(row);
        });
        bridge.trackHitBox(300);
      } catch {}
    }

    srLibBtn?.addEventListener("click", () => {
      srLibraryOpen = !srLibraryOpen;
      srLibBtn.classList.toggle("active", srLibraryOpen);
      srLibDrawer?.classList.toggle("hidden", !srLibraryOpen);
      if (srLibraryOpen) void refreshRecentRecordings();
      bridge.trackHitBox(300);
    });

    srRefreshWinBtn?.addEventListener("click", async () => {
      await refreshRecordableWindows();
      bridge.showToast("Daftar jendela aplikasi diperbarui.", "info");
    });

    // Klik badge REC di kapsul atas langsung membuka kontrol Screen Recorder Pro
    idleTimerPill?.addEventListener("click", (ev) => {
      if (!isNativeRecording) return;
      ev.stopPropagation();
      bridge.setIslandState("palette");
      bridge.switchTab("screen-rec");
    });

    const SVG_REC_PAUSE_BTN =
      '<svg viewBox="0 0 24 24" fill="currentColor" width="10" height="10"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    const SVG_REC_PLAY_BTN =
      '<svg viewBox="0 0 24 24" fill="currentColor" width="10" height="10"><path d="M8 5v14l11-7z"/></svg>';
    const SVG_REC_STOP_BTN =
      '<svg viewBox="0 0 24 24" fill="currentColor" width="9.5" height="9.5"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>';
    const SVG_REC_ZOOM_BTN =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" width="10.5" height="10.5"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>';

    async function toggleLiveZoomToMouse() {
      if (!isNativeRecording || isStoppingRec || !srZoomEnabled) return;
      try {
        const res = await bridge.rpc("screenRecToggleZoom");
        srZoomManualLatched = Boolean(res?.zoomActive);
        if (srZoomLiveBtn) {
          srZoomLiveBtn.classList.toggle("active", srZoomManualLatched);
          srZoomLiveBtn.textContent = srZoomManualLatched ? "Zoom On" : "Zoom";
        }
        renderLiveRecordingHud();
      } catch (err) {
        bridge.showToast(`Gagal mengubah Zoom to Mouse: ${err}`, "err");
      }
    }

    srZoomLiveBtn?.addEventListener("click", () => {
      void toggleLiveZoomToMouse();
    });

    function clearRecTimerUi() {
      if (recTimer) {
        clearInterval(recTimer);
        recTimer = null;
      }
      isStoppingRec = false;
      srZoomManualLatched = false;
      window.aikuLiveControls?.remove("screen-rec");
      srStatusDot?.classList.remove("live", "paused");
      srBtn?.classList.remove("is-recording");
      srPauseBtn?.classList.add("hidden");
      srZoomLiveBtn?.classList.add("hidden");
      srZoomLiveBtn?.classList.remove("active");
      if (srZoomLiveBtn) srZoomLiveBtn.textContent = "Zoom";
      const hudClock = document.getElementById("obs-hud-clock");
      if (hudClock) hudClock.textContent = "SIAP · 00:00";
      if (idleTimerPill) {
        const wasRecPill =
          idleTimerPill.classList.contains("is-rec") || idleTimerPill.classList.contains("is-rec-paused");
        idleTimerPill.classList.remove("is-rec", "is-rec-paused");
        if (wasRecPill) {
          idleTimerPill.classList.add("hidden");
          idleTimerPill.textContent = "";
          idleTimerPill.removeAttribute("title");
          idleTimerPill.removeAttribute("aria-label");
        }
      }
    }

    async function togglePauseScreenRec() {
      if (!isNativeRecording || isStoppingRec) return;
      if (srPauseBtn) srPauseBtn.disabled = true;
      try {
        if (activeRecEngine === "wgc" && wgcMediaRecorder) {
          if (!isNativePaused) {
            if (wgcMediaRecorder.state === "recording") wgcMediaRecorder.pause();
            isNativePaused = true;
            recBaseElapsedMs += Math.max(0, Date.now() - recResumedAtMs);
            if (srPauseBtn) srPauseBtn.textContent = "Lanjut";
            renderLiveRecordingHud();
          } else {
            if (wgcMediaRecorder.state === "paused") wgcMediaRecorder.resume();
            isNativePaused = false;
            recResumedAtMs = Date.now();
            if (srPauseBtn) srPauseBtn.textContent = "Jeda";
            renderLiveRecordingHud();
          }
          return;
        }
        if (!isNativePaused) {
          const res = await bridge.rpc("screenRecPause");
          isNativePaused = true;
          recBaseElapsedMs = Number(res?.elapsedMs ?? recBaseElapsedMs);
          if (srPauseBtn) srPauseBtn.textContent = "Lanjut";
          renderLiveRecordingHud();
        } else {
          const res = await bridge.rpc("screenRecResume");
          isNativePaused = false;
          recBaseElapsedMs = Number(res?.elapsedMs ?? recBaseElapsedMs);
          recResumedAtMs = Date.now();
          if (srPauseBtn) srPauseBtn.textContent = "Jeda";
          renderLiveRecordingHud();
        }
      } catch (err) {
        bridge.showToast(`Gagal mengubah status jeda: ${err}`, "err");
      } finally {
        if (srPauseBtn) srPauseBtn.disabled = false;
      }
    }

    function cleanupWgcRecordingResources() {
      if (wgcCompositeRaf) {
        cancelAnimationFrame(wgcCompositeRaf);
        wgcCompositeRaf = null;
      }
      wgcCompositeCanvas = null;
      if (wgcMicStream) {
        wgcMicStream.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        wgcMicStream = null;
      }
      if (wgcMixAudioCtx) {
        try { void wgcMixAudioCtx.close(); } catch {}
        wgcMixAudioCtx = null;
      }
      wgcMicGainNode = null;
      wgcDeskGainNode = null;
      wgcMediaRecorder = null;
    }

    async function stopAndSaveScreenRec() {
      if (!isNativeRecording || isStoppingRec) return;
      isStoppingRec = true;
      if (srBtn) {
        srBtn.disabled = true;
        srBtn.textContent = recActiveFormat === "gif" ? "Merender GIF..." : "Menyimpan...";
      }
      if (srPauseBtn) srPauseBtn.disabled = true;
      renderLiveRecordingHud();

      try {
        let res;
        if (activeRecEngine === "wgc") {
          const totalElapsedMs = isNativePaused
            ? recBaseElapsedMs
            : recBaseElapsedMs + Math.max(0, Date.now() - recResumedAtMs);
          const mr = wgcMediaRecorder;
          const sid = wgcSessionId;
          if (mr && mr.state !== "inactive") {
            await new Promise((resolve) => {
              const prevStop = mr.onstop;
              mr.onstop = (ev) => {
                try { prevStop?.(ev); } catch {}
                resolve();
              };
              try {
                if (mr.state === "recording") mr.requestData();
                mr.stop();
              } catch {
                resolve();
              }
            });
          }
          // Tunggu seluruh chunk streaming terakhir benar-benar tertulis ke disk
          await wgcChunkQueue;
          cleanupWgcRecordingResources();
          res = await bridge.rpc("screenRecWgcFinish", {
            sessionId: sid,
            durationMs: totalElapsedMs,
          });
          wgcSessionId = "";
        } else {
          res = await bridge.rpc("screenRecStop");
        }
        activeRecEngine = "none";
        isNativeRecording = false;
        isNativePaused = false;
        if (typeof res?.previewOpen === "boolean") {
          srPreviewOpen = res.previewOpen;
        }
        syncCaptureStealth(false);
        clearRecTimerUi();
        syncPrimaryActionButtonLabel();
        renderStudioScenesBar();
        ensureIdlePreviewSyncLoop();
        if (res?.saved) {
          lastSavedRecPath = res.filePath || "";
          if (srStatus) {
            srStatus.textContent = `Tersimpan: ${res.fileName} (${formatSize(res.sizeBytes || 0)})`;
          }
          bridge.showToast(
            `Rekaman ${(res.format || "mp4").toUpperCase()} tersimpan (${formatSize(res.sizeBytes || 0)})!`,
            "ok"
          );
          void refreshRecentRecordings();
        } else if (srStatus) {
          srStatus.textContent = "Rekaman dihentikan.";
        }
      } catch (err) {
        activeRecEngine = "none";
        cleanupWgcRecordingResources();
        isNativeRecording = false;
        isNativePaused = false;
        syncCaptureStealth(false);
        clearRecTimerUi();
        syncPrimaryActionButtonLabel();
        renderStudioScenesBar();
        ensureIdlePreviewSyncLoop();
        bridge.showToast(`Gagal menyimpan rekaman: ${err}`, "err");
      } finally {
        if (srBtn) srBtn.disabled = false;
        if (srPauseBtn) srPauseBtn.disabled = false;
      }
    }

    function renderLiveRecordingHud() {
      const liveMs = isNativePaused
        ? recBaseElapsedMs
        : recBaseElapsedMs + Math.max(0, Date.now() - recResumedAtMs);
      const clock = formatDurationMmSs(liveMs);
      const sizeStr = recLiveBytes > 0 ? ` • ${formatSize(recLiveBytes)}` : "";
      const encShort = recActiveEncoderLabel ? ` • ${recActiveEncoderLabel}` : "";
      const activeSceneObj = srScenes.find((s) => s.id === srActiveSceneId) || srScenes[0];
      const sceneTag = activeSceneObj ? ` • ${activeSceneObj.name}` : "";

      if (srStatusDot) {
        srStatusDot.classList.toggle("live", !isNativePaused);
        srStatusDot.classList.toggle("paused", isNativePaused);
      }
      const hudClock = document.getElementById("obs-hud-clock");
      if (hudClock) {
        hudClock.textContent = isNativePaused ? `JEDA · ${clock}` : `REC · ${clock}`;
      }
      if (srStatus) {
        srStatus.textContent = isNativePaused
          ? `JEDA ${clock}${sceneTag}${sizeStr} • 0% CPU`
          : `REC ${recActiveFormat.toUpperCase()} ${clock}${sceneTag}${sizeStr}${encShort}`;
      }
      if (idleTimerPill) {
        idleTimerPill.classList.remove("hidden");
        idleTimerPill.classList.toggle("is-rec", !isNativePaused);
        idleTimerPill.classList.toggle("is-rec-paused", isNativePaused);
        // Format ringkas (titik + jam) agar muat di lebar kapsul tetap, tanpa melebarkan island
        idleTimerPill.innerHTML = `<span class="itp-dot" aria-hidden="true"></span><span class="itp-clock">${clock}</span>`;
        idleTimerPill.title = isNativePaused ? `Rekaman dijeda · ${clock}` : `Sedang merekam · ${clock}`;
        idleTimerPill.setAttribute("aria-label", isNativePaused ? `Rekaman dijeda ${clock}` : `Sedang merekam ${clock}`);
      }

      if (isNativeRecording) {
        window.aikuLiveControls?.upsert("screen-rec", {
          priority: 100,
          variant: isNativePaused ? "paused" : "rec",
          iconKey: isStoppingRec ? "rec-saving" : isNativePaused ? "rec-paused" : "rec-live",
          iconHtml: `<span class="ilc-dot ${isNativePaused ? "paused" : "live"}"></span>`,
          title: isStoppingRec
            ? "Menyimpan..."
            : isNativePaused
              ? "Jeda Rekam"
              : activeSceneObj
                ? `${activeSceneObj.name}`
                : `Rekam ${recActiveFormat.toUpperCase()}`,
          meta: clock,
          tip: "Klik untuk membuka Screen Recorder Studio Pro",
          onOpen: () => {
            bridge.setIslandState("palette");
            bridge.switchTab("screen-rec");
          },
          actions: isStoppingRec
            ? [
                {
                  id: "saving",
                  label: "Proses...",
                  tone: "default",
                  disabled: true,
                },
              ]
            : [
                ...(srScenes.length > 1
                  ? [
                      {
                        id: "scene",
                        label: "Scene ↻",
                        tone: "default",
                        tip: "Pindah ke Scene berikutnya (atau tekan Alt+1..9)",
                        onClick: () => cycleNextStudioSceneLive(),
                      },
                    ]
                  : []),
                ...(srZoomEnabled
                  ? [
                      {
                        id: "zoom",
                        label: srZoomManualLatched ? "Zoom On" : "Zoom",
                        tone: srZoomManualLatched ? "ok" : "default",
                        iconHtml: SVG_REC_ZOOM_BTN,
                        tip: "Toggle Zoom to Mouse (Alt+Z)",
                        onClick: () => void toggleLiveZoomToMouse(),
                      },
                    ]
                  : []),
                {
                  id: isNativePaused ? "resume" : "pause",
                  label: isNativePaused ? "Lanjut" : "Jeda",
                  tone: isNativePaused ? "ok" : "amber",
                  iconHtml: isNativePaused ? SVG_REC_PLAY_BTN : SVG_REC_PAUSE_BTN,
                  tip: isNativePaused ? "Lanjutkan rekaman layar" : "Jeda rekaman (0% CPU)",
                  onClick: () => void togglePauseScreenRec(),
                },
                {
                  id: "finish",
                  label: "Selesai",
                  tone: "danger",
                  iconHtml: SVG_REC_STOP_BTN,
                  tip: "Hentikan & simpan hasil rekaman",
                  onClick: () => void stopAndSaveScreenRec(),
                },
              ],
        });
      }
    }

    srFolderBtn?.addEventListener("click", async () => {
      try {
        await bridge.rpc("screenRecOpenFolder", lastSavedRecPath ? { filePath: lastSavedRecPath } : {});
      } catch (err) {
        bridge.showToast(`Gagal membuka folder rekaman: ${err}`, "err");
      }
    });

    srPauseBtn?.addEventListener("click", () => {
      void togglePauseScreenRec();
    });

    // =========================================================================
    // OBS STUDIO CONTROLLER: Scenes, Webcam PiP, Live Screen Mirror, Audio Mixer + VU Meter, Snapshot
    // =========================================================================
    const OBS_SCENES_KEY = "aiku_obs_scenes_v1";
    const DEFAULT_OBS_SCENES = [
      { id: "full", name: "Layar Penuh", targetMode: "desktop", webcam: false, camPos: "br", camScale: 0.22, res: "1080", fps: "30" },
      { id: "present", name: "Presentasi + Cam", targetMode: "desktop", webcam: true, camPos: "br", camScale: 0.22, res: "1080", fps: "30" },
      { id: "window", name: "Jendela App", targetMode: "window", webcam: false, camPos: "br", camScale: 0.20, res: "1080", fps: "30" },
      { id: "region", name: "Area 720p", targetMode: "region", webcam: false, camPos: "br", camScale: 0.20, res: "720", fps: "30" },
    ];
    let obsScenes = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem(OBS_SCENES_KEY) || "null");
        if (Array.isArray(saved) && saved.length >= 2) return saved;
      } catch {}
      return [...DEFAULT_OBS_SCENES];
    })();
    let obsActiveSceneId = obsScenes[0]?.id || "full";
    let obsQualityProfile = "balanced"; // "light" | "balanced" | "gaming" | "ultra"
    let obsQualityCqp = 21;
    let obsWebcamEnabled = false;
    let obsWebcamPos = "br";
    let obsWebcamScale = 0.22;
    let obsMicMuted = false;
    let obsMicGainPct = 100;
    let obsDeskMuted = true;
    let obsDeskGainPct = 100;

    const OBS_QUALITY_PROFILES = {
      light: { label: "Ringan", res: "720", fps: "30", bitrate: "3000000", rateControl: "cqp", cqp: 24 },
      balanced: { label: "Seimbang", res: "1080", fps: "30", bitrate: "6000000", rateControl: "cqp", cqp: 21 },
      gaming: { label: "Gaming 60", res: "1080", fps: "60", bitrate: "12000000", rateControl: "cqp", cqp: 20 },
      ultra: { label: "Ultra", res: "0", fps: "60", bitrate: "20000000", rateControl: "cqp", cqp: 18 },
    };

    const obsRateControlSel = document.getElementById("obs-rate-control");
    const obsDisplaySel = document.getElementById("obs-display-select");
    const obsWatermarkInp = document.getElementById("obs-watermark-input");

    function applyObsQualityProfile(profileId, announce = false) {
      const p = OBS_QUALITY_PROFILES[profileId] || OBS_QUALITY_PROFILES.balanced;
      obsQualityProfile = profileId;
      obsQualityCqp = p.cqp;
      if (srResSel) srResSel.value = p.res;
      if (srFpsSel) srFpsSel.value = p.fps;
      if (srBitrateSel) srBitrateSel.value = p.bitrate;
      if (obsRateControlSel) obsRateControlSel.value = p.rateControl;
      document.querySelectorAll("#obs-profile-pills .quiet-seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.obsProf === profileId);
      });
      if (typeof updateObsStageMeta === "function") updateObsStageMeta();
      if (announce) {
        bridge.showToast(
          `Preset ${p.label} aktif`,
          "info",
          `${p.res === "0" ? "Asli" : `${p.res}p`} · ${p.fps} FPS · CQP ${p.cqp} (tajam & hemat CPU)`
        );
      }
    }

    document.getElementById("obs-profile-pills")?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.(".quiet-seg-btn");
      if (!btn?.dataset.obsProf || isNativeRecording) return;
      applyObsQualityProfile(btn.dataset.obsProf, true);
    });

    let obsPreviewWebcamStream = null;
    let obsPreviewScreenStream = null;
    let obsVuCtx = null;
    let obsVuStream = null;
    let obsVuRaf = null;

    const obsScenesListEl = document.getElementById("obs-scenes-list");
    const obsPipBox = document.getElementById("obs-pip-box");
    const obsWebcamVideo = document.getElementById("obs-webcam-video");
    const obsWebcamBtn = document.getElementById("obs-opt-webcam");
    const obsWebcamSel = document.getElementById("obs-webcam-select");
    const obsWebcamPosRow = document.getElementById("obs-webcam-pos-row");
    const obsWebcamScaleSel = document.getElementById("obs-webcam-scale");
    const obsScreenVideo = document.getElementById("obs-screen-video");
    const obsStagePlaceholder = document.getElementById("obs-stage-placeholder");
    const obsBtnLiveMirror = document.getElementById("obs-btn-live-mirror");
    const obsBtnStopMirror = document.getElementById("obs-btn-stop-mirror");
    const obsMicGainEl = document.getElementById("obs-mic-gain");
    const obsMicPctEl = document.getElementById("obs-mic-pct");
    const obsMicMuteBtn = document.getElementById("obs-mic-mute");
    const obsDeskGainEl = document.getElementById("obs-desk-gain");
    const obsDeskPctEl = document.getElementById("obs-desk-pct");
    const obsDeskMuteBtn = document.getElementById("obs-desk-mute");
    const obsDeskAudioSel = document.getElementById("obs-desk-audio");
    const obsVuMicFill = document.getElementById("obs-vu-mic-fill");
    const obsOutputDrawer = document.getElementById("obs-output-drawer");
    const obsOutputBtn = document.getElementById("obs-btn-output-toggle");
    const obsSnapshotBtn = document.getElementById("obs-btn-snapshot");

    function updateObsStageMeta() {
      const scene = obsScenes.find((s) => s.id === obsActiveSceneId);
      const titleEl = document.getElementById("obs-stage-scene-title");
      const subEl = document.getElementById("obs-stage-source-meta");
      const metricsEl = document.getElementById("obs-status-metrics");
      const fmt = (srFormatSel?.value || "mp4").toUpperCase();
      const fps = srFpsSel?.value || "30";
      const resVal = srResSel?.value || "1080";
      const resLabel = resVal === "0" ? "Asli" : `${resVal}p`;
      const rcMode = obsRateControlSel?.value || "cqp";
      const mbps = Math.round((Number(srBitrateSel?.value) || 6000000) / 1000000);
      const rcText = rcMode === "cqp" ? `CQP ${obsQualityCqp}` : `${mbps} Mbps`;
      const modeName =
        srTargetMode === "region"
          ? `Region ${srSelectedRegion.width}×${srSelectedRegion.height}`
          : srTargetMode === "window"
            ? "Window Capture"
            : "Display Capture";
      const camInfo = obsWebcamEnabled ? " + Webcam PiP" : "";

      if (titleEl) titleEl.textContent = `Scene: ${scene?.name || "Layar Penuh"}`;
      if (subEl) subEl.textContent = `${modeName}${camInfo} · ${resLabel} · ${fps} FPS · ${rcText}`;
      if (metricsEl) metricsEl.textContent = `${fmt} · ${resLabel} · ${fps} FPS · ${rcText}`;
    }

    function stopPreviewWebcam() {
      if (obsPreviewWebcamStream) {
        obsPreviewWebcamStream.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        obsPreviewWebcamStream = null;
      }
      if (obsWebcamVideo) obsWebcamVideo.srcObject = null;
    }

    async function startPreviewWebcam() {
      stopPreviewWebcam();
      if (!obsWebcamEnabled || isNativeRecording) return;
      obsPipBox?.classList.remove("hidden");
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        });
        if (!obsWebcamEnabled || isNativeRecording) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        obsPreviewWebcamStream = stream;
        if (obsWebcamVideo) obsWebcamVideo.srcObject = stream;
      } catch {}
    }

    function syncWebcamUi() {
      obsWebcamBtn?.classList.toggle("active", obsWebcamEnabled);
      if (obsWebcamBtn) obsWebcamBtn.textContent = obsWebcamEnabled ? "●" : "○";
      obsWebcamPosRow?.classList.toggle("hidden", !obsWebcamEnabled);
      obsPipBox?.classList.toggle("hidden", !obsWebcamEnabled);
      if (obsPipBox) {
        obsPipBox.className = `obs-pip-box pos-${obsWebcamPos}${obsWebcamEnabled ? "" : " hidden"}`;
        const wPx = obsWebcamScale >= 0.28 ? 104 : obsWebcamScale <= 0.19 ? 66 : 82;
        obsPipBox.style.width = `${wPx}px`;
        obsPipBox.style.height = `${Math.round(wPx * 0.58)}px`;
      }
      document.querySelectorAll("#obs-webcam-pos-row .obs-pos-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.camPos === obsWebcamPos);
      });
      if (obsWebcamEnabled) void startPreviewWebcam();
      else stopPreviewWebcam();
      updateObsStageMeta();
      bridge.trackHitBox(220);
    }

    function stopPreviewScreenMirror() {
      if (obsPreviewScreenStream) {
        obsPreviewScreenStream.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        obsPreviewScreenStream = null;
      }
      if (obsScreenVideo) {
        obsScreenVideo.srcObject = null;
        obsScreenVideo.classList.add("hidden");
      }
      obsStagePlaceholder?.classList.remove("hidden");
      obsBtnStopMirror?.classList.add("hidden");
    }

    async function pickWgcDisplaySource(fps = 30) {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        return null;
      }
      stopPreviewScreenMirror();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: fps, max: 60 },
          cursor: srCursorEnabled ? "always" : "never",
        },
        audio: true,
      });
      obsPreviewScreenStream = stream;
      if (obsScreenVideo) {
        obsScreenVideo.srcObject = stream;
        obsScreenVideo.classList.remove("hidden");
        void obsScreenVideo.play().catch(() => {});
      }
      obsStagePlaceholder?.classList.add("hidden");
      obsBtnStopMirror?.classList.remove("hidden");

      const vTrack = stream.getVideoTracks()[0];
      const hasSysAudio = stream.getAudioTracks().length > 0;
      if (hasSysAudio) {
        obsDeskMuted = false;
        syncAudioMixerUi();
      }
      vTrack?.addEventListener("ended", () => {
        if (isNativeRecording && activeRecEngine === "wgc") {
          void stopAndSaveScreenRec();
        }
        stopPreviewScreenMirror();
      });
      updateObsStageMeta();
      return stream;
    }

    obsBtnLiveMirror?.addEventListener("click", async () => {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        bridge.showToast("WebView tidak mendukung WGC picker. Gunakan mode Area/FFmpeg.", "warn");
        return;
      }
      try {
        const fps = Number(srFpsSel?.value) || 30;
        const stream = await pickWgcDisplaySource(fps);
        if (stream) {
          const label = stream.getVideoTracks()[0]?.label || "Layar / Jendela WGC";
          const audioNote = stream.getAudioTracks().length > 0 ? " + Audio Sistem aktif!" : "";
          bridge.showToast(`Sumber terkunci: ${label.slice(0, 38)}${audioNote}`, "ok");
        }
      } catch {}
    });
    obsBtnStopMirror?.addEventListener("click", stopPreviewScreenMirror);

    obsWebcamBtn?.addEventListener("click", () => {
      if (isNativeRecording) return;
      obsWebcamEnabled = !obsWebcamEnabled;
      syncWebcamUi();
    });
    obsWebcamPosRow?.addEventListener("click", (e) => {
      const b = e.target?.closest?.(".obs-pos-btn");
      if (!b?.dataset.camPos) return;
      obsWebcamPos = b.dataset.camPos;
      syncWebcamUi();
    });
    obsWebcamScaleSel?.addEventListener("change", () => {
      obsWebcamScale = Number.parseFloat(obsWebcamScaleSel.value || "0.22") || 0.22;
      syncWebcamUi();
    });

    function syncAudioMixerUi() {
      const micEffective = obsMicMuted || srAudioSel?.value === "none" ? 0 : obsMicGainPct;
      if (obsMicPctEl) obsMicPctEl.textContent = micEffective === 0 ? "Muted" : `${micEffective}%`;
      if (obsMicMuteBtn) {
        obsMicMuteBtn.classList.toggle("is-muted", micEffective === 0);
        obsMicMuteBtn.textContent = micEffective === 0 ? "🔇" : "🔊";
      }
      if (wgcMicGainNode) {
        wgcMicGainNode.gain.value = micEffective / 100;
      }
      const hasWgcSysAudio = Boolean(obsPreviewScreenStream?.getAudioTracks?.().length);
      const deskEffective =
        obsDeskMuted || (!hasWgcSysAudio && obsDeskAudioSel?.value === "none") ? 0 : obsDeskGainPct;
      if (obsDeskPctEl) obsDeskPctEl.textContent = deskEffective === 0 ? "Off" : `${deskEffective}%`;
      if (obsDeskMuteBtn) {
        obsDeskMuteBtn.classList.toggle("is-muted", deskEffective === 0);
        obsDeskMuteBtn.textContent = deskEffective === 0 ? "🔇" : "🔊";
      }
      if (wgcDeskGainNode) {
        wgcDeskGainNode.gain.value = deskEffective / 100;
      }
    }

    obsMicGainEl?.addEventListener("input", () => {
      obsMicGainPct = Number(obsMicGainEl.value) || 0;
      if (obsMicGainPct > 0) obsMicMuted = false;
      syncAudioMixerUi();
    });
    obsMicMuteBtn?.addEventListener("click", () => {
      obsMicMuted = !obsMicMuted;
      syncAudioMixerUi();
    });
    obsDeskGainEl?.addEventListener("input", () => {
      obsDeskGainPct = Number(obsDeskGainEl.value) || 0;
      if (obsDeskGainPct > 0 && obsDeskAudioSel?.value !== "none") obsDeskMuted = false;
      syncAudioMixerUi();
    });
    obsDeskMuteBtn?.addEventListener("click", () => {
      if (obsDeskAudioSel?.value === "none" && obsDeskAudioSel.options.length > 1) {
        obsDeskAudioSel.selectedIndex = 1;
        obsDeskMuted = false;
      } else {
        obsDeskMuted = !obsDeskMuted;
      }
      syncAudioMixerUi();
    });
    obsDeskAudioSel?.addEventListener("change", () => {
      obsDeskMuted = obsDeskAudioSel.value === "none";
      syncAudioMixerUi();
    });
    srAudioSel?.addEventListener("change", () => {
      obsMicMuted = srAudioSel.value === "none";
      syncAudioMixerUi();
    });
    [srFormatSel, srFpsSel, srResSel, srBitrateSel].forEach((el) => {
      el?.addEventListener("change", updateObsStageMeta);
    });

    function stopLiveMicVuMeter() {
      if (obsVuRaf) {
        cancelAnimationFrame(obsVuRaf);
        obsVuRaf = null;
      }
      if (obsVuStream) {
        obsVuStream.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        obsVuStream = null;
      }
      if (obsVuCtx) {
        try { void obsVuCtx.close(); } catch {}
        obsVuCtx = null;
      }
      if (obsVuMicFill) obsVuMicFill.style.width = "0%";
    }

    async function startLiveMicVuMeter() {
      if (obsVuStream || isNativeRecording || obsMicMuted) return;
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        obsVuStream = stream;
        obsVuCtx = new AudioCtx();
        const src = obsVuCtx.createMediaStreamSource(stream);
        const analyser = obsVuCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        // Throttle VU meter ke ~15 FPS agar pemakaian CPU tetap sangat ringan (<0.1%)
        let lastVuTickMs = 0;
        const tick = (ts) => {
          const paneVisible = document.getElementById("ledge-pane-screen-rec")?.classList.contains("active");
          if (!paneVisible || isNativeRecording || !obsVuStream) {
            stopLiveMicVuMeter();
            return;
          }
          if (ts - lastVuTickMs >= 66) {
            lastVuTickMs = ts;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            const pct = obsMicMuted ? 0 : Math.min(100, Math.round(rms * 320 * (obsMicGainPct / 100)));
            if (obsVuMicFill) obsVuMicFill.style.width = `${pct}%`;
          }
          obsVuRaf = requestAnimationFrame(tick);
        };
        obsVuRaf = requestAnimationFrame(tick);
      } catch {}
    }

    function applyObsScene(scene) {
      if (!scene || isNativeRecording) return;
      obsActiveSceneId = scene.id;
      setCaptureModeUi(scene.targetMode || "desktop");
      obsWebcamEnabled = Boolean(scene.webcam);
      obsWebcamPos = scene.camPos || "br";
      obsWebcamScale = Number(scene.camScale) || 0.22;
      if (obsWebcamScaleSel) obsWebcamScaleSel.value = String(obsWebcamScale);
      if (srResSel && scene.res) srResSel.value = String(scene.res);
      if (srFpsSel && scene.fps) srFpsSel.value = String(scene.fps);
      syncWebcamUi();
      renderObsScenesList();
      updateObsStageMeta();
    }

    function renderObsScenesList() {
      if (!obsScenesListEl) return;
      obsScenesListEl.innerHTML = "";
      obsScenes.forEach((sc) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `obs-scene-item${sc.id === obsActiveSceneId ? " active" : ""}`;
        btn.textContent = sc.name;
        btn.addEventListener("click", () => applyObsScene(sc));
        obsScenesListEl.appendChild(btn);
      });
    }

    document.getElementById("obs-btn-add-scene")?.addEventListener("click", () => {
      const idx = obsScenes.length + 1;
      const newScene = {
        id: `custom_${Date.now()}`,
        name: `Scene #${idx}${obsWebcamEnabled ? " + Cam" : ""}`,
        targetMode: srTargetMode,
        webcam: obsWebcamEnabled,
        camPos: obsWebcamPos,
        camScale: obsWebcamScale,
        res: srResSel?.value || "1080",
        fps: srFpsSel?.value || "30",
      };
      obsScenes.push(newScene);
      obsActiveSceneId = newScene.id;
      try {
        localStorage.setItem(OBS_SCENES_KEY, JSON.stringify(obsScenes.slice(0, 12)));
      } catch {}
      renderObsScenesList();
      updateObsStageMeta();
      bridge.showToast(`Scene "${newScene.name}" disimpan!`, "ok");
    });

    obsOutputBtn?.addEventListener("click", () => {
      const open = obsOutputDrawer?.classList.toggle("hidden") === false;
      obsOutputBtn.classList.toggle("active", open);
      bridge.trackHitBox(260);
    });

    obsSnapshotBtn?.addEventListener("click", async () => {
      obsSnapshotBtn.disabled = true;
      const orig = obsSnapshotBtn.textContent;
      obsSnapshotBtn.textContent = "…";
      try {
        const res = await bridge.rpc("screenRecSnapshot", {
          targetMode: srTargetMode,
          drawMouse: srCursorEnabled,
          ...(srTargetMode === "window" && srTargetSel?.value ? { windowTitle: srTargetSel.value } : {}),
          ...(srTargetMode === "region" ? { region: srSelectedRegion } : {}),
        });
        lastSavedRecPath = res?.filePath || lastSavedRecPath;
        bridge.showToast(`Snapshot PNG tersimpan: ${res?.fileName}`, "ok");
      } catch (err) {
        bridge.showToast(`Snapshot gagal: ${err}`, "err");
      } finally {
        obsSnapshotBtn.disabled = false;
        obsSnapshotBtn.textContent = orig;
      }
    });

    renderObsScenesList();
    syncAudioMixerUi();
    updateObsStageMeta();
    syncVisibilityChipsUi();
    renderStudioScenesBar();
    void selectStudioSceneUi(srActiveSceneId, { syncBackend: false });

    // Hotkey Studio ala OBS saat tab Recorder terbuka (F9 Rekam/Stop, F10 Jeda/Lanjut, F12 Snapshot, Alt+1..9 Pindah Scene)
    document.addEventListener("keydown", (e) => {
      const paneActive = document.getElementById("ledge-pane-screen-rec")?.classList.contains("active");
      if (!paneActive && !isNativeRecording) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "")) return;
      if (e.altKey && !e.ctrlKey && !e.shiftKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (srScenes[idx]) {
          e.preventDefault();
          void selectStudioSceneUi(srScenes[idx].id, { syncBackend: true, announceLive: isNativeRecording });
        }
        return;
      }
      if (e.key === "F9") {
        e.preventDefault();
        srBtn?.click();
      } else if (e.key === "F10" && isNativeRecording) {
        e.preventDefault();
        void togglePauseScreenRec();
      } else if (e.key === "F12") {
        e.preventDefault();
        obsSnapshotBtn?.click();
      }
    });

    obsRateControlSel?.addEventListener("change", updateObsStageMeta);

    function blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = String(reader.result || "");
          const comma = res.indexOf(",");
          resolve(comma >= 0 ? res.slice(comma + 1) : res);
        };
        reader.onerror = () => reject(reader.error || new Error("Gagal membaca chunk rekaman"));
        reader.readAsDataURL(blob);
      });
    }

    function pickBestWgcMimeType() {
      if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
        return "";
      }
      const candidates = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4;codecs=avc1",
        "video/webm;codecs=h264,opus",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ];
      return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    }

    async function startWgcHardwareRecording({ format, fps, height, bitrate, micActive, watermarkText }) {
      let screenStream = obsPreviewScreenStream;
      const liveTrack = screenStream?.getVideoTracks?.()[0];
      if (!screenStream || !liveTrack || liveTrack.readyState !== "live") {
        screenStream = await pickWgcDisplaySource(fps);
        if (!screenStream) return false;
      }

      if (srCountdownEnabled) {
        for (let c = 3; c >= 1; c--) {
          srBtn.textContent = `Mulai ${c}...`;
          if (srStatus) srStatus.textContent = `Bersiap merekam dalam ${c} detik...`;
          await new Promise((r) => setTimeout(r, 900));
        }
      } else {
        srBtn.textContent = "Memulai...";
      }

      if (srStealthEnabled) {
        syncCaptureStealth(true);
      }

      // 1. Siapkan Video Track: Zero-Copy Direct GPU (tanpa PiP/Watermark) ATAU WYSIWYG Canvas Compositor (dengan PiP/Watermark)
      let finalVideoTrack = screenStream.getVideoTracks()[0];
      const needCanvasCompose = Boolean(obsWebcamEnabled || watermarkText);

      if (needCanvasCompose && obsScreenVideo) {
        if (obsWebcamEnabled && !obsPreviewWebcamStream) {
          await startPreviewWebcam();
        }
        const settings = finalVideoTrack.getSettings?.() || {};
        const srcW = settings.width || obsScreenVideo.videoWidth || 1920;
        const srcH = settings.height || obsScreenVideo.videoHeight || 1080;
        const scaleRatio = height > 0 && srcH > height ? height / srcH : 1;
        const outW = Math.max(320, Math.round((srcW * scaleRatio) / 2) * 2);
        const outH = Math.max(180, Math.round((srcH * scaleRatio) / 2) * 2);

        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
        wgcCompositeCanvas = canvas;

        const drawIntervalMs = Math.max(15, Math.floor(1000 / Math.max(15, fps)));
        let lastDraw = 0;
        const renderLoop = (ts) => {
          if (!wgcCompositeCanvas || !ctx) return;
          if (ts - lastDraw >= drawIntervalMs) {
            lastDraw = ts;
            if (obsScreenVideo.readyState >= 2) {
              ctx.drawImage(obsScreenVideo, 0, 0, outW, outH);
            }
            if (obsWebcamEnabled && obsWebcamVideo && obsWebcamVideo.readyState >= 2) {
              const camW = Math.round(outW * Math.min(0.36, Math.max(0.14, obsWebcamScale)));
              const camH = Math.round((camW * (obsWebcamVideo.videoHeight || 360)) / Math.max(1, obsWebcamVideo.videoWidth || 640));
              const pad = Math.round(outW * 0.018);
              const cx = obsWebcamPos === "tl" || obsWebcamPos === "bl" ? pad : outW - camW - pad;
              const cy = obsWebcamPos === "tl" || obsWebcamPos === "tr" ? pad : outH - camH - pad;
              ctx.save();
              ctx.strokeStyle = "rgba(255,255,255,0.45)";
              ctx.lineWidth = 2;
              ctx.drawImage(obsWebcamVideo, cx, cy, camW, camH);
              ctx.strokeRect(cx, cy, camW, camH);
              ctx.restore();
            }
            if (watermarkText) {
              ctx.save();
              ctx.font = `600 ${Math.max(14, Math.round(outH * 0.022))}px "Inter", "Segoe UI", sans-serif`;
              const tw = ctx.measureText(watermarkText).width;
              const bx = 18;
              const by = outH - 36;
              ctx.fillStyle = "rgba(8, 8, 11, 0.58)";
              ctx.fillRect(bx - 8, by - 18, tw + 16, 26);
              ctx.fillStyle = "rgba(244, 244, 245, 0.9)";
              ctx.fillText(watermarkText, bx, by);
              ctx.restore();
            }
          }
          wgcCompositeRaf = requestAnimationFrame(renderLoop);
        };
        wgcCompositeRaf = requestAnimationFrame(renderLoop);
        finalVideoTrack = canvas.captureStream(fps).getVideoTracks()[0];
      }

      // 2. Dual-Track Web Audio Mixer (Audio Sistem WGC + Mikrofon dengan Gain & Mute Live!)
      const finalTracks = [finalVideoTrack];
      const sysAudioTracks = screenStream.getAudioTracks();
      let micStream = null;
      if (micActive && format !== "gif" && navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: srClarityEnabled,
              noiseSuppression: srClarityEnabled,
              autoGainControl: srClarityEnabled,
            },
            video: false,
          });
          wgcMicStream = micStream;
        } catch {}
      }

      const hasSysAudio = sysAudioTracks.length > 0 && format !== "gif";
      const hasMicAudio = Boolean(micStream?.getAudioTracks?.().length) && format !== "gif";

      if (hasSysAudio || hasMicAudio) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx();
          wgcMixAudioCtx = actx;
          const dest = actx.createMediaStreamDestination();

          if (hasSysAudio) {
            const sysSrc = actx.createMediaStreamSource(new MediaStream([sysAudioTracks[0]]));
            const gDesk = actx.createGain();
            gDesk.gain.value = obsDeskMuted ? 0 : obsDeskGainPct / 100;
            wgcDeskGainNode = gDesk;
            sysSrc.connect(gDesk).connect(dest);
          }
          if (hasMicAudio && micStream) {
            const micSrc = actx.createMediaStreamSource(micStream);
            const gMic = actx.createGain();
            gMic.gain.value = obsMicMuted ? 0 : obsMicGainPct / 100;
            wgcMicGainNode = gMic;
            micSrc.connect(gMic).connect(dest);
          }
          const mixedAudioTrack = dest.stream.getAudioTracks()[0];
          if (mixedAudioTrack) finalTracks.push(mixedAudioTrack);
        } else if (hasSysAudio) {
          finalTracks.push(sysAudioTracks[0]);
        } else if (hasMicAudio && micStream) {
          finalTracks.push(micStream.getAudioTracks()[0]);
        }
      }

      const mimeType = pickBestWgcMimeType();
      const targetBits =
        obsQualityProfile === "light"
          ? 4_000_000
          : obsQualityProfile === "ultra"
            ? 20_000_000
            : obsQualityProfile === "gaming"
              ? 14_000_000
              : Math.max(8_000_000, bitrate);

      const startRes = await bridge.rpc("screenRecWgcStart", {
        format,
        mimeType: mimeType || "video/webm",
        fps,
      });
      wgcSessionId = startRes.sessionId;
      wgcChunkQueue = Promise.resolve();

      const combinedStream = new MediaStream(finalTracks);
      const mr = new MediaRecorder(combinedStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: targetBits,
        audioBitsPerSecond: 160_000,
      });
      wgcMediaRecorder = mr;

      mr.ondataavailable = (ev) => {
        if (!ev.data || ev.data.size === 0 || !wgcSessionId) return;
        const sid = wgcSessionId;
        const blob = ev.data;
        wgcChunkQueue = wgcChunkQueue
          .then(async () => {
            const b64 = await blobToBase64(blob);
            const r = await bridge.rpc("screenRecWgcChunk", { sessionId: sid, chunkBase64: b64 });
            if (typeof r?.bytesWritten === "number") {
              recLiveBytes = r.bytesWritten;
            }
          })
          .catch(() => {});
      };

      mr.start(2000);

      activeRecEngine = "wgc";
      isNativeRecording = true;
      isNativePaused = false;
      recActiveFormat = format;
      recActiveEncoderLabel = needCanvasCompose ? "WGC GPU · Compositor" : "WGC GPU · Zero-Copy";
      recBaseElapsedMs = 0;
      recResumedAtMs = Date.now();
      recLiveBytes = 0;
      recStatusTick = 0;

      srBtn.classList.add("is-recording");
      srBtn.textContent = "■ Simpan";
      if (srPauseBtn) {
        srPauseBtn.textContent = "❚❚ Jeda";
        srPauseBtn.classList.remove("hidden");
      }

      renderLiveRecordingHud();
      recTimer = setInterval(() => {
        renderLiveRecordingHud();
      }, 1000);

      const srcTitle = screenStream.getVideoTracks()[0]?.label || "Layar";
      bridge.showToast(`Merekam mulus via WGC GPU (${srcTitle.slice(0, 28)})!`, "ok");
      bridge.setIslandState("idle");
      return true;
    }

    async function executeNativeVideoRecordStart() {
      stopPreviewWebcam();
      stopLiveMicVuMeter();
      saveCurrentControlsIntoActiveScene({ pushPreview: false });
      if (idlePreviewSyncTimer) {
        clearInterval(idlePreviewSyncTimer);
        idlePreviewSyncTimer = null;
      }

      const format = srFormatSel?.value || "mp4";
      const fps = Number(srFpsSel?.value) || 60;
      const height = Number(srResSel?.value ?? 0);
      const bitrate = fps >= 60 ? 16_000_000 : 9_000_000;
      const rawAudio = srAudioSel?.value || "both";
      const audioMode =
        rawAudio === "none"
          ? "none"
          : rawAudio === "system"
            ? "system"
            : rawAudio === "both"
              ? "both"
              : "mic";
      const audioDevice = rawAudio.startsWith("dev:") ? rawAudio.slice(4) : undefined;
      const displayIdx = Number(document.getElementById("obs-display-select")?.value ?? 0) || 0;
      const winTitle = srTargetSel?.value || srLockedWindowTitle || "";
      const winHwnd = srLockedHwnd || srWindowHwndMap.get(winTitle) || 0;
      const zoomMode = srZoomEnabled ? (srZoomModeSel?.value || "auto") : "off";
      const zoomScale = Number.parseFloat(srZoomScaleSel?.value || "2.0") || 2.0;
      const zoomSpeed = srZoomSpeedSel?.value || "balanced";

      if (srBtn) srBtn.disabled = true;
      if (srCountdownEnabled) {
        for (let c = 3; c >= 1; c--) {
          if (srBtn) srBtn.textContent = `Mulai ${c}...`;
          if (srStatus) srStatus.textContent = `Bersiap merekam dalam ${c} detik...`;
          await new Promise((r) => setTimeout(r, 900));
        }
      } else if (srBtn) {
        srBtn.textContent = "Memulai...";
      }

      syncCaptureStealth(srStealthEnabled);

      try {
        const res = await bridge.rpc("screenRecStart", {
          fps,
          height,
          bitrate,
          rateControl: "cqp",
          qualityCqp: 20,
          qualityProfile: fps >= 60 ? "gaming" : "balanced",
          displayIndex: displayIdx,
          audioMode,
          ...(audioDevice ? { audioDevice } : {}),
          voiceClarity: srClarityEnabled,
          drawMouse: srCursorEnabled,
          format,
          encoderPreference: srEncoderPref,
          targetMode: srTargetMode,
          zoomMode,
          zoomScale,
          zoomSpeed,
          activeSceneId: srActiveSceneId,
          openPreview: srPreviewOpen,
          showPreviewInRecord: srShowPreviewInRecord,
          scenes: srScenes,
          ...(srTargetMode === "window" && winTitle ? { windowTitle: winTitle } : {}),
          ...(srTargetMode === "window" && winHwnd > 0 ? { windowHwnd: winHwnd } : {}),
          ...(srTargetMode === "freeform" && srFreeformMaskPath ? { maskPath: srFreeformMaskPath } : {}),
          ...(srTargetMode === "region" || srTargetMode === "freeform" || (srTargetMode === "window" && srSelectedRegion)
            ? { region: srSelectedRegion }
            : {}),
        });
        activeRecEngine = "ffmpeg";

        isNativeRecording = Boolean(res?.recording);
        isNativePaused = false;
        if (typeof res?.previewOpen === "boolean") {
          srPreviewOpen = res.previewOpen;
        }
        lastSavedRecPath = res?.filePath || "";
        recActiveFormat = res?.format || format;
        recActiveEncoderLabel = (res?.encoderLabel || srBestGpuLabel).replace(/\s*\((GPU|HW|x264)\)/i, "");
        recBaseElapsedMs = 0;
        recResumedAtMs = Date.now();
        recLiveBytes = 0;
        recStatusTick = 0;

        if (srBtn) {
          srBtn.classList.add("is-recording");
          srBtn.textContent = "■ Simpan";
        }
        if (srPauseBtn) {
          srPauseBtn.textContent = "Jeda";
          srPauseBtn.classList.remove("hidden");
        }
        if (srZoomLiveBtn) {
          srZoomManualLatched = zoomMode === "always";
          srZoomLiveBtn.textContent = srZoomManualLatched ? "Zoom On" : "Zoom";
          srZoomLiveBtn.classList.toggle("active", srZoomManualLatched);
          srZoomLiveBtn.classList.toggle("hidden", zoomMode === "off");
        }

        renderStudioScenesBar();
        renderLiveRecordingHud();
        recTimer = setInterval(async () => {
          recStatusTick++;
          try {
            const st = await bridge.rpc("screenRecStatus");
            applyBackendStatusSnapshot(st);
          } catch {}
          renderLiveRecordingHud();
        }, 1000);

        const visInfo = srShowIslandInRecord
          ? " • Island Tampil"
          : typeof tauriInvoke === "function"
            ? " • Island Sembunyi"
            : "";
        bridge.showToast(`Merekam ${fps} FPS via ${res?.encoderLabel || "WGC Hardware"}${visInfo}!`, "ok");
        if (!srShowIslandInRecord) {
          bridge.setIslandState("idle");
        }
      } catch (err) {
        isNativeRecording = false;
        isNativePaused = false;
        syncCaptureStealth(false);
        clearRecTimerUi();
        syncPrimaryActionButtonLabel();
        renderStudioScenesBar();
        ensureIdlePreviewSyncLoop();
        if (srStatus) srStatus.textContent = `Gagal merekam: ${err}`;
        bridge.showToast(`Gagal memulai rekaman: ${err}`, "err");
      } finally {
        if (srBtn) srBtn.disabled = false;
      }
    }

    srBtn?.addEventListener("click", async () => {
      if (countdownCancel) return;

      if (isNativeRecording) {
        await stopAndSaveScreenRec();
        return;
      }

      // Mode Snip Screenshot (PNG + Clipboard)
      if (srCaptureKind === "snip") {
        if (srTargetMode === "desktop") {
          if (srBtn) srBtn.disabled = true;
          try {
            if (srStealthEnabled) syncCaptureStealth(true);
            bridge.setIslandState("idle");
            await new Promise((r) => setTimeout(r, 140));
            const dispIdx = Number(document.getElementById("obs-display-select")?.value ?? 0) || 0;
            const snapRes = await bridge.rpc("screenRecSnapshot", {
              targetMode: "desktop",
              displayIndex: dispIdx,
              drawMouse: srCursorEnabled,
            });
            lastSavedRecPath = snapRes?.filePath || lastSavedRecPath;
            bridge.setIslandState("palette");
            bridge.switchTab("screen-rec");
            if (srStatus) srStatus.textContent = `Snip Layar Penuh tersimpan & disalin ke Clipboard: ${snapRes?.fileName}`;
            bridge.showToast(`Snip Layar Penuh tersimpan & disalin ke Clipboard!`, "ok");
            void refreshRecentRecordings();
          } catch (err) {
            bridge.setIslandState("palette");
            bridge.switchTab("screen-rec");
            bridge.showToast(`Gagal mengambil Snip: ${err}`, "err");
          } finally {
            syncCaptureStealth(false);
            if (srBtn) srBtn.disabled = false;
          }
          return;
        }
        await launchInteractiveSnipOverlay({ autoStartAfterPick: false });
        return;
      }

      // Mode Rekam Video: bila mode Freeform belum digambar atau Window belum dipilih, buka Snipping Overlay interaktif dulu!
      if (srTargetMode === "freeform" && !srFreeformMaskPath) {
        await launchInteractiveSnipOverlay({ forceSnipMode: "freeform", autoStartAfterPick: true });
        return;
      }
      if (srTargetMode === "window" && !srLockedHwnd && !(srTargetSel?.value)) {
        await launchInteractiveSnipOverlay({ forceSnipMode: "window", autoStartAfterPick: true });
        return;
      }

      await executeNativeVideoRecordStart();
    });

    setCaptureModeUi("region");
    setCaptureKindUi("video");
    void refreshScreenRecCapabilities();
    void refreshRecentRecordings();

    // -------------------------------------------------------------------------
    // 3. OFFLINE WINDOWS OCR (PASTE CTRL+V / DROP / PICK)
    // -------------------------------------------------------------------------
    const ocrOut = document.getElementById("ocr-output");
    const ocrMeta = document.getElementById("ocr-meta");

    async function processOcrFile(file) {
      if (!file) return;
      if (ocrMeta) ocrMeta.textContent = "Membaca teks gambar secara offline...";
      try {
        const b64 = await fileToBase64(file);
        const res = await bridge.rpc("ocrImage", { imageBase64: b64 });
        if (ocrOut) ocrOut.value = res.text || "";
        if (ocrMeta) {
          ocrMeta.textContent = res.text
            ? `Berhasil membaca ${res.lines} baris teks`
            : "Tidak ada teks yang terdeteksi di gambar ini";
        }
      } catch (err) {
        if (ocrMeta) ocrMeta.textContent = `Gagal OCR: ${err}`;
      }
    }

    document.getElementById("ocr-btn-pick")?.addEventListener("click", () => {
      document.getElementById("ocr-file-input")?.click();
    });
    document.getElementById("ocr-file-input")?.addEventListener("change", (e) => {
      if (e.target.files?.[0]) void processOcrFile(e.target.files[0]);
      e.target.value = "";
    });
    document.getElementById("ocr-dropzone")?.addEventListener("dragover", (e) => e.preventDefault());
    document.getElementById("ocr-dropzone")?.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.dataTransfer?.files?.[0]) void processOcrFile(e.dataTransfer.files[0]);
    });
    document.addEventListener("paste", (e) => {
      const pane = document.getElementById("ledge-pane-ocr");
      if (!pane || !pane.classList.contains("active")) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith("image/"));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (file) void processOcrFile(file);
      }
    });
    document.getElementById("ocr-btn-copy")?.addEventListener("click", async () => {
      if (!ocrOut?.value) return;
      await navigator.clipboard.writeText(ocrOut.value);
      bridge.showToast("Hasil OCR disalin ke clipboard!", "ok");
    });

    // -------------------------------------------------------------------------
    // 4. IMAGE COMPRESSOR & FORMAT CONVERTER (PNG / WEBP / JPG)
    // -------------------------------------------------------------------------
    let loadedImgFile = null;
    let compressedBlob = null;
    const icFormat = document.getElementById("ic-format");
    const icQual = document.getElementById("ic-quality");
    const icQualVal = document.getElementById("ic-qual-val");
    const icStats = document.getElementById("ic-stats");
    const icSaveBtn = document.getElementById("ic-btn-save");

    async function recomputeImageCompression() {
      if (!loadedImgFile) return;
      const mime = icFormat?.value || "image/webp";
      const q = (Number(icQual?.value) || 80) / 100;
      if (icQualVal) icQualVal.textContent = `${Math.round(q * 100)}%`;

      const bmp = await createImageBitmap(loadedImgFile);
      const cvs = document.createElement("canvas");
      cvs.width = bmp.width;
      cvs.height = bmp.height;
      const c2d = cvs.getContext("2d");
      if (mime === "image/jpeg") {
        c2d.fillStyle = "#ffffff";
        c2d.fillRect(0, 0, cvs.width, cvs.height);
      }
      c2d.drawImage(bmp, 0, 0);
      bmp.close?.();

      compressedBlob = await new Promise((res) => cvs.toBlob(res, mime, q));
      if (compressedBlob && icStats) {
        const savedPct = Math.round((1 - compressedBlob.size / loadedImgFile.size) * 100);
        const diffTag = savedPct > 0 ? `hemat ${savedPct}%` : `${Math.abs(savedPct)}% lebih besar`;
        icStats.textContent = `${formatSize(loadedImgFile.size)} → ${formatSize(compressedBlob.size)} (${diffTag})`;
        if (icSaveBtn) icSaveBtn.disabled = false;
      }
    }

    document.getElementById("ic-btn-pick")?.addEventListener("click", () => {
      document.getElementById("ic-file-input")?.click();
    });
    const icDrop = document.getElementById("ic-dropzone");
    icDrop?.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    icDrop?.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.dataTransfer?.files?.[0]) {
        loadedImgFile = e.dataTransfer.files[0];
        void recomputeImageCompression();
      }
    });
    document.getElementById("ic-file-input")?.addEventListener("change", (e) => {
      if (e.target.files?.[0]) {
        loadedImgFile = e.target.files[0];
        void recomputeImageCompression();
      }
      e.target.value = "";
    });
    icFormat?.addEventListener("change", () => void recomputeImageCompression());
    icQual?.addEventListener("input", () => void recomputeImageCompression());
    icSaveBtn?.addEventListener("click", () => {
      if (!compressedBlob || !loadedImgFile) return;
      const mime = icFormat?.value || "image/webp";
      const ext = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp";
      const stem = loadedImgFile.name.replace(/\.[^.]+$/, "");
      triggerDownloadBlob(compressedBlob, `${stem}-aiku.${ext}`);
    });

    // -------------------------------------------------------------------------
    // 5. DOCFORGE PDF — 17-IN-1 LOCAL PDF CONVERTER & EDITOR SUITE
    // -------------------------------------------------------------------------
    const DOCFORGE_TOOLS = [
      // KE PDF
      { id: "jpg_to_pdf", cat: "to-pdf", label: "JPG ke PDF", badge: "JPG", tone: "amber", accept: ".jpg,.jpeg,.png,.webp,image/*", multiple: true, hint: "Pilih 1 atau banyak gambar (JPG/PNG/WEBP)" },
      { id: "word_to_pdf", cat: "to-pdf", label: "Word ke PDF", badge: "W", tone: "blue", accept: ".docx,.doc,.rtf", multiple: false, hint: "Pilih file Word (.docx / .doc)" },
      { id: "ppt_to_pdf", cat: "to-pdf", label: "PPT ke PDF", badge: "P", tone: "coral", accept: ".pptx,.ppt", multiple: false, hint: "Pilih file PowerPoint (.pptx / .ppt)" },
      { id: "excel_to_pdf", cat: "to-pdf", label: "Excel ke PDF", badge: "X", tone: "green", accept: ".xlsx,.xls,.csv", multiple: false, hint: "Pilih file Excel (.xlsx / .xls / .csv)" },
      { id: "html_to_pdf", cat: "to-pdf", label: "HTML ke PDF", badge: "</>", tone: "amber", accept: ".html,.htm", multiple: false, hint: "Pilih file .html atau tempel kode HTML di bawah" },
      // DARI PDF
      { id: "pdf_to_jpg", cat: "from-pdf", label: "PDF ke JPG", badge: "JPG", tone: "amber", accept: ".pdf,application/pdf", multiple: false, hint: "Ubah setiap halaman PDF menjadi gambar JPG (atau .zip)" },
      { id: "pdf_to_word", cat: "from-pdf", label: "PDF ke Word", badge: "W", tone: "blue", accept: ".pdf,application/pdf", multiple: false, hint: "Konversi teks & halaman PDF menjadi dokumen .docx" },
      { id: "pdf_to_ppt", cat: "from-pdf", label: "PDF ke PPT", badge: "P", tone: "coral", accept: ".pdf,application/pdf", multiple: false, hint: "Konversi setiap halaman PDF menjadi slide .pptx" },
      { id: "pdf_to_excel", cat: "from-pdf", label: "PDF ke Excel", badge: "X", tone: "green", accept: ".pdf,application/pdf", multiple: false, hint: "Ekstrak tabel & baris data PDF menjadi .xlsx" },
      { id: "pdf_to_pdfa", cat: "from-pdf", label: "PDF ke PDF/A", badge: "/A", tone: "slate", accept: ".pdf,application/pdf", multiple: false, hint: "Konversi ke standar arsip jangka panjang PDF/A-1b" },
      // OLAH PDF
      { id: "merge", cat: "edit-pdf", label: "Gabung PDF", badge: "+", tone: "red", accept: ".pdf,application/pdf", multiple: true, hint: "Pilih minimal 2 file PDF untuk digabungkan" },
      { id: "split", cat: "edit-pdf", label: "Potong PDF", badge: "✂", tone: "red", accept: ".pdf,application/pdf", multiple: false, hint: "Ambil halaman tertentu (contoh: 1-3, 5)" },
      { id: "compress", cat: "edit-pdf", label: "Kompres PDF", badge: "↓", tone: "green", accept: ".pdf,application/pdf", multiple: false, hint: "Kecilkan ukuran & optimalkan struktur file PDF" },
      { id: "rotate", cat: "edit-pdf", label: "Putar Hal.", badge: "↻", tone: "blue", accept: ".pdf,application/pdf", multiple: false, hint: "Putar semua atau sebagian halaman 90° / 180° / 270°" },
      { id: "watermark", cat: "edit-pdf", label: "Watermark", badge: "W", tone: "slate", accept: ".pdf,application/pdf", multiple: false, hint: "Tambahkan cap watermark transparan di setiap halaman" },
      { id: "page_numbers", cat: "edit-pdf", label: "No. Halaman", badge: "#", tone: "slate", accept: ".pdf,application/pdf", multiple: false, hint: "Tambahkan nomor halaman (1 / N) di bagian bawah" },
      { id: "remove_pages", cat: "edit-pdf", label: "Hapus Hal.", badge: "×", tone: "coral", accept: ".pdf,application/pdf", multiple: false, hint: "Hapus halaman tertentu dari dokumen PDF" },
    ];

    let dfpCat = "to-pdf";
    let dfpActiveTool = DOCFORGE_TOOLS[0];
    let selectedDocForgeFiles = [];

    const dfpCatPills = document.getElementById("dfp-cat-pills");
    const dfpToolGrid = document.getElementById("dfp-tool-grid");
    const dfpActiveName = document.getElementById("dfp-active-name");
    const pdfInfo = document.getElementById("pdf-files-info");
    const dfpDropzone = document.getElementById("dfp-dropzone");
    const pdfFileInput = document.getElementById("pdf-file-input");
    const dfpStatusText = document.getElementById("dfp-status-text");
    const dfpRunBtn = document.getElementById("pdf-btn-run");

    const dfpOptRange = document.getElementById("dfp-opt-range");
    const dfpOptRotate = document.getElementById("dfp-opt-rotate");
    const dfpOptWatermark = document.getElementById("dfp-opt-watermark");
    const dfpOptOrient = document.getElementById("dfp-opt-orient");
    const dfpOptHtml = document.getElementById("dfp-opt-html");

    async function normalizeImageFileToBase64(file) {
      if (file.type === "image/webp" || /\.webp$/i.test(file.name)) {
        const bmp = await createImageBitmap(file);
        const cvs = document.createElement("canvas");
        cvs.width = bmp.width;
        cvs.height = bmp.height;
        const c2d = cvs.getContext("2d");
        c2d.fillStyle = "#ffffff";
        c2d.fillRect(0, 0, cvs.width, cvs.height);
        c2d.drawImage(bmp, 0, 0);
        bmp.close?.();
        return cvs.toDataURL("image/jpeg", 0.92);
      }
      return fileToBase64(file);
    }

    function selectDocForgeTool(tool) {
      dfpActiveTool = tool;
      selectedDocForgeFiles = [];
      if (dfpActiveName) dfpActiveName.textContent = tool.label;
      if (pdfInfo) pdfInfo.textContent = tool.hint;
      if (pdfFileInput) {
        pdfFileInput.accept = tool.accept;
        pdfFileInput.multiple = Boolean(tool.multiple);
      }
      dfpOptRange?.classList.toggle("hidden", !["split", "remove_pages", "rotate"].includes(tool.id));
      dfpOptRotate?.classList.toggle("hidden", tool.id !== "rotate");
      dfpOptWatermark?.classList.toggle("hidden", tool.id !== "watermark");
      dfpOptOrient?.classList.toggle("hidden", tool.id !== "jpg_to_pdf");
      dfpOptHtml?.classList.toggle("hidden", tool.id !== "html_to_pdf");

      const rangeInp = document.getElementById("pdf-range-input");
      if (rangeInp) {
        rangeInp.placeholder =
          tool.id === "remove_pages"
            ? "Nomor halaman yang dihapus (contoh: 2, 4-5)"
            : tool.id === "rotate"
              ? "Halaman yang diputar (kosongkan = semua halaman)"
              : "Rentang halaman yang diambil (contoh: 1-3, 5, 8-10)";
      }

      dfpToolGrid?.querySelectorAll(".dfp-tool-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.toolId === tool.id);
      });
      bridge.trackHitBox(280);
    }

    function renderDocForgeToolsGrid() {
      if (!dfpToolGrid) return;
      const list = DOCFORGE_TOOLS.filter((t) => t.cat === dfpCat);
      dfpToolGrid.innerHTML = "";
      list.forEach((tool) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `dfp-tool-btn${dfpActiveTool?.id === tool.id ? " active" : ""}`;
        btn.dataset.toolId = tool.id;
        btn.dataset.tip = `${tool.label} — ${tool.hint}`;
        btn.innerHTML = `
          <span class="dfp-badge tone-${tool.tone} mono">${tool.badge}</span>
          <span class="dfp-tool-label truncate">${tool.label}</span>
        `;
        btn.addEventListener("click", () => selectDocForgeTool(tool));
        dfpToolGrid.appendChild(btn);
      });
      if (!list.some((t) => t.id === dfpActiveTool?.id) && list[0]) {
        selectDocForgeTool(list[0]);
      }
    }

    dfpCatPills?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.(".ls-pill");
      if (!btn?.dataset.dfpCat) return;
      dfpCat = btn.dataset.dfpCat;
      dfpCatPills.querySelectorAll(".ls-pill").forEach((b) => b.classList.toggle("active", b === btn));
      renderDocForgeToolsGrid();
    });

    function acceptDocForgeFiles(fileList) {
      const arr = Array.from(fileList || []);
      if (arr.length === 0) return;
      selectedDocForgeFiles = dfpActiveTool.multiple ? arr : [arr[0]];
      if (pdfInfo) {
        const totalBytes = selectedDocForgeFiles.reduce((acc, f) => acc + (f.size || 0), 0);
        pdfInfo.textContent = `${selectedDocForgeFiles.length} file (${formatSize(totalBytes)}): ${selectedDocForgeFiles
          .map((f) => f.name)
          .join(", ")}`;
      }
    }

    document.getElementById("pdf-btn-pick")?.addEventListener("click", () => {
      pdfFileInput?.click();
    });
    pdfFileInput?.addEventListener("change", (e) => {
      acceptDocForgeFiles(e.target.files);
      e.target.value = "";
    });
    dfpDropzone?.addEventListener("dragover", (e) => {
      e.preventDefault();
      dfpDropzone.classList.add("drag-over");
    });
    dfpDropzone?.addEventListener("dragleave", () => dfpDropzone.classList.remove("drag-over"));
    dfpDropzone?.addEventListener("drop", (e) => {
      e.preventDefault();
      dfpDropzone.classList.remove("drag-over");
      acceptDocForgeFiles(e.dataTransfer?.files);
    });

    dfpRunBtn?.addEventListener("click", async () => {
      const tool = dfpActiveTool;
      if (!tool) return;
      const htmlContent = (document.getElementById("dfp-html-input")?.value || "").trim();

      if (tool.id === "merge" && selectedDocForgeFiles.length < 2) {
        bridge.showToast("Pilih minimal 2 file PDF untuk digabungkan.", "warn");
        return;
      }
      if (tool.id === "html_to_pdf" && selectedDocForgeFiles.length === 0 && !htmlContent) {
        bridge.showToast("Pilih file .html atau tempel kode HTML dulu.", "warn");
        return;
      }
      if (tool.id !== "html_to_pdf" && selectedDocForgeFiles.length === 0) {
        bridge.showToast(`Pilih file terlebih dahulu (${tool.label}).`, "warn");
        return;
      }

      const rangeSpec = (document.getElementById("pdf-range-input")?.value || "").trim();
      if ((tool.id === "split" || tool.id === "remove_pages") && !rangeSpec) {
        bridge.showToast("Isi nomor / rentang halaman dulu (mis. 1-3, 5).", "warn");
        return;
      }

      dfpRunBtn.disabled = true;
      dfpRunBtn.textContent = "Memproses...";
      if (dfpStatusText) dfpStatusText.textContent = `Menjalankan ${tool.label} secara lokal...`;

      try {
        const filesPayload = await Promise.all(
          selectedDocForgeFiles.map(async (f) => ({
            name: f.name,
            base64: tool.id === "jpg_to_pdf" ? await normalizeImageFileToBase64(f) : await fileToBase64(f),
          }))
        );

        const angle = Number(document.getElementById("dfp-angle-sel")?.value || 90);
        const watermarkText = (document.getElementById("dfp-watermark-input")?.value || "").trim();
        const pageOrientation = document.getElementById("dfp-orient-sel")?.value || "auto";

        const res = await bridge.rpc("docForgePdf", {
          action: tool.id,
          files: filesPayload,
          ...(rangeSpec ? { rangeSpec } : {}),
          ...(tool.id === "rotate" ? { angle } : {}),
          ...(tool.id === "watermark" && watermarkText ? { watermarkText } : {}),
          ...(tool.id === "jpg_to_pdf" ? { pageOrientation } : {}),
          ...(tool.id === "html_to_pdf" && htmlContent ? { htmlContent } : {}),
        });

        const binStr = atob(res.fileBase64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        triggerDownloadBlob(new Blob([bytes], { type: res.mimeType || "application/octet-stream" }), res.fileName);

        if (dfpStatusText) {
          dfpStatusText.textContent = `${res.summary} • ${formatSize(res.outputBytes || bytes.length)}`;
        }
        bridge.showToast(`${res.summary}!`, "ok");
      } catch (err) {
        if (dfpStatusText) dfpStatusText.textContent = `Gagal: ${err}`;
        bridge.showToast(`DocForge gagal: ${err}`, "err");
      } finally {
        dfpRunBtn.disabled = false;
        dfpRunBtn.textContent = "Konversi & Unduh";
      }
    });

    renderDocForgeToolsGrid();
    selectDocForgeTool(DOCFORGE_TOOLS[0]);

    // Expose Smart Drop Hub API agar file yang diseret langsung ke Dynamic Island bisa diproses 1-klik
    window.aikuPowerToolsApi = {
      async runDocForgeInstant(toolId, files, extraOpts = {}) {
        const tool = DOCFORGE_TOOLS.find((t) => t.id === toolId);
        if (!tool) throw new Error(`Alat DocForge "${toolId}" tidak ditemukan.`);
        const arr = Array.from(files || []);
        const filesPayload = await Promise.all(
          arr.map(async (f) => ({
            name: f.name,
            base64: tool.id === "jpg_to_pdf" ? await normalizeImageFileToBase64(f) : await fileToBase64(f),
          }))
        );
        const res = await bridge.rpc("docForgePdf", {
          action: tool.id,
          files: filesPayload,
          ...extraOpts,
        });
        const binStr = atob(res.fileBase64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        triggerDownloadBlob(new Blob([bytes], { type: res.mimeType || "application/octet-stream" }), res.fileName);
        bridge.showToast(`${res.summary}!`, "ok");
        return res;
      },
      openDocForgeWithFiles(toolId, files) {
        const tool = DOCFORGE_TOOLS.find((t) => t.id === toolId) || DOCFORGE_TOOLS[0];
        dfpCat = tool.cat;
        dfpCatPills?.querySelectorAll(".ls-pill").forEach((b) => {
          b.classList.toggle("active", b.dataset.dfpCat === dfpCat);
        });
        renderDocForgeToolsGrid();
        selectDocForgeTool(tool);
        acceptDocForgeFiles(files);
        bridge.setIslandState("palette");
        bridge.switchTab("pdf-tools");
      },
      async openOcrWithFile(file) {
        bridge.setIslandState("palette");
        bridge.switchTab("ocr");
        await processOcrFile(file);
      },
      async openImageCompressorWithFile(file) {
        bridge.setIslandState("palette");
        bridge.switchTab("img-conv");
        loadedImgFile = file;
        await recomputeImageCompression();
      },
      openTranslateWithText(text) {
        bridge.setIslandState("palette");
        bridge.switchTab("translate");
        const inp = document.getElementById("tr-input");
        if (inp) {
          inp.value = String(text || "").slice(0, 2900);
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      },
      openDiffWithTexts(leftText, rightText = "") {
        bridge.setIslandState("palette");
        bridge.switchTab("diff");
        const lEl = document.getElementById("df-left");
        const rEl = document.getElementById("df-right");
        if (lEl) lEl.value = String(leftText || "").slice(0, 12000);
        if (rEl && rightText) rEl.value = String(rightText || "").slice(0, 12000);
        lEl?.dispatchEvent(new Event("input", { bubbles: true }));
      },
    };

    // -------------------------------------------------------------------------
    // 6. QUICK TRANSLATE & PARAPHRASE (REAL-TIME AUTO STREAMING + DUAL COPY)
    // -------------------------------------------------------------------------
    const trInput = document.getElementById("tr-input");
    const trOut = document.getElementById("tr-output");
    const trLang = document.getElementById("tr-lang");
    const trStyle = document.getElementById("tr-style");
    const trSwapBtn = document.getElementById("tr-btn-swap");
    const trCopyInputBtn = document.getElementById("tr-copy-input");
    const trCopyOutputBtn = document.getElementById("tr-copy-output");
    const trLiveBadge = document.getElementById("tr-live-status");
    const trLiveText = document.getElementById("tr-live-text");

    let trDebounceTimer = null;
    let trRequestSeq = 0;

    function setTranslateLiveState(mode, text) {
      if (!trLiveBadge || !trLiveText) return;
      trLiveBadge.classList.remove("busy", "ready");
      if (mode === "busy") trLiveBadge.classList.add("busy");
      if (mode === "ready") trLiveBadge.classList.add("ready");
      trLiveText.textContent = text;
    }

    function cleanTranslateOutput(raw) {
      return String(raw || "")
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .replace(/<think>[\s\S]*$/gi, "")
        .replace(/^["“”]+|["“”]+$/g, "")
        .trimStart();
    }

    async function runRealtimeTranslate() {
      const text = (trInput?.value || "").trim();
      if (!text) {
        trRequestSeq++;
        if (trOut) trOut.value = "";
        setTranslateLiveState("idle", "Live Otomatis");
        return;
      }

      const mySeq = ++trRequestSeq;
      const targetLang = trLang?.value || "en";
      const style = trStyle?.value || "natural";
      let streamedRaw = "";

      setTranslateLiveState("busy", "Menerjemahkan...");

      try {
        if (typeof bridge.rpcStream === "function") {
          const res = await bridge.rpcStream(
            "quickTranslate",
            { text, targetLang, style },
            (chunk) => {
              if (mySeq !== trRequestSeq) return;
              streamedRaw += chunk;
              if (trOut) {
                trOut.value = cleanTranslateOutput(streamedRaw);
              }
            }
          );
          if (mySeq !== trRequestSeq || res?.aborted) return;
          if (trOut) {
            trOut.value = cleanTranslateOutput(res?.result || streamedRaw).trim();
          }
          const metaEl = document.getElementById("tr-engine-meta");
          if (metaEl && res?.meta) {
            const sec = (Math.max(50, res.meta.latencyMs || 200) / 1000).toFixed(1).replace(".", ",");
            metaEl.textContent = `${res.meta.engineLabel} · ${sec} dtk`;
          }
        } else {
          const res = await bridge.rpc("quickTranslate", { text, targetLang, style });
          if (mySeq !== trRequestSeq || res?.aborted) return;
          if (trOut) {
            trOut.value = cleanTranslateOutput(res?.result || "").trim();
          }
        }
        setTranslateLiveState("ready", "Selesai • Live");
      } catch (err) {
        if (mySeq !== trRequestSeq) return;
        setTranslateLiveState("idle", "Live Otomatis");
        bridge.showToast(`Gagal menerjemahkan: ${err}`, "err");
      }
    }

    function scheduleRealtimeTranslate(delayMs = 340) {
      if (trDebounceTimer) clearTimeout(trDebounceTimer);
      const val = (trInput?.value || "").trim();
      if (!val) {
        trRequestSeq++;
        if (trOut) trOut.value = "";
        setTranslateLiveState("idle", "Live Otomatis");
        return;
      }
      setTranslateLiveState("busy", "Mengetik...");
      trDebounceTimer = setTimeout(() => {
        void runRealtimeTranslate();
      }, delayMs);
    }

    trInput?.addEventListener("input", () => {
      const charEl = document.getElementById("tr-char-count");
      if (charEl) charEl.textContent = `${(trInput.value || "").length} / 3000`;
      scheduleRealtimeTranslate(340);
    });
    document.getElementById("tr-speak-output")?.addEventListener("click", () => {
      const val = (trOut?.value || "").trim();
      if (val && typeof window.aikuSpeakText === "function") {
        window.aikuSpeakText(val);
      }
    });
    trInput?.addEventListener("paste", () => scheduleRealtimeTranslate(80));
    trLang?.addEventListener("change", () => scheduleRealtimeTranslate(0));
    trStyle?.addEventListener("change", () => scheduleRealtimeTranslate(0));

    trSwapBtn?.addEventListener("click", () => {
      if (!trLang) return;
      trLang.value = trLang.value === "en" ? "id" : "en";
      const prevOut = (trOut?.value || "").trim();
      if (prevOut && trInput) {
        trInput.value = prevOut;
      }
      scheduleRealtimeTranslate(0);
    });

    function wireTranslateCopyBtn(btnEl, textareaEl, toastMsg) {
      if (!btnEl || !textareaEl) return;
      const copyIconSvg =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      const checkIconSvg =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" width="12" height="12"><polyline points="20 6 9 17 4 12"/></svg>';

      btnEl.addEventListener("click", async () => {
        const val = (textareaEl.value || "").trim();
        if (!val) {
          bridge.showToast("Kotak teks masih kosong.", "info");
          return;
        }
        try {
          await navigator.clipboard.writeText(val);
          bridge.recordClip?.(val);
          btnEl.classList.add("copied");
          btnEl.innerHTML = `${checkIconSvg}<span class="tr-copy-label">Tersalin</span>`;
          bridge.showToast(toastMsg, "ok");
          setTimeout(() => {
            btnEl.classList.remove("copied");
            btnEl.innerHTML = `${copyIconSvg}<span class="tr-copy-label">Salin</span>`;
          }, 1500);
        } catch {
          bridge.showToast("Gagal menyalin teks ke clipboard.", "err");
        }
      });
    }

    wireTranslateCopyBtn(trCopyInputBtn, trInput, "Teks asli disalin ke clipboard!");
    wireTranslateCopyBtn(trCopyOutputBtn, trOut, "Hasil terjemahan disalin ke clipboard!");

    // -------------------------------------------------------------------------
    // 7. SMART CONVERTER + PASSWORD & UUID GENERATOR
    // -------------------------------------------------------------------------
    const cvInput = document.getElementById("cv-input");
    const cvResult = document.getElementById("cv-result");

    function evalSmartConverter(raw) {
      const s = raw.trim().toLowerCase();
      if (!s) return "Ketik ekspresi di atas untuk hasil instan";

      // px <-> rem
      let m = s.match(/^([\d.]+)\s*px(?:\s+(?:to|ke|in)\s+rem)?$/);
      if (m) return `${(Number(m[1]) / 16).toFixed(4).replace(/\.?0+$/, "")}rem (basis 16px)`;
      m = s.match(/^([\d.]+)\s*rem(?:\s+(?:to|ke|in)\s+px)?$/);
      if (m) return `${(Number(m[1]) * 16).toFixed(2).replace(/\.?0+$/, "")}px`;

      // Data sizes
      const dataUnits = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 };
      m = s.match(/^([\d.]+)\s*(b|kb|mb|gb|tb)\s+(?:to|ke|in)\s+(b|kb|mb|gb|tb)$/);
      if (m) {
        const val = (Number(m[1]) * dataUnits[m[2]]) / dataUnits[m[3]];
        return `${val.toFixed(4).replace(/\.?0+$/, "")} ${m[3].toUpperCase()}`;
      }

      // Temp C <-> F
      m = s.match(/^(-?[\d.]+)\s*c\s+(?:to|ke|in)\s+f$/);
      if (m) return `${((Number(m[1]) * 9) / 5 + 32).toFixed(2)} °F`;
      m = s.match(/^(-?[\d.]+)\s*f\s+(?:to|ke|in)\s+c$/);
      if (m) return `${(((Number(m[1]) - 32) * 5) / 9).toFixed(2)} °C`;

      // Length km/m/cm <-> mi/ft/in
      const lenM = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 };
      m = s.match(/^([\d.]+)\s*(mm|cm|m|km|in|ft|mi)\s+(?:to|ke|in)\s+(mm|cm|m|km|in|ft|mi)$/);
      if (m) {
        const val = (Number(m[1]) * lenM[m[2]]) / lenM[m[3]];
        return `${val.toFixed(4).replace(/\.?0+$/, "")} ${m[3]}`;
      }

      // Percentage e.g. "25% of 350000" or safe arithmetic
      const pctOf = s.match(/^([\d.]+)%\s*(?:of|dari|\*)\s*([\d.]+)$/);
      if (pctOf) {
        const v = (Number(pctOf[1]) / 100) * Number(pctOf[2]);
        return v.toLocaleString("id-ID");
      }

      if (/^[\d+\-*/().%\s]+$/.test(s)) {
        try {
          const normalized = s.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");
          const val = Function(`"use strict"; return (${normalized});`)();
          if (typeof val === "number" && Number.isFinite(val)) {
            return val.toLocaleString("id-ID", { maximumFractionDigits: 6 });
          }
        } catch {}
      }

      return "Format contoh: 24px to rem • 1500 mb to gb • 100 f to c • 15% * 250000";
    }

    cvInput?.addEventListener("input", () => {
      if (cvResult) cvResult.textContent = evalSmartConverter(cvInput.value);
    });
    document.querySelectorAll(".cv-preset-card[data-cv-expr]").forEach((card) => {
      card.addEventListener("click", () => {
        const expr = card.getAttribute("data-cv-expr") || "";
        if (cvInput) cvInput.value = expr;
        if (cvResult) cvResult.textContent = evalSmartConverter(expr);
      });
    });
    cvResult?.addEventListener("click", async () => {
      if (!cvResult.textContent) return;
      await navigator.clipboard.writeText(cvResult.textContent);
      bridge.showToast("Hasil disalin!", "ok");
    });

    function genSecurePass(len) {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=";
      const arr = new Uint32Array(len);
      crypto.getRandomValues(arr);
      return Array.from(arr, (x) => chars[x % chars.length]).join("");
    }

    document.getElementById("cv-btn-pass16")?.addEventListener("click", async () => {
      const p = genSecurePass(16);
      if (cvResult) cvResult.textContent = p;
      await navigator.clipboard.writeText(p);
      bridge.showToast("Password 16 karakter disalin!", "ok");
    });
    document.getElementById("cv-btn-pass24")?.addEventListener("click", async () => {
      const p = genSecurePass(24);
      if (cvResult) cvResult.textContent = p;
      await navigator.clipboard.writeText(p);
      bridge.showToast("Password 24 karakter disalin!", "ok");
    });
    document.getElementById("cv-btn-uuid")?.addEventListener("click", async () => {
      const u = crypto.randomUUID();
      if (cvResult) cvResult.textContent = u;
      await navigator.clipboard.writeText(u);
      bridge.showToast("UUID v4 disalin!", "ok");
    });

    // -------------------------------------------------------------------------
    // 8. DEV PORT & PROCESS MANAGER
    // -------------------------------------------------------------------------
    let cachedPorts = [];
    const dpList = document.getElementById("dp-list");
    const dpFilter = document.getElementById("dp-filter");

    function renderDrawerMiniPorts() {
      const miniEl = document.getElementById("af-ports-mini");
      if (!miniEl) return;
      miniEl.innerHTML = "";
      if (!cachedPorts || cachedPorts.length === 0) {
        miniEl.innerHTML = `<div style="color:#63636e;font-size:10px;padding:3px 2px">Tidak ada port dev aktif</div>`;
        return;
      }
      cachedPorts.slice(0, 3).forEach((p) => {
        const r = document.createElement("div");
        r.className = "af-port-row";
        r.innerHTML = `
          <span class="af-port-num">:${p.port}</span>
          <span class="af-port-proc">${p.processName} · pid ${p.pid}</span>
          <button type="button" class="af-port-kill mono">Kill</button>
        `;
        r.querySelector(".af-port-kill")?.addEventListener("click", async () => {
          try {
            const res = await bridge.rpc("killDevPort", { pid: p.pid });
            bridge.showToast(res.message, "ok");
            void refreshPorts();
          } catch (err) {
            bridge.showToast(`Gagal: ${err}`, "err");
          }
        });
        miniEl.appendChild(r);
      });
    }

    function renderPorts() {
      renderDrawerMiniPorts();
      const footEl = document.getElementById("dp-footer-meta");
      if (footEl) {
        const now = new Date();
        const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        footEl.textContent = `${cachedPorts.length} port aktif · TCP · 127.0.0.1 · Diperbarui ${hhmm}`;
      }
      if (!dpList) return;
      const q = (dpFilter?.value || "").trim().toLowerCase();
      const filtered = cachedPorts.filter(
        (p) => !q || String(p.port).includes(q) || p.processName.toLowerCase().includes(q)
      );
      dpList.innerHTML = "";
      if (filtered.length === 0) {
        dpList.innerHTML = `<div class="lc-item-row"><span class="lc-item-text" style="color:#71717a">Tidak ada port yang cocok.</span></div>`;
        return;
      }
      filtered.forEach((p) => {
        const row = document.createElement("div");
        row.className = "dp-row-grid mono";
        row.innerHTML = `
          <strong style="color:#ffffff">:${p.port}</strong>
          <span class="truncate" style="color:#e4e4e7">${p.processName}</span>
          <span style="color:#8e8e93">PID ${p.pid}</span>
          <button type="button" class="dp-kill-btn mono">KILL</button>
        `;
        row.querySelector(".dp-kill-btn")?.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          try {
            const res = await bridge.rpc("killDevPort", { pid: p.pid });
            bridge.showToast(res.message, "ok");
            void refreshPorts();
          } catch (err) {
            bridge.showToast(`Gagal menghentikan port: ${err}`, "err");
          }
        });
        dpList.appendChild(row);
      });
    }

    async function refreshPorts() {
      if (dpList) dpList.innerHTML = `<div class="lc-item-row"><span class="lc-item-text">Memindai port aktif...</span></div>`;
      try {
        const res = await bridge.rpc("listDevPorts");
        cachedPorts = res.ports || [];
        renderPorts();
        bridge.trackHitBox(260);
      } catch {}
    }

    dpFilter?.addEventListener("input", renderPorts);
    document.getElementById("dp-btn-refresh")?.addEventListener("click", () => void refreshPorts());

    // -------------------------------------------------------------------------
    // 9. NETWORK PING, LOCAL IP & WI-FI DIAGNOSTICS
    // -------------------------------------------------------------------------
    async function runNetDiag() {
      const cfEl = document.getElementById("nd-cf");
      const ggEl = document.getElementById("nd-gg");
      const stEl = document.getElementById("nd-status");
      if (cfEl) cfEl.textContent = "...";
      if (ggEl) ggEl.textContent = "...";
      try {
        const d = await bridge.rpc("netDiagnostics");
        if (cfEl) cfEl.textContent = d.cloudflareMs !== null ? `${d.cloudflareMs} ms` : "Timeout";
        if (ggEl) ggEl.textContent = d.googleMs !== null ? `${d.googleMs} ms` : "Timeout";
        if (stEl) stEl.textContent = `${d.status} (±${d.jitterMs}ms)`;
        const ssidEl = document.getElementById("nd-ssid");
        const ipEl = document.getElementById("nd-ip");
        const dnsEl = document.getElementById("nd-dns");
        if (ssidEl) ssidEl.textContent = d.ssid;
        if (ipEl) ipEl.textContent = d.localIpv4;
        if (dnsEl) dnsEl.textContent = (d.dnsServers || []).join(", ") || "-";
      } catch {}
    }
    document.getElementById("nd-btn-run")?.addEventListener("click", () => void runNetDiag());

    // -------------------------------------------------------------------------
    // 10. DIFF CHECKER (INLINE LINE-BY-LINE LCS DIFF)
    // -------------------------------------------------------------------------
    const dfLeft = document.getElementById("df-left");
    const dfRight = document.getElementById("df-right");
    const dfOut = document.getElementById("df-output");

    function computeLineDiff() {
      if (!dfOut) return;
      const a = (dfLeft?.value || "").split("\n");
      const b = (dfRight?.value || "").split("\n");
      if (!dfLeft?.value && !dfRight?.value) {
        dfOut.textContent = "Ketik atau tempel dua potongan teks di atas untuk melihat perbedaan baris.";
        return;
      }

      const maxLines = 120;
      const aSlice = a.slice(0, maxLines);
      const bSlice = b.slice(0, maxLines);
      const html = [];
      let i = 0;
      let j = 0;

      while (i < aSlice.length || j < bSlice.length) {
        const la = aSlice[i];
        const lb = bSlice[j];
        const escLine = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

        if (i < aSlice.length && j < bSlice.length && la === lb) {
          html.push(`<div style="color:#787886">  ${escLine(la)}</div>`);
          i++;
          j++;
        } else if (j < bSlice.length && (i >= aSlice.length || aSlice[i + 1] === lb)) {
          if (i < aSlice.length) {
            html.push(`<div class="df-del">− ${escLine(la)}</div>`);
            i++;
          } else {
            html.push(`<div class="df-add">+ ${escLine(lb)}</div>`);
            j++;
          }
        } else if (i < aSlice.length && j < bSlice.length && bSlice[j + 1] === la) {
          html.push(`<div class="df-add">+ ${escLine(lb)}</div>`);
          j++;
        } else {
          if (i < aSlice.length) {
            html.push(`<div class="df-del">− ${escLine(la)}</div>`);
            i++;
          }
          if (j < bSlice.length) {
            html.push(`<div class="df-add">+ ${escLine(lb)}</div>`);
            j++;
          }
        }
      }
      let addCount = 0;
      let delCount = 0;
      html.forEach((h) => {
        if (h.includes('class="df-add"')) addCount++;
        if (h.includes('class="df-del"')) delCount++;
      });
      const statBadge = document.getElementById("df-stat-badge");
      if (statBadge) statBadge.textContent = `+${addCount} · −${delCount}`;
      dfOut.innerHTML = html.join("");
    }

    dfLeft?.addEventListener("input", computeLineDiff);
    dfRight?.addEventListener("input", computeLineDiff);

    // -------------------------------------------------------------------------
    // 11. INLINE KNOWLEDGE GRAPH CANVAS (Sheet 03 - 18 Dev Toolkit)
    // -------------------------------------------------------------------------
    document.getElementById("dt-btn-widget")?.addEventListener("click", () => {
      document.getElementById("btn-palette-graph")?.click();
    });

    async function renderInlineDevToolkitGraph() {
      const cvs = document.getElementById("dt-graph-canvas");
      const metaEl = document.getElementById("dt-graph-meta");
      if (!cvs) return;
      const ctx = cvs.getContext("2d");
      if (!ctx) return;

      let nodes = [];
      let edges = [];
      try {
        const snap = await bridge.rpc("getMemoryGraph");
        if (Array.isArray(snap?.nodes) && snap.nodes.length > 0) {
          nodes = snap.nodes.slice(0, 12);
          edges = Array.isArray(snap.edges) ? snap.edges : [];
        }
      } catch {}

      if (nodes.length === 0) {
        nodes = [
          { id: "hub", label: "aiku", isHub: true },
          { id: "n1", label: "Qwen3 Lokal" },
          { id: "n2", label: "Multi-API Pool" },
          { id: "n3", label: "Files" },
          { id: "n4", label: "Notes" },
        ];
        edges = [
          { source: "hub", target: "n1" },
          { source: "hub", target: "n2" },
          { source: "hub", target: "n3" },
          { source: "hub", target: "n4" },
          { source: "n1", target: "n2" },
        ];
      }

      if (metaEl) {
        metaEl.textContent = `aiku · Multi-AI · Files · ${nodes.length} node lokal`;
      }

      const dpr = window.devicePixelRatio || 1;
      const w = cvs.clientWidth || 620;
      const h = cvs.clientHeight || 92;
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.48;
      const cy = h * 0.54;
      const posMap = new Map();

      nodes.forEach((n, idx) => {
        if (idx === 0) {
          posMap.set(n.id, { x: cx, y: cy, r: 5.5, label: n.label || "aiku", hub: true });
        } else {
          const angle = ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2 - 0.35;
          const rx = Math.min(w * 0.39, 95 + ((idx % 3) * 58));
          const ry = h * 0.33;
          posMap.set(n.id, {
            x: cx + Math.cos(angle) * rx,
            y: cy + Math.sin(angle) * ry,
            r: 3.6,
            label: String(n.label || "").slice(0, 16),
            hub: false,
          });
        }
      });

      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      edges.forEach((e) => {
        const a = posMap.get(e.source);
        const b = posMap.get(e.target);
        if (!a || !b) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });

      ctx.font = '500 10px "Inter", "Segoe UI", sans-serif';
      posMap.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        if (p.hub) {
          ctx.fillStyle = "#f4f4f5";
          ctx.fill();
        } else {
          ctx.fillStyle = "#14141b";
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.45)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.fillStyle = p.hub ? "#f4f4f5" : "#8e8e93";
        ctx.fillText(p.label, p.x + p.r + 5, p.y + 3);
      });
    }

    // Auto-load live data when subtool opens
    window.aikuOnSubtoolOpened = (tabId) => {
      if (tabId !== "screen-rec") {
        stopLiveMicVuMeter();
        stopPreviewWebcam();
      }
      if (tabId === "ports") void refreshPorts();
      else if (tabId === "net-diag" || tabId === "diff") {
        void runNetDiag();
        void renderInlineDevToolkitGraph();
      } else if (tabId === "screen-rec") {
        void refreshScreenRecCapabilities();
        void refreshRecentRecordings();
      } else if (tabId === "all-features") {
        renderDrawer();
        void refreshPorts();
      }
    };
  }

  window.initAikuPowerTools = initAikuPowerTools;
})();
