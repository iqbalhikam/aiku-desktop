/* ============================================================================
   aiku — Vertical App Drawer ("Semua Fitur") + 100% Local Power Tools Engine
   Includes: Screen Recorder Pro (FPS/Res/Bitrate/Audio), Offline OCR,
   Image Compressor/Converter, Local PDF Merger/Splitter, Quick Translate,
   Smart Converter + Password/UUID, Dev Port Killer, Network Ping, Diff Checker
   ============================================================================ */

(function () {
  const NAV_PIN_STORAGE_KEY = "aiku_navbar_pins_v1";
  const DEFAULT_NAV_PINS = ["home", "timer", "clipboard"];
  const MAX_NAV_TOTAL = 8; // 2 ikon tetap (aiku + Semua Fitur) + maksimal 6 pin kustom = 8
  const MAX_CUSTOM_PINS = MAX_NAV_TOTAL - 2;

  const AI_NAV_SVG =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.5 11.2a3.8 3.8 0 1 0 0 5.6v-5.6ZM13.5 14v3.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /><path d="M16.9 10.6a5.4 5.4 0 0 1 0 6.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><path d="M19.5 8.4a8.4 8.4 0 0 1 0 11.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.6" /></svg>';
  const ALL_FEATURES_NAV_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" opacity="0.65" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" opacity="0.65" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></svg>';

  const DRAWER_CATALOG = [
    {
      category: "Inti & Kontrol",
      items: [
        {
          id: "home",
          title: "Home",
          desc: "Media player, kontrol cepat, kecerahan & volume sistem",
          keywords: "home media volume brightness kontrol cepat",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5"/></svg>',
        },
        {
          id: "timer",
          title: "Timer & Fokus",
          desc: "Pomodoro & countdown melingkar langsung di Dynamic Island",
          keywords: "timer fokus pomodoro countdown jam",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg>',
        },
        {
          id: "clipboard",
          title: "Clipboard Manager",
          desc: "Riwayat copy-paste instan dengan pencarian & fitur Pin",
          keywords: "clipboard copy paste salin riwayat",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1.2"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
        },
        {
          id: "ledge-settings",
          title: "Tema & Pengaturan",
          desc: "Ganti tema (Mono / Ledge / Ice / Rose), ukuran notch, Voice Studio & SKILL.md",
          keywords: "settings pengaturan tema warna ukuran voice skill",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><circle cx="15" cy="17" r="2.2" fill="currentColor"/></svg>',
        },
      ],
    },
    {
      category: "Media & Dokumen",
      items: [
        {
          id: "screen-rec",
          title: "Screen Recorder Studio Pro",
          desc: "Rekam layar, area kustom & jendela via GPU (AMF/NVENC) + Pause/Resume, GIF & Stealth aiKu",
          keywords: "rekam layar screen recorder video gif gpu pause area stealth",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="5" width="14" height="14" rx="2.5"/><polygon points="22 7 16 12 22 17 22 7"/></svg>',
        },
        {
          id: "ocr",
          title: "OCR Gambar & Screenshot Offline",
          desc: "Paste screenshot (Ctrl+V) atau drop gambar untuk ekstrak teks tanpa internet",
          keywords: "ocr teks gambar screenshot ekstrak baca",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
        },
        {
          id: "img-conv",
          title: "Image Compressor & Converter",
          desc: "Kompres ukuran foto hingga 80% lebih ringan & konversi PNG / WEBP / JPG",
          keywords: "kompres gambar foto convert webp png jpg ukuran",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
        },
        {
          id: "pdf-tools",
          title: "DocForge PDF",
          desc: "Konversi JPG/Word/PPT/Excel/HTML ↔ PDF, PDF/A, Gabung, Potong, Kompres, Putar & Watermark lokal",
          keywords: "docforge pdf word docx excel xlsx powerpoint pptx jpg html pdfa gabung merge potong split kompres watermark putar",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6"/></svg>',
        },
        {
          id: "tray",
          title: "File Tray (Rak Simpan Cepat)",
          desc: "Tarik & simpan sementara file kerja penting agar gampang diakses",
          keywords: "file tray rak drop shelf simpan",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
        },
      ],
    },
    {
      category: "AI, Catatan & Produktivitas",
      items: [
        {
          id: "translate",
          title: "Quick Translate & Paraphrase",
          desc: "Terjemah Indo ↔ Inggris & perhalus kalimat (Formal, Santai, Ringkas) via Qwen3",
          keywords: "translate terjemah inggris indonesia formal paraphrase",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg>',
        },
        {
          id: "converter",
          title: "Smart Converter, Password & UUID",
          desc: "Konversi satuan instan (px/rem, MB/GB, suhu) + generator Password aman & UUID v4",
          keywords: "converter konversi kalkulator password uuid px rem suhu",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="16" x2="12" y2="16"/></svg>',
        },
        {
          id: "notes",
          title: "Scratchpad Notes",
          desc: "Catatan cepat bebas gangguan yang tersimpan otomatis saat mengetik",
          keywords: "notes catatan scratchpad memo tulis",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        },
        {
          id: "calendar",
          title: "Kalender & Jam",
          desc: "Lihat tanggal hari ini, minggu ke-berapa, dan kalender bulanan interaktif",
          keywords: "kalender calendar tanggal jam jadwal",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
        },
      ],
    },
    {
      category: "Developer, Jaringan & Sistem",
      items: [
        {
          id: "ports",
          title: "Dev Port & Process Manager",
          desc: "Pantau port lokal yang aktif (3000, 5173, 8080) & matikan proses nyangkut 1-klik",
          keywords: "port process kill localhost 3000 5173 8080 node pid",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
        },
        {
          id: "net-diag",
          title: "Network Ping, IP Lokal & Wi-Fi",
          desc: "Cek kualitas ping (ms), jitter, nama Wi-Fi, IPv4 lokal, & server DNS",
          keywords: "network ping wifi ip internet dns latency rto",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>',
        },
        {
          id: "diff",
          title: "Diff Checker (Bandingkan Kode / Teks)",
          desc: "Bandingkan dua versi teks atau kode untuk melihat baris yang ditambah & dihapus",
          keywords: "diff bandingkan compare kode teks perbedaan",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3v18M3 8h6M6 5v6M15 16h6"/></svg>',
        },
        {
          id: "monitor",
          title: "System Monitor (CPU, RAM & Disk)",
          desc: "Grafik live penggunaan CPU, Memory, kecepatan Network, baterai & disk C:",
          keywords: "system monitor cpu ram memory baterai disk",
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
        },
        {
          id: "action:graph-widget",
          title: "Knowledge Graph Widget",
          desc: "Buka/tutup widget peta pengetahuan lintas-AI (Lokal, Antigravity & Gemini)",
          keywords: "graph widget node peta ai",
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

      const makeNavBtn = (tabId, svg, tip) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ledge-nav-btn";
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

      DRAWER_CATALOG.forEach((sec) => {
        const matched = sec.items.filter(
          (it) =>
            !q ||
            it.title.toLowerCase().includes(q) ||
            it.desc.toLowerCase().includes(q) ||
            it.keywords.includes(q)
        );
        if (matched.length === 0) return;

        const secEl = document.createElement("div");
        secEl.className = "af-section";
        secEl.innerHTML = `<div class="af-sec-title">${sec.category}</div>`;

        const gridEl = document.createElement("div");
        gridEl.className = "af-icon-grid";

        matched.forEach((it) => {
          const isPinned = pinnedNavIds.includes(it.id);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `af-icon-tile${isPinned ? " is-pinned" : ""}`;
          btn.dataset.tip = `${it.title} — ${it.desc}`;
          btn.setAttribute("aria-label", it.title);
          btn.innerHTML = `${it.svg}${isPinned ? '<span class="af-pin-dot" aria-hidden="true"></span>' : ""}`;

          btn.addEventListener("mouseenter", () => {
            const suffix = pinEditMode
              ? isPinned
                ? " (Klik untuk lepas dari navbar)"
                : " (Klik untuk pin ke navbar)"
              : isPinned
                ? " • Terpasang di Navbar"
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

      resetHoverPreview();
    }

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
    // 2. SCREEN RECORDER STUDIO PRO (GPU ENCODING, PAUSE/RESUME, REGION, GIF, STEALTH)
    // -------------------------------------------------------------------------
    const tauriInvoke = window.__TAURI__?.core?.invoke;
    let srTargetMode = "desktop"; // "desktop" | "region" | "window"
    let srEncoderPref = "auto"; // "auto" | "cpu"
    let srBestGpuLabel = "Auto GPU";
    let srHasHardwareGpu = false;
    let srSelectedRegion = { x: 120, y: 90, width: 1280, height: 720 };
    let srStealthEnabled = true;
    let srCursorEnabled = true;
    let srClarityEnabled = true;
    let srCountdownEnabled = false;
    let srLibraryOpen = false;

    let isNativeRecording = false;
    let isNativePaused = false;
    let isStoppingRec = false;
    let lastSavedRecPath = "";
    let recBaseElapsedMs = 0;
    let recResumedAtMs = 0;
    let recLiveBytes = 0;
    let recActiveEncoderLabel = "";
    let recActiveFormat = "mp4";
    let recTimer = null;
    let recStatusTick = 0;
    let countdownCancel = false;

    const srModePills = document.getElementById("sr-mode-pills");
    const srRegionBar = document.getElementById("sr-region-bar");
    const srRegionLabel = document.getElementById("sr-region-label");
    const srPickRegionBtn = document.getElementById("sr-btn-pick-region");
    const srWindowBar = document.getElementById("sr-window-bar");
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
    const srOptCursor = document.getElementById("sr-opt-cursor");
    const srOptClarity = document.getElementById("sr-opt-clarity");
    const srOptCountdown = document.getElementById("sr-opt-countdown");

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

    function updateRegionLabelUi() {
      if (!srRegionLabel) return;
      srRegionLabel.textContent = `${srSelectedRegion.width} × ${srSelectedRegion.height} px @ (${srSelectedRegion.x}, ${srSelectedRegion.y})`;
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
    }

    function syncCaptureStealth(enabled) {
      if (typeof tauriInvoke === "function") {
        void tauriInvoke("set_capture_stealth", { enabled: Boolean(enabled) }).catch(() => {});
      }
    }

    function syncHwBadgeUi() {
      if (!srHwBadge || !srHwLabel) return;
      const useGpu = srEncoderPref !== "cpu" && srHasHardwareGpu;
      srHwBadge.classList.toggle("gpu-on", useGpu);
      srHwLabel.textContent = srEncoderPref === "cpu" ? "CPU x264" : srBestGpuLabel;
    }

    function setCaptureModeUi(nextMode) {
      srTargetMode = nextMode;
      srModePills?.querySelectorAll(".ls-pill").forEach((b) => {
        b.classList.toggle("active", b.dataset.srMode === nextMode);
      });
      srRegionBar?.classList.toggle("hidden", nextMode !== "region");
      srWindowBar?.classList.toggle("hidden", nextMode !== "window");
      if (srResSel) {
        srResSel.disabled = nextMode === "region";
      }
      if (nextMode === "window") {
        void refreshRecordableWindows();
      }
      bridge.trackHitBox(280);
    }

    srModePills?.addEventListener("click", (e) => {
      const btn = e.target?.closest?.(".ls-pill");
      if (!btn?.dataset.srMode || isNativeRecording) return;
      setCaptureModeUi(btn.dataset.srMode);
    });

    srHwBadge?.addEventListener("click", () => {
      if (isNativeRecording) return;
      srEncoderPref = srEncoderPref === "auto" ? "cpu" : "auto";
      syncHwBadgeUi();
      bridge.showToast(
        srEncoderPref === "auto"
          ? `Akselerasi Hardware diaktifkan (${srBestGpuLabel}).`
          : "Encoder dikunci ke CPU UltraFast (x264).",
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

    srPickRegionBtn?.addEventListener("click", async () => {
      if (isNativeRecording) return;
      if (typeof tauriInvoke === "function") {
        try {
          const picked = await tauriInvoke("pick_screen_region");
          if (picked && typeof picked.width === "number" && typeof picked.height === "number") {
            srSelectedRegion = picked;
            updateRegionLabelUi();
            bridge.showToast(`Area ${picked.width}×${picked.height} px berhasil dikunci!`, "ok");
          }
        } catch (err) {
          bridge.showToast(`Gagal membuka pemilih area: ${err}`, "err");
        }
      } else {
        // Fallback interaktif untuk mode web preview
        applyCenteredRegionPreset(1280, 720);
        bridge.showToast("Mode Web: Preset area tengah 1280×720 dipilih (gunakan aplikasi Tauri untuk crosshair bebas).", "info");
      }
    });

    srFormatSel?.addEventListener("change", () => {
      const fmt = srFormatSel.value;
      if (fmt === "gif") {
        if (srFpsSel && Number(srFpsSel.value) > 24) srFpsSel.value = "15";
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

    wireToggleChip(
      srOptStealth,
      () => srStealthEnabled,
      (v) => {
        srStealthEnabled = v;
      },
      (v) => {
        if (isNativeRecording) syncCaptureStealth(v);
      }
    );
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

    async function refreshScreenRecCapabilities() {
      try {
        const caps = await bridge.rpc("screenRecCapabilities");
        if (caps?.bestEncoder) {
          srHasHardwareGpu = Boolean(caps.bestEncoder.isHardware);
          srBestGpuLabel = caps.bestEncoder.label.replace(/\s*\((GPU|HW)\)/i, "");
          syncHwBadgeUi();
        }
        if (srAudioSel && Array.isArray(caps?.audioDevices)) {
          const prev = srAudioSel.value;
          srAudioSel.innerHTML =
            '<option value="mic">Mic Otomatis</option><option value="none">Tanpa Suara</option>';
          caps.audioDevices.forEach((devName) => {
            const opt = document.createElement("option");
            opt.value = `dev:${devName}`;
            opt.textContent = devName.length > 28 ? `🎙 ${devName.slice(0, 28)}…` : `🎙 ${devName}`;
            srAudioSel.appendChild(opt);
          });
          if (Array.from(srAudioSel.options).some((o) => o.value === prev)) {
            srAudioSel.value = prev;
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
        srTargetSel.innerHTML = "";
        if (list.length === 0) {
          srTargetSel.innerHTML = '<option value="">Tidak ada jendela aplikasi lain yang terbuka</option>';
          return;
        }
        list.forEach((w) => {
          const opt = document.createElement("option");
          opt.value = w.title;
          const shortTitle = w.title.length > 54 ? `${w.title.slice(0, 54)}…` : w.title;
          opt.textContent = `${w.processName} — ${shortTitle}`;
          srTargetSel.appendChild(opt);
        });
        if (prevVal && Array.from(srTargetSel.options).some((o) => o.value === prevVal)) {
          srTargetSel.value = prevVal;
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
            '<div class="sr-empty-row mono">Belum ada rekaman tersimpan di Videos\\aiku-recordings.</div>';
          return;
        }

        files.forEach((f) => {
          const row = document.createElement("div");
          row.className = "sr-file-row";
          const canToGif = f.format !== "GIF";
          row.innerHTML = `
            <div class="sr-file-left">
              <span class="sr-fmt-tag fmt-${f.format.toLowerCase()} mono">${f.format}</span>
              <span class="sr-file-name truncate" title="${f.fileName}">${f.fileName}</span>
              <span class="sr-file-size mono">${formatSize(f.sizeBytes || 0)}</span>
            </div>
            <div class="sr-file-actions">
              <button type="button" class="sr-act-btn mono" data-act="play" data-tip="Putar rekaman">▶ Putar</button>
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

    function clearRecTimerUi() {
      if (recTimer) {
        clearInterval(recTimer);
        recTimer = null;
      }
      isStoppingRec = false;
      window.aikuLiveControls?.remove("screen-rec");
      srStatusDot?.classList.remove("live", "paused");
      srBtn?.classList.remove("is-recording");
      srPauseBtn?.classList.add("hidden");
      if (idleTimerPill) {
        idleTimerPill.classList.remove("is-rec", "is-rec-paused");
        if (idleTimerPill.textContent?.includes("REC") || idleTimerPill.textContent?.includes("JEDA")) {
          idleTimerPill.classList.add("hidden");
        }
      }
    }

    async function togglePauseScreenRec() {
      if (!isNativeRecording || isStoppingRec) return;
      if (srPauseBtn) srPauseBtn.disabled = true;
      try {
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
        const res = await bridge.rpc("screenRecStop");
        isNativeRecording = false;
        isNativePaused = false;
        syncCaptureStealth(false);
        clearRecTimerUi();
        if (srBtn) srBtn.textContent = "Mulai Rekam";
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
        isNativeRecording = false;
        isNativePaused = false;
        syncCaptureStealth(false);
        clearRecTimerUi();
        if (srBtn) srBtn.textContent = "Mulai Rekam";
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

      if (srStatusDot) {
        srStatusDot.classList.toggle("live", !isNativePaused);
        srStatusDot.classList.toggle("paused", isNativePaused);
      }
      if (srStatus) {
        srStatus.textContent = isNativePaused
          ? `JEDA ${clock}${sizeStr} • 0% CPU (Klik Lanjut / Simpan)`
          : `REC ${recActiveFormat.toUpperCase()} ${clock}${sizeStr}${encShort}`;
      }
      if (idleTimerPill) {
        idleTimerPill.classList.remove("hidden");
        idleTimerPill.classList.toggle("is-rec", !isNativePaused);
        idleTimerPill.classList.toggle("is-rec-paused", isNativePaused);
        idleTimerPill.textContent = isNativePaused ? `❚❚ JEDA ${clock}` : `● REC ${clock}`;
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

    srBtn?.addEventListener("click", async () => {
      if (countdownCancel) return;

      if (isNativeRecording) {
        await stopAndSaveScreenRec();
        return;
      }

      const format = srFormatSel?.value || "mp4";
      const fps = Number(srFpsSel?.value) || (format === "gif" ? 15 : 30);
      const height = Number(srResSel?.value ?? 1080);
      const bitrate = Number(srBitrateSel?.value) || 6000000;
      const rawAudio = srAudioSel?.value || "mic";
      const audioMode = rawAudio === "none" || format === "gif" ? "none" : "mic";
      const audioDevice = rawAudio.startsWith("dev:") ? rawAudio.slice(4) : undefined;
      const windowTitle = (srTargetSel?.value || "").trim();

      if (srTargetMode === "window" && !windowTitle) {
        bridge.showToast("Pilih jendela aplikasi terlebih dahulu.", "warn");
        return;
      }

      srBtn.disabled = true;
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

      try {
        const res = await bridge.rpc("screenRecStart", {
          fps,
          height,
          bitrate,
          audioMode,
          ...(audioDevice ? { audioDevice } : {}),
          voiceClarity: srClarityEnabled,
          drawMouse: srCursorEnabled,
          format,
          encoderPreference: srEncoderPref,
          targetMode: srTargetMode,
          ...(srTargetMode === "window" ? { windowTitle } : {}),
          ...(srTargetMode === "region" ? { region: srSelectedRegion } : {}),
        });

        isNativeRecording = Boolean(res?.recording);
        isNativePaused = false;
        lastSavedRecPath = res?.filePath || "";
        recActiveFormat = res?.format || format;
        recActiveEncoderLabel = (res?.encoderLabel || srBestGpuLabel).replace(/\s*\((GPU|HW|x264)\)/i, "");
        recBaseElapsedMs = 0;
        recResumedAtMs = Date.now();
        recLiveBytes = 0;
        recStatusTick = 0;

        srBtn.classList.add("is-recording");
        srBtn.textContent = "Simpan";
        if (srPauseBtn) {
          srPauseBtn.textContent = "Jeda";
          srPauseBtn.classList.remove("hidden");
        }

        renderLiveRecordingHud();
        recTimer = setInterval(async () => {
          recStatusTick++;
          if (recStatusTick % 2 === 0) {
            try {
              const st = await bridge.rpc("screenRecStatus");
              if (st?.active) {
                recLiveBytes = Number(st.sizeBytes || 0);
              }
            } catch {}
          }
          renderLiveRecordingHud();
        }, 1000);

        const stealthHint = srStealthEnabled && typeof tauriInvoke === "function" ? " • Mode Stealth aktif" : "";
        bridge.showToast(`Merekam via ${res?.encoderLabel || "Hardware"}${stealthHint}!`, "ok");
        bridge.setIslandState("idle");
      } catch (err) {
        isNativeRecording = false;
        isNativePaused = false;
        syncCaptureStealth(false);
        clearRecTimerUi();
        srBtn.textContent = "Mulai Rekam";
        if (srStatus) srStatus.textContent = `Gagal merekam: ${err}`;
        bridge.showToast(`Gagal memulai rekaman: ${err}`, "err");
      } finally {
        srBtn.disabled = false;
      }
    });

    updateRegionLabelUi();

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

    trInput?.addEventListener("input", () => scheduleRealtimeTranslate(340));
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

    function renderPorts() {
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
        row.className = "lc-item-row";
        row.innerHTML = `
          <div class="lc-item-left mono">
            <strong style="color:#ffffff">:${p.port}</strong>
            <span class="lc-item-text">${p.processName} <span style="color:#686875">(PID ${p.pid} • ${p.address})</span></span>
          </div>
          <button type="button" class="dp-kill-btn mono">Kill</button>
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
      dfOut.innerHTML = html.join("");
    }

    dfLeft?.addEventListener("input", computeLineDiff);
    dfRight?.addEventListener("input", computeLineDiff);

    // Auto-load live data when subtool opens
    window.aikuOnSubtoolOpened = (tabId) => {
      if (tabId === "ports") void refreshPorts();
      else if (tabId === "net-diag") void runNetDiag();
      else if (tabId === "screen-rec") {
        void refreshScreenRecCapabilities();
        void refreshRecentRecordings();
        if (srTargetMode === "window") void refreshRecordableWindows();
      } else if (tabId === "all-features") renderDrawer();
    };
  }

  window.initAikuPowerTools = initAikuPowerTools;
})();
