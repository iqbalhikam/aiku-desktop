const invoke = window.__TAURI__?.core?.invoke;
const listen = window.__TAURI__?.event?.listen;
let rpcCounter = 1;
const chatHistory = [];
let activePlan = null;
let currentSandboxRoot = "";
let draftAllowedDirs = [];
let toastTimer = null;
let liveVoiceActive = false;
let activeRecognition = null;
let chatStyle = localStorage.getItem("aiku_chat_style") === "default" ? "default" : "gemini";
let currentEngineOverride = localStorage.getItem("aiku_engine_override_v1") || "auto";
let aiCommandSubMode = "chat"; // "chat" | "calc" | "file"
let timerInterval = null;
let timerRemainingSec = 0;
let timerCustomLabel = "";
const clipboardHistory = [];
let currentMediaStatus = { active: false };
let ledgeHub = null;
let bootGreetingActive = false;
let latestStatusCache = null;
let browserSearchMode = false;
let notifDurationSec = Number(localStorage.getItem("aiku_notif_dur_v1")) || 5;
let notifCaptureEnabled = localStorage.getItem("aiku_notif_enabled_v1") !== "0";
let notifPopupFilter = localStorage.getItem("aiku_notif_filter_v1") || "all";
let notifSoundEnabled = localStorage.getItem("aiku_notif_sound_v1") !== "0";
let activeNotifTimer = null;
let activeNotifMode = false;
let lastKnownFileCount = null;
let inboxItems = [];
const seenNotifIds = new Set();
let notifBridgeInitialized = false;
let unreadNotifCount = 0;
let inboxFilter = "all";
let selectedInboxId = null;
let lastActiveNotifInboxId = null;
let hoverCollapseTimer = null;
window.aikuGetUnreadNotifCount = () => unreadNotifCount;

const ALERT_SVG_ICONS = {
  ok: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4M12 16h.01"/></svg>`,
  err: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
};

const HOVER_SVG_ICONS = {
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 0 1 0 18M12 3a14.5 14.5 0 0 0 0 18"/></svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  app: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/></svg>`,
  music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.3 6.8L21 11l-6.7 2.2L12 20l-2.3-6.8L3 11l6.7-2.2L12 2z"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  cpu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2"/></svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 11h8M8 15h5"/></svg>`,
};

const BRAND_SHORTCUT_SVGS = {
  OPEN_CHROME: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#EA4335"/><path d="M12 12L21.5 9A10 10 0 0 1 12 22Z" fill="#FBBC05"/><path d="M12 12L12 22A10 10 0 0 1 2.8 8Z" fill="#34A853"/><circle cx="12" cy="12" r="4.5" fill="#FFFFFF"/><circle cx="12" cy="12" r="3.4" fill="#4285F4"/></svg>`,
  OPEN_VSCODE: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 2L22 4.2v15.6L17.5 22 9 14.5 4.2 18 2 16.8V7.2L4.2 6 9 9.5 17.5 2Z" fill="#007ACC"/><path d="M17.5 6.8L11.8 12l5.7 5.2V6.8Z" fill="#0D0D12"/></svg>`,
  OPEN_SPOTIFY: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1DB954"/><path d="M7 9.5c3.5-1 7.5-.7 10.5 1M7.8 12.8c2.8-.8 6-.5 8.5.9M8.5 15.8c2.2-.6 4.7-.4 6.6.7" stroke="#0B0B0F" stroke-width="1.7" stroke-linecap="round" fill="none"/></svg>`,
  OPEN_YOUTUBE: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000"/><polygon points="10,9 16,12 10,15" fill="#FFFFFF"/></svg>`,
  OPEN_WHATSAPP: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#25D366"/><path d="M9.5 8.5c.3-.5.7-.5 1 0l.8 1.6c.2.4.1.8-.2 1.1l-.5.5c.5 1 1.3 1.8 2.3 2.3l.5-.5c.3-.3.7-.4 1.1-.2l1.6.8c.5.3.5.7 0 1-.8.8-2 1-3.2.5-2.1-.9-4.1-2.9-5-5-.5-1.2-.3-2.4.6-3.1Z" fill="#FFFFFF"/></svg>`,
};

const AIKU_ACOUSTIC_LOGO_SVG = `<svg class="gemini-spark aiku-wave-mark" viewBox="13 19 40 30" fill="none" aria-hidden="true"><circle cx="27.6" cy="33.5" r="10.3" stroke="currentColor" stroke-width="4.4" /><rect x="35.6" y="21.4" width="4.3" height="24.3" rx="1.2" fill="currentColor" /><circle cx="27.6" cy="33.5" r="2.4" fill="currentColor" opacity="0.55" /><path d="M43 22.2Q55 33.5 43 44.8" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" /></svg>`;

function getShortcutIconSvg(sc) {
  if (sc && sc.type === "app" && BRAND_SHORTCUT_SVGS[sc.target]) {
    return BRAND_SHORTCUT_SVGS[sc.target];
  }
  return HOVER_SVG_ICONS[sc?.icon] || HOVER_SVG_ICONS.app;
}

const DEFAULT_HOVER_SHORTCUTS = [
  { id: "sc-chrome", type: "app", target: "OPEN_CHROME", label: "Google Chrome", icon: "globe" },
  { id: "sc-vscode", type: "app", target: "OPEN_VSCODE", label: "VS Code", icon: "code" },
  { id: "sc-spotify", type: "app", target: "OPEN_SPOTIFY", label: "Spotify", icon: "music" },
  { id: "sc-youtube", type: "app", target: "OPEN_YOUTUBE", label: "YouTube", icon: "globe" },
  { id: "sc-whatsapp", type: "app", target: "OPEN_WHATSAPP", label: "WhatsApp", icon: "app" },
];

const APP_PRESET_META = {
  OPEN_CHROME: { label: "Chrome", icon: "globe" },
  OPEN_VSCODE: { label: "VS Code", icon: "code" },
  OPEN_SPOTIFY: { label: "Spotify", icon: "music" },
  OPEN_EXPLORER: { label: "Explorer", icon: "folder" },
  OPEN_NOTEPAD: { label: "Notepad", icon: "file" },
  OPEN_CALCULATOR: { label: "Kalkulator", icon: "app" },
  OPEN_WHATSAPP: { label: "WhatsApp", icon: "app" },
  OPEN_YOUTUBE: { label: "YouTube", icon: "globe" },
  OPEN_WINDOWS_SETTINGS: { label: "Settings", icon: "cpu" },
  OPEN_TASK_MANAGER: { label: "Task Mgr", icon: "cpu" },
  OPEN_EDGE: { label: "Edge", icon: "globe" },
  OPEN_PAINT: { label: "Paint", icon: "app" },
};

const SYSTEM_PRESET_META = {
  OPEN_SANDBOX: { label: "Sandbox", icon: "folder" },
  QUICK_ORGANIZE: { label: "Rapikan", icon: "folder" },
  QUICK_HYGIENE: { label: "Duplikat", icon: "spark" },
  SUMMARIZE_CLIP: { label: "Ringkas", icon: "file" },
  FORMAT_PDF: { label: "Teks PDF", icon: "file" },
  EXTRACT_TODO: { label: "To-Do", icon: "file" },
  FOCUS_TIMER: { label: "Fokus 25m", icon: "clock" },
  CHECK_SPECS: { label: "Spek PC", icon: "cpu" },
  LIVE_VOICE: { label: "Voice AI", icon: "spark" },
};

function loadHoverShortcuts() {
  try {
    const raw = localStorage.getItem("aiku_hover_shortcuts");
    if (!raw) return [...DEFAULT_HOVER_SHORTCUTS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 5);
    }
  } catch {}
  return [...DEFAULT_HOVER_SHORTCUTS];
}

let hoverShortcuts = loadHoverShortcuts();

function saveHoverShortcuts() {
  localStorage.setItem("aiku_hover_shortcuts", JSON.stringify(hoverShortcuts));
  renderHoverShortcuts();
}

function setBrowserSearchInputMode(enabled) {
  browserSearchMode = enabled;
  const input = document.getElementById("palette-input");
  if (!input) return;
  if (enabled) {
    input.placeholder = "Ketik pencarian Google atau URL website lalu tekan Enter...";
  } else {
    input.placeholder = "Tanya aiku, hitung, cari file, atau ketik perintah...";
  }
}

async function executeHoverShortcut(sc) {
  try {
    if (sc.type === "app") {
      const res = await rpc("safeCommand", { command: sc.target });
      showToast(res.message.replace(/\*\*/g, "").replace(/`/g, ""), "ok");
      return;
    }

    if (sc.type === "web") {
      if (!sc.target || sc.target === "PROMPT_SEARCH") {
        setIslandState("palette");
        setBrowserSearchInputMode(true);
        setTimeout(() => document.getElementById("palette-input")?.focus(), 70);
        return;
      }
      const res = await rpc("openBrowserSearch", { target: sc.target });
      showToast(res.message, "ok");
      return;
    }

    if (sc.type === "system") {
      switch (sc.target) {
        case "OPEN_SANDBOX": {
          const res = await rpc("safeCommand", { command: "OPEN_SANDBOX" });
          showToast(res.message.replace(/`/g, ""), "ok");
          break;
        }
        case "QUICK_ORGANIZE":
          await runQuickOrganize();
          break;
        case "QUICK_HYGIENE":
          await runQuickHygiene();
          break;
        case "SUMMARIZE_CLIP":
          await runSummarizeClipboard();
          break;
        case "FORMAT_PDF":
          await runFormatPdfClipboard();
          break;
        case "EXTRACT_TODO":
          await runExtractTodoClipboard();
          break;
        case "FOCUS_TIMER":
          if (timerRemainingSec > 0) {
            stopFocusTimer(false);
          } else {
            startFocusTimer(25 * 60);
            showToast("Timer fokus 25 menit dimulai!", "ok");
          }
          break;
        case "CHECK_SPECS":
          setIslandState("palette");
          await handleChatPrompt("Spek laptop saya dan sisa RAM sekarang");
          break;
        case "LIVE_VOICE":
          startVoiceInput();
          break;
      }
    }
  } catch (err) {
    showToast(`Gagal menjalankan shortcut: ${err}`, "err");
  }
}

function renderHoverShortcuts() {
  const hoverContainer = document.getElementById("hover-shortcuts-list");
  if (hoverContainer) {
    hoverContainer.innerHTML = "";
    hoverShortcuts.forEach((sc, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hover-sc-btn";
      btn.style.setProperty("--stagger-i", String(idx));
      btn.dataset.type = sc.type;
      btn.dataset.tip = `${sc.label} • Klik untuk membuka`;
      btn.setAttribute("aria-label", sc.label);
      const svg = getShortcutIconSvg(sc);
      btn.innerHTML = svg;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        void executeHoverShortcut(sc);
      });
      hoverContainer.appendChild(btn);
    });
  }

  const editBtn = document.getElementById("btn-customize-hover");
  if (editBtn) {
    editBtn.style.setProperty("--stagger-i", String(hoverShortcuts.length));
  }

  const settingsList = document.getElementById("sc-active-list");
  if (settingsList) {
    settingsList.innerHTML = "";
    hoverShortcuts.forEach((sc, idx) => {
      const chip = document.createElement("span");
      chip.className = "dir-chip mono";
      const svg = getShortcutIconSvg(sc);
      chip.innerHTML = `<span style="width:14px;height:14px;display:inline-flex;color:#d4d4d8">${svg}</span><span>${escapeHtml(sc.label)}</span><span class="sc-chip-type">${escapeHtml(sc.type)}</span>`;
      if (hoverShortcuts.length > 1) {
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "dir-chip-remove";
        rm.textContent = "×";
        rm.title = "Hapus shortcut";
        rm.addEventListener("click", () => {
          hoverShortcuts.splice(idx, 1);
          saveHoverShortcuts();
        });
        chip.appendChild(rm);
      }
      settingsList.appendChild(chip);
    });
  }
}

function syncShortcutBuilderFields() {
  const typeEl = document.getElementById("sc-type");
  const appWrap = document.getElementById("sc-target-app-wrap");
  const webWrap = document.getElementById("sc-target-web-wrap");
  const sysWrap = document.getElementById("sc-target-sys-wrap");
  const labelInput = document.getElementById("sc-label");
  const iconSelect = document.getElementById("sc-icon");
  if (!typeEl) return;

  const chosenType = typeEl.value;
  appWrap?.classList.toggle("hidden", chosenType !== "app");
  webWrap?.classList.toggle("hidden", chosenType !== "web");
  sysWrap?.classList.toggle("hidden", chosenType !== "system");

  if (chosenType === "app") {
    const appVal = document.getElementById("sc-target-app")?.value || "OPEN_CHROME";
    const meta = APP_PRESET_META[appVal];
    if (meta && labelInput) labelInput.value = meta.label;
    if (meta && iconSelect) iconSelect.value = meta.icon;
  } else if (chosenType === "web") {
    if (labelInput) labelInput.value = "Search";
    if (iconSelect) iconSelect.value = "search";
  } else if (chosenType === "system") {
    const sysVal = document.getElementById("sc-target-sys")?.value || "OPEN_SANDBOX";
    const meta = SYSTEM_PRESET_META[sysVal];
    if (meta && labelInput) labelInput.value = meta.label;
    if (meta && iconSelect) iconSelect.value = meta.icon;
  }
}

function getTimeGreetingMeta() {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) {
    return {
      greeting: "Selamat Pagi",
      period: "PAGI",
      headline: "Selamat Pagi, siap mulai hari?",
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      greeting: "Selamat Siang",
      period: "SIANG",
      headline: "Selamat Siang, ada yang bisa dibantu?",
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      greeting: "Selamat Sore",
      period: "SORE",
      headline: "Selamat Sore, lanjutkan progresmu?",
    };
  }
  return {
    greeting: "Selamat Malam",
    period: "MALAM",
    headline: "Selamat Malam, tetap fokus & santai?",
  };
}

function getTimeGreeting() {
  return getTimeGreetingMeta().greeting;
}

const WELCOME_TIPS = [
  "Seret file langsung ke tepi atas layar untuk aksi cepat instan",
  "Ketik @ di kolom chat untuk melampirkan & menganalisis file lokal",
  "Gunakan /ensemble untuk menggabungkan jawaban beberapa provider AI",
  "Klik ikon mikrofon atau tekan hotkey untuk ngobrol suara secara live",
  "Klik lencana mesin AI di kanan atas kartu untuk ganti mode lokal/cloud",
];
let welcomeTipIndex = 0;

function updateWelcomeClock() {
  const now = new Date();
  const meta = getTimeGreetingMeta();
  const periodEl = document.getElementById("welcome-period-chip");
  const dateEl = document.getElementById("welcome-live-date");
  const clockEl = document.getElementById("welcome-live-clock");

  if (periodEl) periodEl.textContent = meta.period;
  if (dateEl) {
    const days = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const dayStr = String(now.getDate()).padStart(2, "0");
    dateEl.textContent = `${days[now.getDay()]}, ${dayStr} ${months[now.getMonth()]}`;
  }
  if (clockEl) {
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    clockEl.textContent = `${hh}:${mm}`;
  }
}

function cycleWelcomeTip(advance = true) {
  const tipEl = document.getElementById("welcome-tip-text");
  if (!tipEl) return;
  if (advance) {
    welcomeTipIndex = (welcomeTipIndex + 1) % WELCOME_TIPS.length;
  }
  tipEl.classList.add("is-switching");
  setTimeout(() => {
    tipEl.textContent = WELCOME_TIPS[welcomeTipIndex];
    tipEl.classList.remove("is-switching");
  }, 150);
}

function formatShortModelName(modelFileName = "") {
  const lower = String(modelFileName).toLowerCase();
  if (lower.includes("qwen3") && lower.includes("4b")) return "Qwen3 4B";
  if (lower.includes("qwen3") && lower.includes("1.7b")) return "Qwen3 1.7B";
  if (lower.includes("gemma-3") || (lower.includes("gemma") && lower.includes("4b"))) return "Gemma3 4B";
  if (lower.includes("0.5b")) return "Qwen 0.5B";
  if (lower.includes("1.5b")) return "Qwen 1.5B";
  if (lower.includes("3b")) return "Qwen 3B";
  if (lower.includes("llama")) return "Llama 1B";
  if (lower.includes("gemma")) return "Gemma 2B";
  return "Local AI";
}

function describeActiveEngineSummary(status = latestStatusCache) {
  const shortModel = formatShortModelName(status?.modelFileName);
  const providers = Array.isArray(status?.providers) ? status.providers : [];
  const enabledPool = providers.filter((p) => p.enabled);

  if (currentEngineOverride === "local") {
    return { pill: `${shortModel} · Lokal`, isCloud: false };
  }
  if (currentEngineOverride === "ensemble" && enabledPool.length > 0) {
    return { pill: `Ensemble · ${enabledPool.length} API`, isCloud: true };
  }
  if (currentEngineOverride === "cloud" && enabledPool.length > 0) {
    return { pill: `API Pool · ${enabledPool.length} Key`, isCloud: true };
  }
  if (currentEngineOverride.startsWith("entry:")) {
    const targetId = currentEngineOverride.slice(6);
    const found = enabledPool.find((p) => p.id === targetId);
    if (found) {
      return { pill: `${found.shortName} · ${found.model.slice(0, 14)}`, isCloud: true };
    }
  }

  const aiMode = status?.aiMode || "hybrid";
  if (aiMode === "offline" || enabledPool.length === 0) {
    return { pill: `${shortModel} · Lokal`, isCloud: false };
  }
  if (aiMode === "cloud") {
    if (status?.routingStrategy === "ensemble" && enabledPool.length >= 2) {
      return { pill: `Ensemble · ${enabledPool.length} API`, isCloud: true };
    }
    if (status?.activeProviderEntryId) {
      const pinned = enabledPool.find((p) => p.id === status.activeProviderEntryId);
      if (pinned) return { pill: `${pinned.shortName} · ${pinned.model.slice(0, 13)}`, isCloud: true };
    }
    if (enabledPool.length === 1) {
      return { pill: `${enabledPool[0].shortName} · Cloud`, isCloud: true };
    }
    return { pill: `Pool · ${enabledPool.length} API`, isCloud: true };
  }

  // Hybrid mode
  return {
    pill: enabledPool.length > 1 ? `${shortModel} + ${enabledPool.length} API` : `${shortModel} + ${enabledPool[0].shortName}`,
    isCloud: true,
  };
}

function renderQuickEnginePopover(status = latestStatusCache) {
  const listEl = document.getElementById("eqp-options-list");
  if (!listEl) return;
  const shortModel = formatShortModelName(status?.modelFileName);
  const providers = Array.isArray(status?.providers) ? status.providers : [];
  const enabledPool = providers.filter((p) => p.enabled);

  const items = [
    { id: "auto", label: "Otomatis (Sesuai Mode)" },
    { id: "local", label: `Lokal · ${shortModel}` },
  ];
  if (enabledPool.length > 0) {
    items.push({ id: "cloud", label: `API Pool (${enabledPool.length} Key)` });
  }
  if (enabledPool.length >= 2) {
    items.push({ id: "ensemble", label: `Ensemble (${Math.min(3, enabledPool.length)} Provider)` });
  }
  enabledPool.slice(0, 6).forEach((p) => {
    items.push({ id: `entry:${p.id}`, label: `${p.label} · ${p.model.slice(0, 16)}` });
  });

  listEl.innerHTML = "";
  items.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `eqp-opt-pill mono${currentEngineOverride === opt.id ? " active" : ""}`;
    btn.textContent = opt.label;
    btn.addEventListener("click", () => {
      currentEngineOverride = opt.id;
      localStorage.setItem("aiku_engine_override_v1", currentEngineOverride);
      document.getElementById("engine-quick-popover")?.classList.add("hidden");
      updateWelcomeCard();
      renderQuickEnginePopover();
      showToast(`Mesin Chat: ${opt.label}`, "ok");
    });
    listEl.appendChild(btn);
  });
}

function updateWelcomeCard(status = latestStatusCache, fileCount = null) {
  const greetingEl = document.getElementById("welcome-greeting");
  const subEl = document.getElementById("welcome-sub");
  const badgeTextEl = document.getElementById("welcome-engine-text");
  const badgeDotEl = document.getElementById("welcome-engine-dot");
  const hubTitleEl = document.getElementById("welcome-hub-title");
  const hubDescEl = document.getElementById("welcome-hub-desc");
  const chatIndicatorEl = document.getElementById("chat-engine-indicator");
  const stsEngineLabel = document.getElementById("sts-engine-label");
  const stsEngineDot = document.getElementById("sts-engine-dot");

  const meta = getTimeGreetingMeta();
  if (greetingEl) {
    greetingEl.textContent = meta.headline;
  }
  updateWelcomeClock();

  if (status) {
    const eng = describeActiveEngineSummary(status);
    if (badgeTextEl) badgeTextEl.textContent = eng.pill;
    if (badgeDotEl) badgeDotEl.classList.toggle("is-cloud", eng.isCloud);
    if (chatIndicatorEl) chatIndicatorEl.textContent = eng.pill;
    if (stsEngineLabel) stsEngineLabel.textContent = eng.pill;
    if (stsEngineDot) stsEngineDot.classList.toggle("is-cloud", eng.isCloud);
    renderQuickEnginePopover(status);

    const folderCount = Array.isArray(status.allowedDirectories) ? status.allowedDirectories.length : 1;
    const countInfo = fileCount !== null ? ` · ${formatCompactCount(fileCount)} file siap` : "";
    const poolCount = Array.isArray(status.providers)
      ? status.providers.filter((p) => p.enabled).length
      : 0;
    const poolInfo = poolCount > 0 ? ` · ${poolCount} API aktif` : "";

    if (subEl) {
      subEl.textContent = `${folderCount} folder sandbox${countInfo}${poolInfo}`;
    }
    if (hubTitleEl && hubDescEl) {
      if (poolCount > 0) {
        hubTitleEl.textContent = "Multi-API Hub";
        hubDescEl.textContent = `${poolCount} API aktif · Kelola routing`;
      } else {
        hubTitleEl.textContent = "Gabungkan API Key";
        hubDescEl.textContent = "Hubungkan Multi-Cloud AI";
      }
    }
  }
}

function syncWelcomeVisibility() {
  const welcomeCard = document.getElementById("palette-welcome");
  const chatToolbar = document.getElementById("chat-toolbar");
  const stream = document.getElementById("palette-chat-stream");
  const inboxPanel = document.getElementById("inbox-panel");
  const aiPane = document.getElementById("ledge-pane-ai");
  const inboxOpen = inboxPanel && !inboxPanel.classList.contains("hidden");
  const hasMessages = stream && stream.children.length > 0;

  aiPane?.classList.toggle("has-chat", Boolean(hasMessages || inboxOpen));

  if (inboxOpen) {
    welcomeCard?.classList.add("hidden");
    chatToolbar?.classList.add("hidden");
    stream?.classList.add("hidden");
    return;
  }

  if (hasMessages) {
    welcomeCard?.classList.add("hidden");
    chatToolbar?.classList.remove("hidden");
    stream?.classList.remove("hidden");
  } else {
    document.getElementById("more-tools-grid")?.classList.add("hidden");
    welcomeCard?.classList.remove("hidden");
    chatToolbar?.classList.add("hidden");
    stream?.classList.add("hidden");
  }
  trackHitBoxForMs(260);
}

function formatRelativeTime(ms) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Baru saja";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  return `${Math.floor(hrs / 24)}h lalu`;
}

function updateInboxBadge() {
  const badge = document.getElementById("inbox-unread-badge");
  if (!badge) return;
  if (unreadNotifCount > 0) {
    badge.textContent = unreadNotifCount > 9 ? "9+" : String(unreadNotifCount);
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
  window.aikuRefreshStatusPill?.();
}

function renderInboxList() {
  const listEl = document.getElementById("inbox-list");
  const replyBox = document.getElementById("inbox-reply-box");
  const replyTarget = document.getElementById("inbox-reply-target");
  const sendBtn = document.getElementById("btn-inbox-send");
  if (!listEl) return;

  const filtered = inboxFilter === "wa" ? inboxItems.filter((it) => it.isWhatsApp) : inboxItems;
  listEl.innerHTML = "";

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="inbox-empty mono">${
      inboxFilter === "wa"
        ? "Belum ada notifikasi WhatsApp masuk. Pastikan notifikasi Windows untuk WhatsApp Desktop aktif, atau klik Tes WA."
        : "Belum ada notifikasi Windows terbaru. Klik Tes WA untuk simulasi."
    }</div>`;
    replyBox?.classList.add("hidden");
    return;
  }

  if (!filtered.some((it) => it.id === selectedInboxId)) {
    selectedInboxId = filtered[0]?.id ?? null;
  }

  for (const item of filtered) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `inbox-item${item.id === selectedInboxId ? " selected" : ""}`;
    btn.innerHTML = `
      <div class="inbox-item-top">
        <span class="inbox-sender truncate">${escapeHtml(item.sender)}</span>
        <div class="inbox-meta-right">
          <span class="inbox-app-tag mono${item.isWhatsApp ? " wa" : ""}">${escapeHtml(item.appName)}</span>
          <span class="inbox-time mono">${escapeHtml(formatRelativeTime(item.arrivalTimeMs))}</span>
        </div>
      </div>
      <div class="inbox-body">${escapeHtml(item.body)}</div>
    `;
    btn.addEventListener("click", () => {
      selectedInboxId = item.id;
      renderInboxList();
      document.getElementById("inbox-reply-input")?.focus();
    });
    listEl.appendChild(btn);
  }

  const selected = filtered.find((it) => it.id === selectedInboxId);
  if (selected && replyBox) {
    replyBox.classList.remove("hidden");
    if (replyTarget) {
      replyTarget.textContent = `Membalas: ${selected.sender} (${selected.appName})`;
    }
    if (sendBtn) {
      sendBtn.textContent = selected.isWhatsApp ? "Kirim WA" : "Salin Balasan";
    }
  } else {
    replyBox?.classList.add("hidden");
  }
}

function openInboxPanel(preselectId = null) {
  const panel = document.getElementById("inbox-panel");
  if (!panel) return;
  if (preselectId) {
    selectedInboxId = preselectId;
  }
  unreadNotifCount = 0;
  updateInboxBadge();
  morphIslandHeight(() => {
    panel.classList.remove("hidden", "panel-closing");
    syncWelcomeVisibility();
    renderInboxList();
  });
}

function closeInboxPanel() {
  const panel = document.getElementById("inbox-panel");
  if (!panel || panel.classList.contains("hidden")) return;
  panel.classList.add("panel-closing");
  setTimeout(() => {
    morphIslandHeight(() => {
      panel.classList.add("hidden");
      panel.classList.remove("panel-closing");
      syncWelcomeVisibility();
    });
  }, 160);
}

function shouldPopupIncomingNotif(item) {
  if (!notifCaptureEnabled) return false;
  if (notifPopupFilter === "wa") return Boolean(item.isWhatsApp);
  if (notifPopupFilter === "chat") {
    return Boolean(item.isWhatsApp || item.category === "social");
  }
  return true;
}

function ingestNotificationBatch(allItems, sourceLabel = "Real-time") {
  if (!notifCaptureEnabled || !Array.isArray(allItems)) return;

  const newlyArrived = [];
  for (const item of allItems) {
    if (!item || typeof item.id !== "string") continue;
    if (!seenNotifIds.has(item.id)) {
      seenNotifIds.add(item.id);
      if (notifBridgeInitialized) {
        newlyArrived.push(item);
      }
    }
  }

  // Gabungkan notifikasi nyata dengan item simulasi lokal (jika ada)
  const simulated = inboxItems.filter((it) => it.id.startsWith("sim-"));
  const mergedMap = new Map();
  for (const it of [...simulated, ...allItems]) {
    if (it && typeof it.id === "string" && !mergedMap.has(it.id)) {
      mergedMap.set(it.id, it);
    }
  }
  inboxItems = Array.from(mergedMap.values())
    .sort((a, b) => (b.arrivalTimeMs || 0) - (a.arrivalTimeMs || 0))
    .slice(0, 45);

  const diagEl = document.getElementById("sw-notif-diag");
  if (diagEl) {
    const waCount = inboxItems.filter((it) => it.isWhatsApp).length;
    diagEl.textContent = `Aktif (${sourceLabel}) · ${inboxItems.length} notif masuk (${waCount} WhatsApp)`;
  }

  if (!notifBridgeInitialized) {
    notifBridgeInitialized = true;
    const recentCutoffMs = Date.now() - 2 * 60 * 60 * 1000;
    const recentCount = inboxItems.filter(
      (it) => !it.id.startsWith("sim-") && (it.isWhatsApp || (it.arrivalTimeMs || 0) >= recentCutoffMs)
    ).length;
    if (recentCount > 0 && unreadNotifCount === 0) {
      unreadNotifCount = Math.min(9, recentCount);
      updateInboxBadge();
    }
    const inboxPanel = document.getElementById("inbox-panel");
    if (inboxPanel && !inboxPanel.classList.contains("hidden")) {
      renderInboxList();
    }
    return;
  }

  if (newlyArrived.length > 0) {
    unreadNotifCount += newlyArrived.length;
    updateInboxBadge();
    const inboxPanel = document.getElementById("inbox-panel");
    if (inboxPanel && !inboxPanel.classList.contains("hidden")) {
      renderInboxList();
    }

    const popupCandidates = newlyArrived.filter(shouldPopupIncomingNotif);
    if (popupCandidates.length > 0) {
      const waFirst = popupCandidates.find((it) => it.isWhatsApp) || popupCandidates[0];
      lastActiveNotifInboxId = waFirst.id;
      if (notifSoundEnabled) {
        playSoftChime();
      }
      const extraTag = popupCandidates.length > 1 ? ` (+${popupCandidates.length - 1} baru)` : "";
      showIslandNotification(
        `${waFirst.appName} • ${waFirst.sender}${extraTag}`,
        waFirst.body,
        waFirst.isWhatsApp ? "ok" : "info",
        true
      );
    }
  }
}

async function pollIncomingWindowsNotifications() {
  if (!notifCaptureEnabled) return;
  try {
    // Prioritas 1: Native Rust winsqlite3 di dalam Tauri (100% mandiri, tidak butuh Node.js sidecar!)
    if (typeof invoke === "function") {
      try {
        const nativeRes = await invoke("poll_native_notifications", { limit: 35 });
        if (nativeRes?.supported && Array.isArray(nativeRes.items)) {
          ingestNotificationBatch(nativeRes.items, "Native Push 0.7s");
          return;
        }
      } catch {
        // Lanjut ke fallback RPC Node jika command native belum tersedia
      }
    }

    // Prioritas 2: Fallback RPC Node.js (untuk mode ui:web / dev lokal)
    const res = await rpc("pollNotifications");
    const diagEl = document.getElementById("sw-notif-diag");
    if (!res?.supported || !Array.isArray(res.items)) {
      if (diagEl) diagEl.textContent = "Menunggu layanan Windows Notification Center...";
      return;
    }
    ingestNotificationBatch(res.items, "SQLite WAL 1.8s");
  } catch {
    // Abaikan jika polling notifikasi sedang tidak tersedia
  }
}

function clearChatConversation() {
  chatHistory.length = 0;
  const stream = document.getElementById("palette-chat-stream");
  if (stream) stream.innerHTML = "";
  void rpc("resetChat").catch(() => {});
  updateWelcomeCard();
  syncWelcomeVisibility();
  document.getElementById("palette-input")?.focus();
}

function runBootWelcomeAnimation() {
  const island = document.getElementById("island");
  const idleLabel = document.getElementById("idle-label");
  if (!island || !idleLabel) return;

  // Stage 1: Appear (132px) — smooth emergence with Acoustic wave logo bloom
  bootGreetingActive = true;
  island.classList.remove("boot-greeting");
  island.classList.add("boot-appear");
  idleLabel.textContent = "";

  // Stage 2: Greeting (344px) — fluid expansion with luminous sheen & warm time-aware greeting
  setTimeout(() => {
    if (!bootGreetingActive || island.dataset.state !== "idle") return;
    island.classList.remove("boot-appear");
    island.classList.add("boot-greeting");
    idleLabel.textContent = `${getTimeGreeting()} · aiku siap`;
  }, 540);

  // Stage 3: Idle Ready — smoothly settles into Idle Pill (logo only)
  setTimeout(() => {
    bootGreetingActive = false;
    island.classList.remove("boot-appear", "boot-greeting");
    if (timerRemainingSec === 0) {
      if (currentMediaStatus?.active && currentMediaStatus?.status === "Playing" && currentMediaStatus?.title) {
        const t = currentMediaStatus.title;
        idleLabel.textContent = `${t.slice(0, 14)}${t.length > 14 ? "…" : ""}`;
      } else {
        idleLabel.textContent = latestStatusCache && !latestStatusCache.modelReady && !latestStatusCache.hasCloudProviders ? "Setup AI" : "";
      }
    }
    if (autoHideEnabled && !isIdleHovered && island.dataset.state === "idle") {
      scheduleAutoHide(650);
    }
  }, 2650);
}

function recordClipboardEntry(text) {
  const clean = text.trim();
  if (!clean) return;
  const existingIdx = clipboardHistory.indexOf(clean);
  if (existingIdx !== -1) clipboardHistory.splice(existingIdx, 1);
  clipboardHistory.unshift(clean);
  if (clipboardHistory.length > 10) clipboardHistory.pop();
  ledgeHub?.recordClip(clean);
}

function showClipboardHistory() {
  if (clipboardHistory.length === 0) {
    showToast("Belum ada riwayat copy di sesi ini.", "err");
    return;
  }
  const stream = document.getElementById("palette-chat-stream");
  stream.classList.remove("hidden");
  const div = document.createElement("div");
  div.className = "msg msg-ai";
  div.innerHTML = `<strong>Riwayat Clipboard (${clipboardHistory.length} terakhir — klik untuk salin):</strong>`;
  const list = document.createElement("div");
  list.className = "mini-file-list";
  clipboardHistory.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "mini-file-row mono";
    row.style.cursor = "pointer";
    row.innerHTML = `<span class="truncate">${escapeHtml(entry.slice(0, 72))}</span><span class="text-cyan">Copy</span>`;
    row.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(entry);
        showToast("Disalin ulang ke clipboard!", "ok");
      } catch {
        showToast("Gagal menyalin.", "err");
      }
    });
    list.appendChild(row);
  });
  div.appendChild(list);
  stream.appendChild(div);
  syncWelcomeVisibility();
  stream.scrollTop = stream.scrollHeight;
}

async function pollMediaPlayer(action = "get") {
  try {
    const media = await rpc("mediaControl", { action });
    currentMediaStatus = media;
    ledgeHub?.updateMediaView(media);
    const bar = document.getElementById("media-bar");
    const idleLabel = document.getElementById("idle-label");

    if (media.active && media.title) {
      bar?.classList.remove("hidden");
      document.getElementById("media-title").textContent = media.title;
      document.getElementById("media-artist").textContent =
        `${media.artist || "Media"} • ${media.status || ""}`;
      if (
        !bootGreetingActive &&
        timerRemainingSec === 0 &&
        idleLabel &&
        media.status === "Playing" &&
        ledgeHub?.shouldShowMediaInIdle?.() !== false
      ) {
        idleLabel.textContent = `${media.title.slice(0, 14)}${media.title.length > 14 ? "…" : ""}`;
      } else if (!bootGreetingActive && timerRemainingSec === 0 && idleLabel && ledgeHub?.shouldShowMediaInIdle?.() === false) {
        idleLabel.textContent = "";
      }
    } else {
      bar?.classList.add("hidden");
      if (!bootGreetingActive && timerRemainingSec === 0 && idleLabel) {
        idleLabel.textContent = latestStatusCache && !latestStatusCache.modelReady && !latestStatusCache.hasCloudProviders ? "Setup AI" : "";
      }
    }
  } catch {
    // Abaikan jika tidak ada media player aktif
  }
}

function formatTimerClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25); // A5
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  } catch {}
}

function stopFocusTimer(silent = false) {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  timerRemainingSec = 0;
  document.getElementById("btn-active-plus5")?.classList.add("hidden");
  window.aikuLiveControls?.remove("focus-timer");
  const idleLabel = document.getElementById("idle-label");
  if (idleLabel) idleLabel.textContent = "";
  const pomoLabel = document.getElementById("chip-pomodoro-label");
  if (pomoLabel) pomoLabel.textContent = "Fokus 25m";
  if (!silent) showToast("Timer fokus dihentikan.", "ok");
}

function startFocusTimer(seconds, reminderText = "") {
  stopFocusTimer(true);
  timerRemainingSec = Math.max(5, Math.floor(seconds));
  timerCustomLabel = reminderText;
  document.getElementById("btn-active-plus5")?.classList.remove("hidden");

  const renderTick = () => {
    const clock = formatTimerClock(timerRemainingSec);
    const idleLabel = document.getElementById("idle-label");
    if (idleLabel) idleLabel.textContent = `${timerCustomLabel ? "Alarm" : "Fokus"} ${clock}`;
    const pomoLabel = document.getElementById("chip-pomodoro-label");
    if (pomoLabel) pomoLabel.textContent = `Stop ${clock}`;
    window.aikuLiveControls?.upsert("focus-timer", {
      priority: 82,
      variant: "timer",
      iconKey: timerCustomLabel ? "alarm-on" : "fokus-on",
      iconHtml: HOVER_SVG_ICONS.clock,
      title: timerCustomLabel ? "Pengingat" : "Fokus",
      meta: clock,
      tip: timerCustomLabel ? `Pengingat: ${timerCustomLabel}` : "Timer Fokus Aktif",
      onOpen: () => {
        setIslandState("palette");
        ledgeHub?.switchTab("timer");
      },
      actions: [
        {
          id: "plus5",
          label: "+5m",
          tone: "default",
          tip: "Tambah 5 menit",
          onClick: () => {
            timerRemainingSec += 300;
            renderTick();
          },
        },
        {
          id: "stop",
          label: "Selesai",
          tone: "danger",
          tip: "Hentikan timer fokus",
          onClick: () => stopFocusTimer(false),
        },
      ],
    });
  };

  renderTick();
  timerInterval = setInterval(() => {
    timerRemainingSec -= 1;
    if (timerRemainingSec <= 0) {
      const doneReminder = timerCustomLabel;
      timerCustomLabel = "";
      stopFocusTimer(true);
      playSoftChime();
      if (doneReminder) {
        showIslandNotification("Pengingat Selesai", doneReminder, "info", true);
        speakText(`Pengingat Anda: ${doneReminder}`);
      } else {
        showIslandNotification("Waktu Fokus Selesai", "Saatnya istirahat sebentar", "ok", true);
        speakText("Waktu fokus selesai. Saatnya istirahat sebentar.");
      }
    } else {
      renderTick();
    }
  }, 1000);
}

function applyChatStyle(style) {
  chatStyle = style === "gemini" ? "gemini" : "default";
  localStorage.setItem("aiku_chat_style", chatStyle);
  const island = document.getElementById("island");
  if (island) {
    island.classList.toggle("chat-gemini", chatStyle === "gemini");
  }
}

let activeOfflineAudio = null;
let activeSpeechSessionId = 0;
let autoSpeakChat = localStorage.getItem("aiku_auto_speak") === "1";
let chatThinkingEnabled = localStorage.getItem("aiku_chat_thinking") === "1";
let wakeWordEnabled = localStorage.getItem("aiku_wake_word") !== "0";
let wakeWordRecognition = null;
let wakeWordRestartTimer = null;
let wakeWordBlockedByPermission = false;
let liveSilenceCommitTimer = null;
let liveIdleTimeoutTimer = null;
let liveMicMeterCtx = null;
let liveMicMeterStream = null;
let liveMicMeterRaf = null;
let voiceSetupPollTimer = null;
let voiceRecorder = null;
let voiceRecordStream = null;
let voiceRecordChunks = [];
let voiceRecordCountdownTimer = null;
let voiceRecordSecLeft = 0;

const SVG_SPEAKER_LIVE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" width="12" height="12"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';

function syncAiSpeakingLiveControl(active) {
  if (active) {
    window.aikuLiveControls?.upsert("tts", {
      priority: 92,
      variant: "accent",
      iconKey: "tts-on",
      iconHtml: SVG_SPEAKER_LIVE,
      title: "Suara AI",
      meta: "Bicara",
      tip: "AI sedang membacakan jawaban • Klik untuk buka percakapan",
      onOpen: () => {
        setIslandState("palette");
        ledgeHub?.switchTab("ai");
      },
      actions: [
        {
          id: "mute",
          label: "Diam",
          tone: "danger",
          tip: "Hentikan pembacaan suara AI sekarang",
          onClick: () => stopActiveSpeech(),
        },
      ],
    });
  } else {
    window.aikuLiveControls?.remove("tts");
  }
}

function stopActiveSpeech() {
  activeSpeechSessionId += 1;
  syncAiSpeakingLiveControl(false);
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (activeOfflineAudio) {
    try {
      activeOfflineAudio.pause();
      activeOfflineAudio.src = "";
    } catch {}
    activeOfflineAudio = null;
  }
}

function selectPreferredIndonesianVoice(preferNaturalNeural = true) {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("id"));
  if (idVoices.length === 0) return null;
  if (preferNaturalNeural) {
    const natural = idVoices.find((v) => /natural|neural|gadis|ardi|online/i.test(v.name));
    if (natural) return natural;
  }
  return idVoices[0] || null;
}

function speakWithWebSpeech(clean, speed, onEnd, preferNatural = true) {
  if (!("speechSynthesis" in window)) {
    if (onEnd) onEnd();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = "id-ID";
  utterance.rate = Number.isFinite(speed) ? speed : 1.05;
  const chosenVoice = selectPreferredIndonesianVoice(preferNatural);
  if (chosenVoice) utterance.voice = chosenVoice;
  utterance.onend = () => {
    if (onEnd) onEnd();
  };
  utterance.onerror = () => {
    if (onEnd) onEnd();
  };
  window.speechSynthesis.speak(utterance);
}

function toPlayableAudioDataUri(payload) {
  if (!payload) return "";
  if (payload.startsWith("data:audio/")) return payload;
  const mime = payload.startsWith("UklGR") ? "audio/wav" : "audio/mpeg";
  return `data:${mime};base64,${payload}`;
}

function isHumanConversationalMode(mode) {
  return (
    mode === "ava_hd" ||
    mode === "andrew_hd" ||
    mode === "gadis_hd" ||
    mode === "ardi_hd" ||
    mode === "natural"
  );
}

function isServerWavVoiceMode(mode, vStatus) {
  if (isHumanConversationalMode(mode)) return true;
  if (mode === "clone") return Boolean(vStatus?.openVoiceReady || vStatus?.piperReady);
  if (mode === "piper") return Boolean(vStatus?.piperReady);
  return false;
}

function describeVoiceModeLabel(mode) {
  switch (mode) {
    case "ava_hd":
    case "natural":
      return "Manusia HD — Ava Conversational (24kHz)";
    case "andrew_hd":
      return "Manusia HD — Andrew Conversational (24kHz)";
    case "gadis_hd":
      return "Manusia HD — Gadis Indonesia (24kHz)";
    case "ardi_hd":
      return "Manusia HD — Ardi Indonesia (24kHz)";
    case "clone":
      return "Custom Voice Clone + Intonasi Manusia";
    case "piper":
      return "Piper Offline Murni (Tanpa Internet)";
    default:
      return "Suara Sistem Windows (SAPI5)";
  }
}

function stripEmojisForSpeechClient(str) {
  return String(str || "")
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u2600-\u27BF\uFE00-\uFE0F\u200D\u20E3]/gu, " ")
    .replace(/(^|\s)(?:[:;=8][\-^']?[)DdpP(/\\|oO3*]+|<3|\^_\^|\^\^|>_<|T_T|-_-|o_O|O_o|[xX]D)(?=\s|[.,!?;:]|$)/g, "$1");
}

function splitSpeechClausesClient(rawText) {
  const cleaned = stripEmojisForSpeechClient(rawText)
    .replace(/```[\s\S]*?```/g, " Berikut kodenya. ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(?:^|\n)\s*\d+[.)]\s+/g, ". ")
    .replace(/(?:^|\n)\s*[-•*]\s+/g, ", ")
    .replace(/[#>_~|]/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/\s*\.\s*\./g, ".")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const clauses = [];
  let buf = "";
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1] || " ";
    buf += ch;
    const minLen = clauses.length === 0 ? 16 : 36;
    const isSentenceEnd = (ch === "." || ch === "!" || ch === "?") && /\s/.test(next);
    const isLongSemi = (ch === ";" || ch === ":") && /\s/.test(next) && buf.trim().length >= 110;
    if ((isSentenceEnd && buf.trim().length >= minLen) || isLongSemi) {
      clauses.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) {
    if (clauses.length > 0 && buf.trim().length < 12) {
      clauses[clauses.length - 1] = `${clauses[clauses.length - 1]} ${buf.trim()}`;
    } else {
      clauses.push(buf.trim());
    }
  }
  return clauses;
}

/**
 * Sesi pemutar audio streaming real-time (tanpa jeda antar kalimat / gapless queue).
 * Mendukung mode Server 24kHz HD WAV Chunks (Manusia HD / Voice Clone / Piper) maupun WebSpeech per-kalimat utuh!
 */
function createRealtimeVoiceSession(onAllDone = null) {
  stopActiveSpeech();
  const sessionId = activeSpeechSessionId;
  const vStatus = latestStatusCache?.voiceStatus;
  const mode = vStatus?.ttsMode || "ava_hd";
  const speed = Number(vStatus?.speed || 1.03);
  const useOfflineWav = isServerWavVoiceMode(mode, vStatus);

  const wavQueue = [];
  let playingWav = false;
  let streamFinished = false;
  let pendingWebUtterances = 0;
  let textBuf = "";
  let inCodeFence = false;
  let emittedClauses = 0;

  const checkDone = () => {
    if (sessionId !== activeSpeechSessionId) return;
    if (useOfflineWav) {
      if (streamFinished && !playingWav && wavQueue.length === 0) {
        syncAiSpeakingLiveControl(false);
        if (onAllDone) onAllDone();
      }
    } else if (streamFinished && pendingWebUtterances <= 0) {
      syncAiSpeakingLiveControl(false);
      if (onAllDone) onAllDone();
    }
  };

  const pumpNextWav = () => {
    if (sessionId !== activeSpeechSessionId) return;
    if (playingWav || wavQueue.length === 0) {
      checkDone();
      return;
    }
    playingWav = true;
    syncAiSpeakingLiveControl(true);
    const nextB64 = wavQueue.shift();
    const audio = new Audio(toPlayableAudioDataUri(nextB64));
    activeOfflineAudio = audio;
    const finishOne = () => {
      if (activeOfflineAudio === audio) activeOfflineAudio = null;
      playingWav = false;
      pumpNextWav();
    };
    audio.onended = finishOne;
    audio.onerror = finishOne;
    void audio.play().catch(finishOne);
  };

  const enqueueWebClause = (clauseText) => {
    const clean = stripEmojisForSpeechClient(clauseText)
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s+([.,!?;:])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean || !("speechSynthesis" in window) || sessionId !== activeSpeechSessionId) return;
    pendingWebUtterances += 1;
    syncAiSpeakingLiveControl(true);
    const utt = new SpeechSynthesisUtterance(clean);
    utt.lang = "id-ID";
    utt.rate = speed;
    const voice = selectPreferredIndonesianVoice(mode !== "system");
    if (voice) utt.voice = voice;
    const doneUtt = () => {
      pendingWebUtterances = Math.max(0, pendingWebUtterances - 1);
      checkDone();
    };
    utt.onend = doneUtt;
    utt.onerror = doneUtt;
    window.speechSynthesis.speak(utt);
  };

  return {
    useOfflineWav,
    pushAudioBase64(wavBase64) {
      if (sessionId !== activeSpeechSessionId || !wavBase64) return;
      wavQueue.push(wavBase64);
      pumpNextWav();
    },
    pushTextToken(chunk) {
      if (useOfflineWav || sessionId !== activeSpeechSessionId) return;
      textBuf += chunk;
      while (textBuf.includes("```")) {
        const idx = textBuf.indexOf("```");
        if (!inCodeFence) {
          const pre = textBuf.slice(0, idx).trim();
          if (pre.length >= 3) enqueueWebClause(pre);
          textBuf = textBuf.slice(idx + 3);
          inCodeFence = true;
        } else {
          textBuf = textBuf.slice(idx + 3);
          inCodeFence = false;
        }
      }
      if (inCodeFence) return;

      const minHard = emittedClauses === 0 ? 16 : 36;
      let cut = -1;
      for (let i = 0; i < textBuf.length - 1; i++) {
        const c = textBuf[i];
        const nx = textBuf[i + 1];
        if (c === "\n" && i >= minHard) {
          cut = i + 1;
          break;
        }
        if ((c === "." || c === "!" || c === "?") && /\s/.test(nx) && i >= minHard) {
          cut = i + 1;
          break;
        }
        if ((c === ";" || c === ":") && /\s/.test(nx) && i >= 110) {
          cut = i + 1;
          break;
        }
      }
      if (cut > 0) {
        const part = textBuf.slice(0, cut);
        textBuf = textBuf.slice(cut);
        emittedClauses += 1;
        enqueueWebClause(part);
      }
    },
    finishStream() {
      if (sessionId !== activeSpeechSessionId) return;
      if (!useOfflineWav && !inCodeFence && textBuf.trim().length > 0) {
        enqueueWebClause(textBuf.trim());
        textBuf = "";
      }
      streamFinished = true;
      checkDone();
    },
  };
}

function speakText(text, onEnd, overrideOptions = null) {
  stopActiveSpeech();
  const sessionId = activeSpeechSessionId;
  const clauses = splitSpeechClausesClient(text);
  const finishSpeak = () => {
    if (sessionId === activeSpeechSessionId) syncAiSpeakingLiveControl(false);
    if (onEnd) onEnd();
  };
  if (clauses.length === 0) {
    finishSpeak();
    return;
  }

  syncAiSpeakingLiveControl(true);
  const vStatus = latestStatusCache?.voiceStatus;
  const mode = overrideOptions?.mode || vStatus?.ttsMode || "ava_hd";
  const speed = Number(overrideOptions?.speed || vStatus?.speed || 1.03);
  const profileId = overrideOptions?.profileId ?? vStatus?.activeProfileId ?? undefined;

  if (isServerWavVoiceMode(mode, vStatus)) {
    // Sintesis kalimat pertama langsung putar (~250ms), sambil kalimat berikutnya di-prefetch paralel di latar belakang!
    const audioQueue = [];
    let playing = false;
    let synthDone = false;

    const tryPlayNext = () => {
      if (sessionId !== activeSpeechSessionId) return;
      if (playing) return;
      if (audioQueue.length === 0) {
        if (synthDone) finishSpeak();
        return;
      }
      playing = true;
      const b64 = audioQueue.shift();
      const audio = new Audio(toPlayableAudioDataUri(b64));
      activeOfflineAudio = audio;
      const nextStep = () => {
        if (activeOfflineAudio === audio) activeOfflineAudio = null;
        playing = false;
        tryPlayNext();
      };
      audio.onended = nextStep;
      audio.onerror = nextStep;
      void audio.play().catch(nextStep);
    };

    void (async () => {
      try {
        for (const clause of clauses) {
          if (sessionId !== activeSpeechSessionId) return;
          const res = await rpc("synthesizeSpeech", {
            text: clause,
            mode,
            speed,
            ...(profileId ? { profileId } : {}),
          });
          if (sessionId !== activeSpeechSessionId) return;
          if (res?.wavBase64) {
            audioQueue.push(res.wavBase64);
            tryPlayNext();
          }
        }
        synthDone = true;
        tryPlayNext();
      } catch {
        if (sessionId === activeSpeechSessionId) {
          speakWithWebSpeech(clauses.join(" "), speed, finishSpeak, true);
        }
      }
    })();
    return;
  }

  speakWithWebSpeech(clauses.join(" "), speed, finishSpeak, mode !== "system");
}
window.aikuSpeakText = speakText;

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  return btoa(binary);
}

async function decodeBlobOrArrayBufferToWavBase64(arrayBuffer) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    return uint8ArrayToBase64(new Uint8Array(arrayBuffer));
  }

  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channels = decoded.numberOfChannels;
    const srcLen = decoded.length;
    const srcRate = decoded.sampleRate;
    const mono = new Float32Array(srcLen);

    for (let ch = 0; ch < channels; ch++) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < srcLen; i++) {
        mono[i] += chData[i] / channels;
      }
    }

    const targetRate = 22050;
    const ratio = srcRate / targetRate;
    // Ambil maksimal 20 detik pertama agar payload RPC ringan (~1.1 MB) & ekstraksi instan
    const outLen = Math.min(targetRate * 20, Math.max(1, Math.round(srcLen / ratio)));
    const resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = mono[Math.min(srcLen - 1, idx)] || 0;
      const s1 = mono[Math.min(srcLen - 1, idx + 1)] || 0;
      resampled[i] = s0 + (s1 - s0) * frac;
    }

    const wavBytes = new ArrayBuffer(44 + outLen * 2);
    const view = new DataView(wavBytes);
    const writeAscii = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + outLen * 2, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(36, "data");
    view.setUint32(40, outLen * 2, true);

    for (let i = 0; i < outLen; i++) {
      const clamped = Math.max(-1, Math.min(1, resampled[i]));
      const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
      view.setInt16(44 + i * 2, int16, true);
    }

    return uint8ArrayToBase64(new Uint8Array(wavBytes));
  } finally {
    void ctx.close().catch(() => {});
  }
}

function populateVoiceStudio(vStatus) {
  if (!vStatus) return;
  const dot = document.getElementById("voice-engine-dot");
  const sub = document.getElementById("voice-engine-sub");
  const setupBtn = document.getElementById("btn-voice-setup");
  const modeSel = document.getElementById("voice-tts-mode");
  const profSel = document.getElementById("voice-profile-select");
  const delBtn = document.getElementById("btn-voice-del-profile");
  const speedSel = document.getElementById("voice-speed");
  const foot = document.getElementById("voice-status-footnote");

  if (dot) {
    dot.className = vStatus.fullyReady ? "status-dot dot-emerald" : "status-dot dot-muted";
  }
  if (sub) {
    if (vStatus.fullyReady) {
      sub.textContent = `Siap 100% Offline • ${vStatus.profiles?.length || 0} profil suara tersimpan`;
    } else if (vStatus.piperReady) {
      sub.textContent = "Piper siap • OpenVoice ONNX belum lengkap";
    } else {
      sub.textContent = "Belum terpasang • ~198 MB • 100% Lokal di CPU";
    }
  }
  if (setupBtn) {
    if (vStatus.activeSetup?.status === "downloading" || vStatus.activeSetup?.status === "extracting") {
      setupBtn.disabled = true;
      setupBtn.textContent = `Unduh ${Math.round(vStatus.activeSetup.percent || 0)}%`;
      startVoiceSetupPolling();
    } else if (vStatus.fullyReady) {
      setupBtn.disabled = true;
      setupBtn.textContent = "Siap Offline";
    } else {
      setupBtn.disabled = false;
      setupBtn.textContent = "Unduh Mesin Suara";
    }
  }

  if (modeSel) {
    const normalized = vStatus.ttsMode === "natural" ? "ava_hd" : vStatus.ttsMode || "ava_hd";
    modeSel.value = normalized;
  }
  if (speedSel && vStatus.speed) {
    const spdStr = String(vStatus.speed);
    if ([...speedSel.options].some((o) => o.value === spdStr)) {
      speedSel.value = spdStr;
    } else {
      speedSel.value = "1.03";
    }
  }
  if (profSel) {
    const profiles = Array.isArray(vStatus.profiles) ? vStatus.profiles : [];
    if (profiles.length === 0) {
      profSel.innerHTML = `<option value="">Belum ada sampel suara (rekam/upload)</option>`;
      if (delBtn) delBtn.disabled = true;
    } else {
      profSel.innerHTML = profiles
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${Number(p.durationSec).toFixed(1)}s)</option>`
        )
        .join("");
      if (vStatus.activeProfileId && profiles.some((p) => p.id === vStatus.activeProfileId)) {
        profSel.value = vStatus.activeProfileId;
      }
      if (delBtn) delBtn.disabled = false;
    }
  }
  if (foot) {
    foot.textContent = `Aktif: ${describeVoiceModeLabel(vStatus.ttsMode || "ava_hd")}`;
  }
}

function startVoiceSetupPolling() {
  if (voiceSetupPollTimer) return;
  const wrap = document.getElementById("voice-dl-wrap");
  const stageEl = document.getElementById("voice-dl-stage");
  const statsEl = document.getElementById("voice-dl-stats");
  const fillEl = document.getElementById("voice-dl-fill");
  const idleLabel = document.getElementById("idle-label");
  wrap?.classList.remove("hidden");

  voiceSetupPollTimer = setInterval(async () => {
    try {
      const vStatus = await rpc("getVoiceStatus");
      if (latestStatusCache) {
        latestStatusCache.voiceStatus = vStatus;
      }
      const prog = vStatus.activeSetup;
      if (!prog) {
        clearInterval(voiceSetupPollTimer);
        voiceSetupPollTimer = null;
        wrap?.classList.add("hidden");
        populateVoiceStudio(vStatus);
        if (idleLabel && timerRemainingSec === 0) idleLabel.textContent = "";
        return;
      }

      if (prog.status === "downloading" || prog.status === "extracting") {
        const mb = (prog.downloadedBytes / (1024 * 1024)).toFixed(1);
        const totalMb = prog.totalBytes ? (prog.totalBytes / (1024 * 1024)).toFixed(0) : "198";
        const pct = prog.percent ?? 0;
        if (stageEl) stageEl.textContent = prog.stage || "Mengunduh...";
        if (statsEl) statsEl.textContent = `${mb} / ${totalMb} MB (${pct.toFixed(0)}%)`;
        if (fillEl) fillEl.style.width = `${Math.max(4, pct)}%`;
        if (idleLabel && timerRemainingSec === 0) idleLabel.textContent = `Voice ${Math.round(pct)}%`;
      } else if (prog.status === "done") {
        if (fillEl) fillEl.style.width = "100%";
        if (statsEl) statsEl.textContent = "100% • Siap";
        clearInterval(voiceSetupPollTimer);
        voiceSetupPollTimer = null;
        setTimeout(() => wrap?.classList.add("hidden"), 1800);
        if (idleLabel && timerRemainingSec === 0) idleLabel.textContent = "";
        populateVoiceStudio(vStatus);
        showIslandNotification(
          "Mesin Suara Offline Siap",
          "Piper ID + OpenVoice ONNX berhasil dipasang",
          "ok",
          true
        );
      } else if (prog.status === "error") {
        clearInterval(voiceSetupPollTimer);
        voiceSetupPollTimer = null;
        wrap?.classList.add("hidden");
        if (idleLabel && timerRemainingSec === 0) idleLabel.textContent = "";
        populateVoiceStudio(vStatus);
        showToast(`Gagal mengunduh mesin suara: ${prog.error || "Network error"}`, "err");
      }
      trackHitBoxForMs(200);
    } catch {}
  }, 1200);
}

async function submitVoiceSampleArrayBuffer(arrayBuffer) {
  const nameInput = document.getElementById("voice-new-name");
  const recBtn = document.getElementById("btn-voice-record");
  const recLabel = document.getElementById("btn-voice-record-label");
  const upBtn = document.getElementById("btn-voice-upload");
  const profileName = nameInput?.value.trim() || "Suara Saya";

  if (recBtn) recBtn.disabled = true;
  if (upBtn) upBtn.disabled = true;
  if (recLabel) recLabel.textContent = "Mengekstrak...";

  try {
    const wavBase64 = await decodeBlobOrArrayBufferToWavBase64(arrayBuffer);
    const res = await rpc("saveVoiceSample", {
      name: profileName,
      wavBase64,
    });
    if (latestStatusCache && res.voiceStatus) {
      latestStatusCache.voiceStatus = res.voiceStatus;
    }
    populateVoiceStudio(res.voiceStatus);
    showIslandNotification(
      "Voice Clone Tersimpan",
      `${res.profile.name} (${res.profile.durationSec}s) • Aktif 100% Offline`,
      "ok",
      true
    );
  } catch (err) {
    showToast(`Gagal memproses sampel suara: ${err}`, "err");
  } finally {
    if (recBtn) {
      recBtn.disabled = false;
      recBtn.classList.remove("recording");
    }
    if (upBtn) upBtn.disabled = false;
    if (recLabel) recLabel.textContent = "Rekam 10s";
  }
}

function stopVoiceSampleRecording() {
  if (voiceRecordCountdownTimer) {
    clearInterval(voiceRecordCountdownTimer);
    voiceRecordCountdownTimer = null;
  }
  if (voiceRecorder && voiceRecorder.state !== "inactive") {
    try {
      voiceRecorder.stop();
    } catch {}
  }
}

async function toggleVoiceSampleRecording() {
  const vStatus = latestStatusCache?.voiceStatus;
  if (!vStatus?.openVoiceReady) {
    showToast("Klik 'Unduh Mesin Suara' terlebih dahulu sebelum merekam sampel clone.", "err");
    return;
  }

  if (voiceRecorder && voiceRecorder.state === "recording") {
    stopVoiceSampleRecording();
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Akses mikrofon tidak didukung di lingkungan ini. Gunakan tombol Upload Audio.", "err");
    return;
  }

  const recBtn = document.getElementById("btn-voice-record");
  const recLabel = document.getElementById("btn-voice-record-label");

  try {
    voiceRecordStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    voiceRecordChunks = [];
    voiceRecorder = new MediaRecorder(voiceRecordStream);

    voiceRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        voiceRecordChunks.push(ev.data);
      }
    };

    voiceRecorder.onstop = async () => {
      if (voiceRecordStream) {
        voiceRecordStream.getTracks().forEach((t) => t.stop());
        voiceRecordStream = null;
      }
      const blob = new Blob(voiceRecordChunks, { type: voiceRecorder?.mimeType || "audio/webm" });
      voiceRecorder = null;
      if (blob.size < 1024) {
        if (recBtn) recBtn.classList.remove("recording");
        if (recLabel) recLabel.textContent = "Rekam 10s";
        showToast("Rekaman kosong atau terlalu singkat.", "err");
        return;
      }
      const buf = await blob.arrayBuffer();
      await submitVoiceSampleArrayBuffer(buf);
    };

    voiceRecordSecLeft = 10;
    recBtn?.classList.add("recording");
    if (recLabel) recLabel.textContent = `Selesai (${voiceRecordSecLeft}s)`;
    voiceRecorder.start();

    voiceRecordCountdownTimer = setInterval(() => {
      voiceRecordSecLeft -= 1;
      if (voiceRecordSecLeft <= 0) {
        stopVoiceSampleRecording();
      } else if (recLabel) {
        recLabel.textContent = `Selesai (${voiceRecordSecLeft}s)`;
      }
    }, 1000);
  } catch (err) {
    showToast(`Mikrofon ditolak atau gagal dibuka: ${err}`, "err");
  }
}

function pickBestRecognitionAlternative(result) {
  if (!result || result.length === 0) return "";
  let bestText = result[0]?.transcript || "";
  let bestScore = typeof result[0]?.confidence === "number" ? result[0].confidence : 0.5;

  // Periksa hingga 3 kandidat alternatif dari mesin STT (memilih yang paling natural & akurat untuk istilah umum)
  const techHintRe = /\b(aiku|chrome|vs\s*code|visual\s+studio|youtube|spotify|whatsapp|notepad|bitcoin|chatgpt|github|windows|powershell|folder|desktop|emas|dolar|cuaca|berita)\b/i;
  for (let a = 0; a < Math.min(3, result.length); a++) {
    const alt = result[a];
    if (!alt?.transcript) continue;
    const baseConf = typeof alt.confidence === "number" && alt.confidence > 0 ? alt.confidence : 0.5 - a * 0.05;
    const bonus = techHintRe.test(alt.transcript) ? 0.14 : 0;
    const score = baseConf + bonus;
    if (score > bestScore) {
      bestScore = score;
      bestText = alt.transcript;
    }
  }
  return bestText;
}

function pulseListeningOrbVisual(intensity = 0.65) {
  const orb = document.querySelector(".ai-orb");
  if (orb) {
    orb.classList.add("listening");
    orb.style.setProperty("--mic-level", String(Math.max(0, Math.min(1, intensity))));
  }
  const bars = Array.from(document.querySelectorAll("#active-voice-visual .waveform .bar"));
  bars.forEach((bar, idx) => {
    const phase = 0.6 + ((idx % 3) * 0.18);
    const scale = Math.max(0.35, Math.min(1.25, 0.35 + intensity * 0.95 * phase));
    bar.style.transform = `scaleY(${scale.toFixed(2)})`;
  });
}

function stopLiveMicMeter() {
  if (liveMicMeterRaf) {
    cancelAnimationFrame(liveMicMeterRaf);
    liveMicMeterRaf = null;
  }
  if (liveMicMeterStream) {
    liveMicMeterStream.getTracks().forEach((t) => t.stop());
    liveMicMeterStream = null;
  }
  if (liveMicMeterCtx) {
    void liveMicMeterCtx.close().catch(() => {});
    liveMicMeterCtx = null;
  }
  const orb = document.querySelector(".ai-orb");
  if (orb) {
    orb.classList.remove("listening");
    orb.style.setProperty("--mic-level", "0");
  }
  document.querySelectorAll("#active-voice-visual .waveform .bar").forEach((bar) => {
    bar.style.transform = "";
  });
}

function clearLiveListeningTimers() {
  if (liveSilenceCommitTimer) {
    clearTimeout(liveSilenceCommitTimer);
    liveSilenceCommitTimer = null;
  }
  if (liveIdleTimeoutTimer) {
    clearTimeout(liveIdleTimeoutTimer);
    liveIdleTimeoutTimer = null;
  }
}

function normalizeIndonesianSpokenText(raw) {
  return String(raw || "")
    .replace(/\b(?:ai\s*ku|ay\s*ku|ayku|aiko|eiku|haiku)\b/gi, "aiKu")
    .replace(/\b(?:ps\s*code|vs\s*code|visual\s+studio\s+port|visual\s+studio\s+kot)\b/gi, "VS Code")
    .replace(/\b(?:google\s+krom|google\s+crome|krom|crome)\b/gi, "Chrome")
    .replace(/\b(?:yutub|yu\s*tub)\b/gi, "YouTube")
    .replace(/\b(?:whats\s*app|watsap|wasap)\b/gi, "WhatsApp")
    .replace(/\b(?:chat\s*gpt|cet\s*gpt)\b/gi, "ChatGPT")
    .replace(/\b(?:bit\s*koin)\b/gi, "Bitcoin")
    .replace(/\s+/g, " ")
    .trim();
}

function stopLiveVoice(returnToPalette = true) {
  liveVoiceActive = false;
  clearLiveListeningTimers();
  stopLiveMicMeter();
  if (activeRecognition) {
    try {
      activeRecognition.onend = null;
      activeRecognition.onerror = null;
      activeRecognition.stop();
    } catch {}
    activeRecognition = null;
  }
  stopActiveSpeech();
  document.querySelector(".ai-orb")?.classList.remove("speaking");
  if (returnToPalette) {
    setIslandState("palette");
  }
  scheduleWakeWordRestart(750);
}

function formatCompactCount(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function getSessionToken() {
  return document.querySelector('meta[name="aiku-session-token"]')?.getAttribute("content") ?? "";
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function highlightCodeMonochrome(escapedCode) {
  const tokens = [];
  const stash = (cls, text) => {
    const id = tokens.length;
    tokens.push(`<span class="${cls}">${text}</span>`);
    return `\u0001TOK_${id}\u0001`;
  };

  let out = escapedCode
    // Line comments (// ... or # ...)
    .replace(/(^|\s)(\/\/[^\n]*|#(?![0-9a-fA-F]{3,6}\b)[^\n]*)/gm, (_m, lead, cmt) => `${lead}${stash("tok-cmt", cmt)}`)
    // Block comments /* ... */
    .replace(/\/\*[\s\S]*?\*\//g, (m) => stash("tok-cmt", m))
    // Double, single, backtick strings (already HTML-escaped)
    .replace(/(&quot;(?:\\.|(?!&quot;)[^\\\n])*&quot;|&#39;(?:\\.|(?!&#39;)[^\\\n])*&#39;|`(?:\\.|[^`\\])*`)/g, (m) =>
      stash("tok-str", m)
    )
    // Common keywords
    .replace(
      /\b(const|let|var|function|return|async|await|if|else|for|while|switch|case|break|continue|class|extends|import|export|from|default|try|catch|finally|throw|new|typeof|def|elif|pass|with|as|lambda|yield|True|False|None|fn|pub|struct|enum|impl|match|mut|use|mod|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE)\b/g,
      '<span class="tok-kw">$1</span>'
    )
    // Numbers
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');

  tokens.forEach((html, idx) => {
    out = out.replace(`\u0001TOK_${idx}\u0001`, html);
  });
  return out;
}

function buildCodeBlockHtml(lang, code) {
  const cleanLang = (lang || "code").trim();
  const cleanCode = String(code).replace(/^\n/, "").replace(/\n$/, "");
  const highlighted = highlightCodeMonochrome(escapeHtml(cleanCode));
  return `<div class="ai-code-wrap"><div class="ai-code-header"><span class="ai-code-lang mono">${escapeHtml(cleanLang)}</span><button type="button" class="ai-code-copy-btn" data-copy-code="1" title="Salin kode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Salin</span></button></div><pre class="ai-code-block mono"><code>${highlighted}</code></pre></div>`;
}

function formatInlineMarkdown(raw) {
  const inlineCodes = [];
  let s = escapeHtml(raw).replace(/`([^`\n]+)`/g, (_m, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code class="md-inline-code mono">${code}</code>`);
    return `\u0002IC_${idx}\u0002`;
  });

  s = s
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="md-link" href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>");

  inlineCodes.forEach((html, idx) => {
    s = s.replace(`\u0002IC_${idx}\u0002`, html);
  });
  return s;
}

function formatSimpleMarkdown(text) {
  const normalized = String(text ?? "").replace(/\r\n/g, "\n");
  const codeBlocks = [];

  // 1. Extract closed fenced code blocks
  let withPlaceholders = normalized.replace(/```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g, (_m, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(buildCodeBlockHtml(lang, code));
    return `\n\u0000CODEBLOCK_${idx}\u0000\n`;
  });

  // 2. Gracefully handle an unclosed fenced code block while streaming
  withPlaceholders = withPlaceholders.replace(/```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*)$/, (_m, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(buildCodeBlockHtml(lang, code));
    return `\n\u0000CODEBLOCK_${idx}\u0000\n`;
  });

  const lines = withPlaceholders.split("\n");
  const htmlParts = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Codeblock placeholder
    const cbMatch = trimmed.match(/^\u0000CODEBLOCK_(\d+)\u0000$/);
    if (cbMatch) {
      htmlParts.push(codeBlocks[Number(cbMatch[1])] || "");
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      htmlParts.push('<hr class="md-hr" />');
      i++;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      htmlParts.push(`<div class="md-h md-h${level}">${formatInlineMarkdown(hMatch[2])}</div>`);
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const qLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(formatInlineMarkdown(lines[i].trim().replace(/^>\s?/, "")));
        i++;
      }
      htmlParts.push(`<blockquote class="md-quote">${qLines.join("<br />")}</blockquote>`);
      continue;
    }

    // Markdown table (| a | b | followed by |---|---|)
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())
    ) {
      const parseCells = (row) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => formatInlineMarkdown(c.trim()));
      const headers = parseCells(lines[i]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        bodyRows.push(parseCells(lines[i]));
        i++;
      }
      const thHtml = headers.map((h) => `<th>${h}</th>`).join("");
      const tbHtml = bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
        .join("");
      htmlParts.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${thHtml}</tr></thead><tbody>${tbHtml}</tbody></table></div>`
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^[-*•]\s+/, ""))}</li>`);
        i++;
      }
      htmlParts.push(`<ul class="md-list">${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      htmlParts.push(`<ol class="md-list md-olist">${items.join("")}</ol>`);
      continue;
    }

    // Regular paragraph (group consecutive plain text lines)
    const pLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^\u0000CODEBLOCK_\d+\u0000$/.test(cur) ||
        /^(#{1,4})\s+/.test(cur) ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^>\s?/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur)
      ) {
        break;
      }
      pLines.push(formatInlineMarkdown(lines[i]));
      i++;
    }
    if (pLines.length > 0) {
      htmlParts.push(`<p class="md-p">${pLines.join("<br />")}</p>`);
    }
  }

  return `<div class="md-root">${htmlParts.join("")}</div>`;
}

function toRelative(fullPath, rootPath) {
  if (!rootPath) return fullPath;
  const normFull = fullPath.replaceAll("\\", "/");
  const normRoot = rootPath.replaceAll("\\", "/").replace(/\/$/, "");
  if (normFull.toLowerCase().startsWith(`${normRoot.toLowerCase()}/`)) {
    return normFull.slice(normRoot.length + 1);
  }
  return fullPath;
}

function resetBalloonVisuals() {
  const wrapper = document.querySelector(".notch-wrapper");
  const island = document.getElementById("island");
  const earLeft = document.querySelector(".ear-left");
  const earRight = document.querySelector(".ear-right");
  if (wrapper) {
    wrapper.classList.remove("stretching");
    wrapper.style.transform = "";
    wrapper.style.transformOrigin = "50% top";
  }
  if (island) {
    island.style.borderBottomLeftRadius = "";
    island.style.borderBottomRightRadius = "";
    island.style.boxShadow = "";
  }
  if (earLeft) earLeft.style.transform = "";
  if (earRight) earRight.style.transform = "";
}

const AUTO_HIDE_STORAGE_KEY = "aiku_auto_hide_v1";
let autoHideEnabled = (() => {
  try {
    return localStorage.getItem(AUTO_HIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
})();
let isAutoHiddenStrip = false;
let autoHideTimer = null;

let isIdleHovered = false;
let currentStretchDragging = false;
let hitBoxTrackUntil = 0;
let hitBoxAnimId = null;
let lastHitBoxSampleMs = 0;
let lastSentHitBox = "";
let lastPaletteWarmupMs = 0;

function cancelAutoHideTimer() {
  if (autoHideTimer) {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
  }
}

function showStatusToastBanner(title, subtitle = "", variant = "info", durationMs = 1800) {
  const toast = document.getElementById("island-toast");
  const iconEl = document.getElementById("toast-icon");
  const titleEl = document.getElementById("toast-title");
  const subEl = document.getElementById("toast-sub");
  const barEl = document.getElementById("toast-bar");
  if (!toast) return;

  toast.className = `island-toast ${variant}`;
  if (iconEl) iconEl.innerHTML = ALERT_SVG_ICONS[variant] || ALERT_SVG_ICONS.info;
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle || "Status Sistem • aiKu";
  if (barEl) {
    barEl.style.transition = "none";
    barEl.style.transform = "scaleX(1)";
    void barEl.offsetWidth;
    barEl.style.transition = `transform ${durationMs}ms linear`;
    barEl.style.transform = "scaleX(0)";
  }

  if (toastTimer) clearTimeout(toastTimer);
  trackHitBoxForMs(320);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
    trackHitBoxForMs(150);
  }, durationMs);
}

function enterAutoHiddenStrip() {
  cancelAutoHideTimer();
  const wrapper = document.querySelector(".notch-wrapper");
  const strip = document.getElementById("auto-hide-strip");
  const island = document.getElementById("island");
  if (!wrapper || !island) return;
  if (island.dataset.state !== "idle" || currentStretchDragging || liveVoiceActive || activeNotifMode) return;

  isAutoHiddenStrip = true;
  isIdleHovered = false;
  island.classList.remove("is-hovered");
  wrapper.classList.add("auto-hidden");
  strip?.classList.add("visible");
  trackHitBoxForMs(360);
}

function revealFromAutoHide() {
  cancelAutoHideTimer();
  const wrapper = document.querySelector(".notch-wrapper");
  const strip = document.getElementById("auto-hide-strip");
  const wasHidden = isAutoHiddenStrip || Boolean(wrapper?.classList.contains("auto-hidden"));
  isAutoHiddenStrip = false;
  wrapper?.classList.remove("auto-hidden", "island-hidden");
  strip?.classList.remove("visible");
  if (wasHidden) {
    trackHitBoxForMs(420);
  }
}

function scheduleAutoHide(delayMs = 420) {
  cancelAutoHideTimer();
  if (!autoHideEnabled) return;
  const island = document.getElementById("island");
  if (!island || island.dataset.state !== "idle") return;
  if (isIdleHovered || currentStretchDragging || liveVoiceActive || activeNotifMode || bootGreetingActive) return;

  autoHideTimer = setTimeout(() => {
    autoHideTimer = null;
    if (!autoHideEnabled || isIdleHovered || currentStretchDragging || liveVoiceActive || activeNotifMode || bootGreetingActive) {
      return;
    }
    if (document.getElementById("island")?.dataset.state === "idle") {
      enterAutoHiddenStrip();
    }
  }, delayMs);
}

function syncAutoHideToggleUi() {
  const cb = document.getElementById("ls-auto-hide");
  if (cb) cb.checked = autoHideEnabled;
}

function setAutoHideEnabled(next, { fromHotkey = false } = {}) {
  autoHideEnabled = Boolean(next);
  try {
    localStorage.setItem(AUTO_HIDE_STORAGE_KEY, autoHideEnabled ? "1" : "0");
  } catch {}
  syncAutoHideToggleUi();

  const island = document.getElementById("island");
  if (autoHideEnabled) {
    if (fromHotkey) {
      if (island && island.dataset.state !== "idle" && !liveVoiceActive) {
        setIslandState("idle");
      }
      enterAutoHiddenStrip();
      showStatusToastBanner("Auto-Hide Aktif", "Arahkan kursor ke strip tipis atas untuk membuka", "info", 1900);
    } else {
      showStatusToastBanner("Auto-Hide Aktif", "Dynamic Island akan melipat ke strip tipis saat idle", "info", 2000);
      scheduleAutoHide(450);
    }
  } else {
    revealFromAutoHide();
    showStatusToastBanner("Auto-Hide Nonaktif", "Dynamic Island selalu tampil di atas", "ok", 1800);
  }
}

function pushHitBox(draggingOverride = null) {
  if (typeof invoke !== "function") return;
  const island = document.getElementById("island");
  if (!island) return;

  const toast = document.getElementById("island-toast");
  const hasToastBanner = Boolean(toast && !toast.classList.contains("hidden"));
  const tRect = hasToastBanner ? toast.getBoundingClientRect() : null;

  const settingsWin = document.getElementById("aiku-settings-window");
  const settingsOpen = Boolean(settingsWin && !settingsWin.classList.contains("hidden"));
  const swRect = settingsOpen ? settingsWin.getBoundingClientRect() : null;

  const ddPortal = document.getElementById("aiku-dropdown-portal");
  const ddOpen = Boolean(ddPortal && !ddPortal.classList.contains("hidden"));
  const ddRect = ddOpen ? ddPortal.getBoundingClientRect() : null;

  let left = 0;
  let top = 0;
  let right = 0;
  let bottom = 0;

  if (isAutoHiddenStrip) {
    const strip = document.getElementById("auto-hide-strip");
    const sRect = strip ? strip.getBoundingClientRect() : null;
    if (sRect && sRect.width > 10) {
      left = Math.round(sRect.left);
      top = 0;
      right = Math.round(sRect.right);
      bottom = Math.max(9, Math.round(sRect.bottom));
    } else {
      const cx = Math.round(window.innerWidth / 2);
      left = cx - 74;
      top = 0;
      right = cx + 74;
      bottom = 10;
    }
  } else {
    const rect = island.getBoundingClientRect();
    const selectOpen =
      !ddOpen &&
      document.activeElement?.tagName === "SELECT" &&
      island.dataset.state === "palette";
    const padX = selectOpen ? 20 : 2;
    const padBottom = selectOpen ? 220 : 2;

    left = Math.round(rect.left - padX);
    top = Math.round(Math.min(0, rect.top));
    right = Math.round(rect.right + padX);
    bottom = Math.round(rect.bottom + padBottom);

    if (ddRect && ddRect.width > 0 && ddRect.height > 0 && !settingsOpen) {
      left = Math.min(left, Math.round(ddRect.left - 6));
      top = Math.min(top, Math.round(ddRect.top - 6));
      right = Math.max(right, Math.round(ddRect.right + 6));
      bottom = Math.max(bottom, Math.round(ddRect.bottom + 6));
    }
  }

  // Hitbox independen ke-2 (in_toast di Win32) untuk Toast & Jendela Pengaturan Terpisah!
  let hasSecondary = false;
  let secL = 0;
  let secT = 0;
  let secR = 0;
  let secB = 0;

  const unionSecondary = (r, pad = 2) => {
    if (!r || r.width <= 0 || r.height <= 0) return;
    const rl = Math.round(r.left - pad);
    const rt = Math.round(r.top - pad);
    const rr = Math.round(r.right + pad);
    const rb = Math.round(r.bottom + pad);
    if (!hasSecondary) {
      secL = rl;
      secT = rt;
      secR = rr;
      secB = rb;
      hasSecondary = true;
    } else {
      secL = Math.min(secL, rl);
      secT = Math.min(secT, rt);
      secR = Math.max(secR, rr);
      secB = Math.max(secB, rb);
    }
  };

  if (tRect) unionSecondary(tRect, 2);
  if (swRect) unionSecondary(swRect, 4);
  if (settingsOpen && ddRect) unionSecondary(ddRect, 6);

  const dragging = draggingOverride !== null ? draggingOverride : currentStretchDragging;

  const key = `${left},${top},${right},${bottom},${secL},${secT},${secR},${secB},${hasSecondary ? 1 : 0},${dragging ? 1 : 0}`;
  if (key === lastSentHitBox) return;
  lastSentHitBox = key;

  void invoke("update_hit_box", {
    left,
    top,
    right,
    bottom,
    toastLeft: secL,
    toastTop: secT,
    toastRight: secR,
    toastBottom: secB,
    hasToast: hasSecondary,
    dragging,
  }).catch(() => {});
}

function trackHitBoxForMs(durationMs = 360) {
  if (typeof invoke !== "function") return;
  const now = performance.now();
  hitBoxTrackUntil = Math.max(hitBoxTrackUntil, now + durationMs);
  if (hitBoxAnimId !== null) return;

  const step = (ts) => {
    // Throttle pembacaan getBoundingClientRect() ke ~30Hz selama transisi agar bebas layout thrashing
    if (ts - lastHitBoxSampleMs >= 32) {
      lastHitBoxSampleMs = ts;
      pushHitBox();
    }
    if (ts < hitBoxTrackUntil) {
      hitBoxAnimId = requestAnimationFrame(step);
    } else {
      hitBoxAnimId = null;
      pushHitBox();
    }
  };
  hitBoxAnimId = requestAnimationFrame(step);
}

function setIdleHovered(hovered) {
  const island = document.getElementById("island");
  if (!island) return;
  if (hoverCollapseTimer) {
    clearTimeout(hoverCollapseTimer);
    hoverCollapseTimer = null;
  }
  if (hovered) {
    revealFromAutoHide();
  }
  if (hovered && island.dataset.state === "idle" && ledgeHub?.shouldOpenFullOnHover()) {
    const enterDelay = Math.min(280, Math.round((window.aikuMotionPrefs?.getDelayMs?.() ?? 260) * 0.45));
    if (enterDelay > 20) {
      hoverCollapseTimer = setTimeout(() => {
        hoverCollapseTimer = null;
        if (document.getElementById("island")?.dataset.state === "idle") {
          setIslandState("palette");
        }
      }, enterDelay);
      return;
    }
    setIslandState("palette");
    return;
  }

  const applyHoverNow = (flag) => {
    const next = Boolean(flag && island.dataset.state === "idle");
    const animTrackMs = (window.aikuMotionPrefs?.getDurMs?.() ?? 560) + 220;
    if (isIdleHovered === next && island.classList.contains("is-hovered") === next) {
      if (!next && autoHideEnabled && island.dataset.state === "idle") {
        scheduleAutoHide(420 + (window.aikuMotionPrefs?.getDelayMs?.() ?? 260));
      }
      return;
    }
    isIdleHovered = next;
    morphIslandHeight(() => {
      island.classList.toggle("is-hovered", next);
    });
    trackHitBoxForMs(animTrackMs);
    if (!next && autoHideEnabled && island.dataset.state === "idle") {
      scheduleAutoHide(420 + (window.aikuMotionPrefs?.getDelayMs?.() ?? 260));
    }
  };

  if (!hovered && isIdleHovered) {
    const leaveDelay = window.aikuMotionPrefs?.getDelayMs?.() ?? 260;
    if (leaveDelay > 15) {
      hoverCollapseTimer = setTimeout(() => {
        hoverCollapseTimer = null;
        applyHoverNow(false);
      }, leaveDelay);
      return;
    }
  }
  applyHoverNow(hovered);
}

function clearActiveNotifVisuals() {
  if (activeNotifTimer) {
    clearTimeout(activeNotifTimer);
    activeNotifTimer = null;
  }
  activeNotifMode = false;
  document.getElementById("island")?.classList.remove("is-notif");
  document.getElementById("active-notif-track")?.classList.add("hidden");
  document.getElementById("active-notif-visual")?.classList.add("hidden");
  document.getElementById("btn-active-notif-action")?.classList.add("hidden");
  document.getElementById("active-voice-visual")?.classList.remove("hidden");
}

let islandMorphToken = 0;
let islandMorphCleanupTimer = null;

function morphIslandHeight(mutateFn) {
  const island = document.getElementById("island");
  if (!island) {
    mutateFn();
    return;
  }
  const token = ++islandMorphToken;
  if (islandMorphCleanupTimer) {
    clearTimeout(islandMorphCleanupTimer);
    islandMorphCleanupTimer = null;
  }

  const startRect = island.getBoundingClientRect();
  const startW = Math.round(startRect.width);
  const startH = Math.round(startRect.height);

  island.style.transition = "none";
  island.style.width = "";
  island.style.height = "auto";

  mutateFn();

  const endW = Math.round(island.offsetWidth);
  const endH = Math.round(island.offsetHeight);
  const widthChanged = startW > 0 && endW > 0 && Math.abs(endW - startW) >= 2;
  const heightChanged = startH > 0 && endH > 0 && Math.abs(endH - startH) >= 2;

  if (!widthChanged && !heightChanged) {
    island.style.transition = "";
    island.style.width = "";
    island.style.height = "";
    return;
  }

  const durMs = window.aikuMotionPrefs?.getDurMs?.() ?? 560;
  if (widthChanged) island.style.width = `${startW}px`;
  if (heightChanged) island.style.height = `${startH}px`;
  void island.offsetWidth;

  island.style.transition = "";
  if (widthChanged) island.style.width = `${endW}px`;
  if (heightChanged) island.style.height = `${endH}px`;

  islandMorphCleanupTimer = setTimeout(() => {
    if (token !== islandMorphToken) return;
    island.style.width = "";
    island.style.height = "";
    islandMorphCleanupTimer = null;
    pushHitBox();
  }, durMs + 70);
}
window.aikuMorphIslandHeight = morphIslandHeight;

function setIslandState(state) {
  const wrapper = document.querySelector(".notch-wrapper");
  const island = document.getElementById("island");
  resetBalloonVisuals();
  revealFromAutoHide();

  morphIslandHeight(() => {
    if (state !== "active" && activeNotifMode) {
      clearActiveNotifVisuals();
    }
    if (state !== "idle") {
      isIdleHovered = false;
      bootGreetingActive = false;
    }

    island.className = `island state-${state}${chatStyle === "gemini" ? " chat-gemini" : ""}${
      state === "idle" && isIdleHovered ? " is-hovered" : ""
    }${state === "active" && activeNotifMode ? " is-notif" : ""}${
      window.aikuLiveControls?.hasAny?.() ? " has-live-controls" : ""
    }`;
    island.dataset.state = state;

    if (state === "palette") {
      setBrowserSearchInputMode(false);
      updateWelcomeCard();
      syncWelcomeVisibility();
    }
  });

  trackHitBoxForMs((window.aikuMotionPrefs?.getDurMs?.() ?? 560) + 220);

  if (state === "idle" && autoHideEnabled && !isIdleHovered && !currentStretchDragging && !liveVoiceActive) {
    scheduleAutoHide(450 + (window.aikuMotionPrefs?.getDelayMs?.() ?? 260));
  }

  if (state === "palette") {
    // Hemat RAM: TIDAK lagi memuat model LLM 2.6 GB hanya saat membuka palette (dimuat 100% on-demand saat chat!)
    setTimeout(() => document.getElementById("palette-input")?.focus(), 90);
  }
}

function hideIslandSmoothly() {
  const wrapper = document.querySelector(".notch-wrapper");
  wrapper?.classList.add("island-hidden");
  setTimeout(() => {
    if (typeof invoke === "function") {
      void invoke("hide_island");
    }
  }, 210);
}

function showIslandNotification(title, subtitle = "", type = "ok", forceFase2 = false) {
  const durationMs = Math.max(1000, Math.min(30000, (Number(notifDurationSec) || 4) * 1000));
  const island = document.getElementById("island");
  const currentState = island?.dataset.state || "idle";
  const variant = type === "err" ? "err" : type === "warn" ? "warn" : type === "info" ? "info" : "ok";

  // Hanya notifikasi penting (forceFase2 = true: WhatsApp, Timer selesai, File baru, Tes Notif)
  // yang mengambil alih Fase 2 Dynamic Island. Toast aksi biasa selalu tampil sebagai kapsul melayang di bawahnya
  // agar tidak mengganggu kontrol aktif di Dynamic Island!
  if (forceFase2 && !liveVoiceActive && currentState !== "palette") {
    if (activeNotifTimer) {
      clearTimeout(activeNotifTimer);
      activeNotifTimer = null;
    }
    activeNotifMode = true;

    document.getElementById("active-voice-visual")?.classList.add("hidden");
    const notifVisual = document.getElementById("active-notif-visual");
    const notifOrb = document.getElementById("active-notif-orb");
    const notifTrack = document.getElementById("active-notif-track");
    const notifBar = document.getElementById("active-notif-bar");
    const notifActionBtn = document.getElementById("btn-active-notif-action");

    notifVisual?.classList.remove("hidden");
    const isWhatsAppNotif = /whatsapp|wa\b/i.test(`${title} ${subtitle}`);
    if (notifOrb) {
      notifOrb.className = `notif-orb ${variant}`;
      notifOrb.innerHTML = isWhatsAppNotif
        ? BRAND_SHORTCUT_SVGS.OPEN_WHATSAPP
        : ALERT_SVG_ICONS[variant] || ALERT_SVG_ICONS.ok;
    }
    if (notifActionBtn) {
      notifActionBtn.textContent = isWhatsAppNotif ? "Balas" : "Buka";
      notifActionBtn.classList.remove("hidden");
      notifActionBtn.onclick = (e) => {
        e.stopPropagation();
        const targetId = lastActiveNotifInboxId;
        clearActiveNotifVisuals();
        setIslandState("palette");
        ledgeHub?.switchTab("ai");
        openInboxPanel(targetId);
      };
    }

    document.getElementById("active-title").textContent = title;
    document.getElementById("active-subtitle").textContent =
      subtitle || `Notifikasi • Mengecil otomatis (${notifDurationSec}s)`;

    notifTrack?.classList.remove("hidden");

    // Ubah ke state-active DULU agar #view-active tampil (bukan display:none), baru mulai animasi progress bar!
    setIslandState("active");

    if (notifBar) {
      notifBar.style.transition = "none";
      notifBar.style.transform = "scaleX(1)";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!activeNotifMode) return;
          notifBar.style.transition = `transform ${durationMs}ms linear`;
          notifBar.style.transform = "scaleX(0)";
        });
      });
    }

    activeNotifTimer = setTimeout(() => {
      clearActiveNotifVisuals();
      if (document.getElementById("island")?.dataset.state === "active" && !liveVoiceActive) {
        setIslandState("idle");
      }
    }, durationMs);
    return;
  }

  // Tampilkan kapsul notifikasi melayang ringkas di bawah Dynamic Island
  const toast = document.getElementById("island-toast");
  const iconEl = document.getElementById("toast-icon");
  const titleEl = document.getElementById("toast-title");
  const subEl = document.getElementById("toast-sub");
  const barEl = document.getElementById("toast-bar");
  if (!toast) return;

  const toastDurationMs = Math.min(durationMs, variant === "err" ? 4000 : 2400);
  const cleanSub = String(subtitle || "").trim();
  toast.className = `island-toast ${variant}${cleanSub ? "" : " compact"}`;
  if (iconEl) iconEl.innerHTML = ALERT_SVG_ICONS[variant] || ALERT_SVG_ICONS.ok;
  if (titleEl) titleEl.textContent = title;
  if (subEl) {
    subEl.textContent = cleanSub;
    subEl.classList.toggle("hidden", !cleanSub);
  }
  if (barEl) {
    barEl.style.transition = "none";
    barEl.style.transform = "scaleX(1)";
    void barEl.offsetWidth;
    barEl.style.transition = `transform ${toastDurationMs}ms linear`;
    barEl.style.transform = "scaleX(0)";
  }

  if (toastTimer) clearTimeout(toastTimer);
  trackHitBoxForMs(320);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
    trackHitBoxForMs(150);
  }, toastDurationMs);
}

function showToast(message, type = "ok", subtitle = "", forceFase2 = false) {
  showIslandNotification(message, subtitle, type, forceFase2);
}

const activeStreamHandlers = new Map();

async function rpcStream(method, params = {}, onChunk = null, onAudioChunk = null) {
  if (typeof invoke === "function") {
    const reqId = rpcCounter++;
    activeStreamHandlers.set(reqId, { onChunk, onAudioChunk });
    try {
      return await invoke("rpc_call", { method, params, reqId });
    } finally {
      activeStreamHandlers.delete(reqId);
    }
  }

  const res = await fetch("/api/rpc-stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AiKu-Token": getSessionToken(),
    },
    body: JSON.stringify({ id: rpcCounter++, method, params }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalPayload = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineIdx;
    while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newlineIdx).trim();
      buffer = buffer.slice(newlineIdx + 1);
      if (!line) continue;
      const obj = JSON.parse(line);
      if (typeof obj.stream === "string") {
        onChunk?.(obj.stream);
      } else if (typeof obj.audio === "string") {
        onAudioChunk?.(obj.audio);
      } else if ("ok" in obj) {
        finalPayload = obj;
      }
    }
  }

  if (buffer.trim()) {
    const obj = JSON.parse(buffer.trim());
    if ("ok" in obj) finalPayload = obj;
  }

  if (!finalPayload || !finalPayload.ok) {
    throw new Error(finalPayload?.error || "Stream RPC gagal.");
  }
  return finalPayload.result;
}

async function rpc(method, params = {}) {
  if (typeof invoke === "function") {
    return invoke("rpc_call", { method, params });
  }
  const res = await fetch("/api/rpc", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-AiKu-Token": getSessionToken(),
    },
    body: JSON.stringify({ id: rpcCounter++, method, params }),
  });
  const payload = await res.json();
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `HTTP ${res.status}`);
  }
  return payload.result;
}

function syncLocalAiRamLiveControl(modelLoaded) {
  if (!modelLoaded) {
    window.aikuLiveControls?.remove("local-ai-ram");
    return;
  }
  window.aikuLiveControls?.upsert("local-ai-ram", {
    priority: 48,
    variant: "neutral",
    iconKey: "ai-ram-on",
    iconHtml: HOVER_SVG_ICONS.cpu,
    title: "AI Lokal Aktif",
    meta: "RAM",
    tip: "Model AI lokal sedang dimuat di RAM (otomatis dilepas setelah 2 menit idle)",
    onOpen: () => {
      setIslandState("palette");
      ledgeHub?.switchTab("ai");
    },
    actions: [
      {
        id: "unload",
        label: "Lepas RAM",
        tone: "amber",
        tip: "Kosongkan model AI lokal dari RAM sekarang (~2.5 GB hemat)",
        onClick: async () => {
          try {
            await rpc("unloadModel");
            if (typeof invoke === "function") {
              void invoke("trim_working_set").catch(() => {});
            }
            syncLocalAiRamLiveControl(false);
            showToast("RAM AI lokal berhasil dilepas!", "ok");
          } catch (err) {
            showToast(`Gagal melepas RAM AI: ${err}`, "err");
          }
        },
      },
    ],
  });
}

async function refreshStatus() {
  try {
    const status = await rpc("getStatus");

    latestStatusCache = status;
    currentSandboxRoot = status.primarySandbox;
    if (typeof status.notifDurationSec === "number") {
      notifDurationSec = status.notifDurationSec;
    }
    if (typeof status.hotkey === "string" && typeof invoke === "function") {
      void invoke("set_global_hotkey", { hotkey: status.hotkey }).catch(() => {});
    }
    const count = typeof status.fileCount === "number" ? status.fileCount : 0;

    if (lastKnownFileCount !== null && count !== lastKnownFileCount) {
      const diff = count - lastKnownFileCount;
      if (diff > 0 && document.getElementById("island")?.dataset.state === "idle") {
        showIslandNotification(
          `${diff} File Baru Terdeteksi`,
          `Total ${formatCompactCount(count)} file di folder terdaftar`,
          "info",
          true
        );
      }
    }
    lastKnownFileCount = count;

    document.getElementById("idle-file-count").textContent = formatCompactCount(count);
    if (!bootGreetingActive && timerRemainingSec === 0) {
      const hasAnyEngine = Boolean(status.modelReady || status.hasCloudProviders);
      document.getElementById("idle-label").textContent = hasAnyEngine ? "" : "Setup AI";
    }
    document.getElementById("inspector-sandbox").textContent = `Sandbox: ${status.primarySandbox}`;
    syncLocalAiRamLiveControl(Boolean(status.modelLoaded));
    updateWelcomeCard(status, count);
  } catch (err) {
    showToast(`Status error: ${err}`, "err");
  }
}

let suppressNextClick = false;

function initElasticJellyPhysics() {
  const wrapper = document.querySelector(".notch-wrapper");
  const island = document.getElementById("island");
  const earLeft = document.querySelector(".ear-left");
  const earRight = document.querySelector(".ear-right");
  if (!wrapper || !island) return;

  let dragging = false;
  let movedEnough = false;
  let startX = 0;
  let startY = 0;
  let lastDy = 0;
  let animFrameId = null;

  // State fisika membran kain karet (scale, shift, skew, 3D tilt, & intensitas lengkungan)
  let curSx = 1, curSy = 1, curTx = 0, curSkew = 0, curRotX = 0, curRotY = 0, curStretchX = 0, curStretchY = 0;
  let velSx = 0, velSy = 0, velTx = 0, velSkew = 0, velRotX = 0, velRotY = 0, velStretchX = 0, velStretchY = 0;

  function stopSpringLoop() {
    if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function applyRubberMembraneTransform() {
    const islandW = island.offsetWidth || 220;
    const islandH = island.offsetHeight || 36;
    const earBase = 14;
    const halfBaseW = islandW / 2 + earBase;

    // Pastikan hasil stretch + translate + skew tidak pernah melebihi batas kanvas window (anti-crop!)
    const maxHalfCanvas = Math.max(halfBaseW + 8, window.innerWidth / 2 - 14);
    const maxHeightCanvas = Math.max(islandH + 8, window.innerHeight - 14);

    const effSy = Math.min(curSy, maxHeightCanvas / Math.max(1, islandH));
    let effSx = curSx;
    let effTx = curTx;
    let effSkew = curSkew;

    const skewShift = islandH * effSy * Math.tan((Math.abs(effSkew) * Math.PI) / 180);
    const totalHalfReach = halfBaseW * effSx + Math.abs(effTx) + skewShift;
    if (totalHalfReach > maxHalfCanvas) {
      const availExtra = Math.max(0, maxHalfCanvas - halfBaseW);
      const wantedExtra = Math.max(0.001, halfBaseW * Math.max(0, effSx - 1) + Math.abs(effTx) + skewShift);
      const ratio = Math.min(1, availExtra / wantedExtra);
      if (effSx > 1) effSx = 1 + (effSx - 1) * ratio;
      effTx *= ratio;
      effSkew *= ratio;
    }

    wrapper.style.transformOrigin = "50% top";
    // Pure 2D transform: tepi atas terkunci 100% rapat di y=0 tanpa celah 1px & aman dari crop samping!
    wrapper.style.transform =
      `translateX(${effTx.toFixed(2)}px) scale(${effSx.toFixed(4)}, ${effSy.toFixed(4)}) skewX(${effSkew.toFixed(2)}deg)`;

    // Lengkungan sudut bawah elips asimetris seperti kain karet yang melar mengikuti titik tarikan
    const downPull = Math.max(0, curStretchY);
    const leftPull = Math.max(0, -curStretchX);
    const rightPull = Math.max(0, curStretchX);
    const tension = Math.min(1, Math.hypot(curStretchX, downPull));

    if (tension > 0.015) {
      const cs = getComputedStyle(island);
      const rawR = parseFloat(
        cs.getPropertyValue(island.dataset.state === "idle" ? "--island-idle-radius" : "--island-radius")
      );
      const baseR = Number.isFinite(rawR) ? rawR : island.dataset.state === "idle" ? 22 : 26;
      // Sisakan dinding vertikal lurus minimal (earBase + 2px) di atas agar telinga notch tidak pernah terpisah
      const maxCornerY = Math.max(baseR, islandH - (earBase + 2));
      const maxCornerX = Math.max(baseR, Math.floor(islandW * 0.35));

      const minR = Math.min(14, baseR);
      const lx = Math.max(minR, Math.min(maxCornerX, Math.round(baseR + downPull * 20 + leftPull * 32 - rightPull * 6)));
      const ly = Math.max(minR, Math.min(maxCornerY, Math.round(baseR + downPull * 36 + leftPull * 42 - rightPull * 4)));
      const rx = Math.max(minR, Math.min(maxCornerX, Math.round(baseR + downPull * 20 + rightPull * 32 - leftPull * 6)));
      const ry = Math.max(minR, Math.min(maxCornerY, Math.round(baseR + downPull * 36 + rightPull * 42 - leftPull * 4)));

      island.style.borderBottomLeftRadius = `${lx}px ${ly}px`;
      island.style.borderBottomRightRadius = `${rx}px ${ry}px`;
      island.style.boxShadow = `inset 0 -1.5px 0 rgba(255, 255, 255, ${(0.1 + tension * 0.18).toFixed(3)})`;

      // Telinga lengkung notch atas sudah ikut transform wrapper; batasi scale ekstra agar tidak melebihi sisi lurus
      const maxLeftEarSy = Math.max(0.85, Math.min(1.35, (islandH - ly) / earBase));
      const maxRightEarSy = Math.max(0.85, Math.min(1.35, (islandH - ry) / earBase));

      if (earLeft) {
        const elSx = 1 + leftPull * 0.35 + downPull * 0.12;
        const elSy = Math.min(maxLeftEarSy, 1 + downPull * 0.28 + leftPull * 0.15);
        earLeft.style.transform = `scale(${elSx.toFixed(3)}, ${elSy.toFixed(3)})`;
      }
      if (earRight) {
        const erSx = 1 + rightPull * 0.35 + downPull * 0.12;
        const erSy = Math.min(maxRightEarSy, 1 + downPull * 0.28 + rightPull * 0.15);
        earRight.style.transform = `scale(${erSx.toFixed(3)}, ${erSy.toFixed(3)})`;
      }
    } else {
      island.style.borderBottomLeftRadius = "";
      island.style.borderBottomRightRadius = "";
      island.style.boxShadow = "";
      if (earLeft) earLeft.style.transform = "";
      if (earRight) earRight.style.transform = "";
    }

    pushHitBox();
  }

  function runBalloonSpringBounce() {
    stopSpringLoop();
    const stiffness = 285;
    const damping = 8.4;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;

      // Hukum Hooke teredam (damped harmonic oscillator) -> membal kenyal seperti kain karet!
      velSx += ((1 - curSx) * stiffness - velSx * damping) * dt;
      velSy += ((1 - curSy) * stiffness - velSy * damping) * dt;
      velTx += ((0 - curTx) * stiffness - velTx * damping) * dt;
      velSkew += ((0 - curSkew) * stiffness - velSkew * damping) * dt;
      velRotX += ((0 - curRotX) * stiffness - velRotX * damping) * dt;
      velRotY += ((0 - curRotY) * stiffness - velRotY * damping) * dt;
      velStretchX += ((0 - curStretchX) * stiffness - velStretchX * damping) * dt;
      velStretchY += ((0 - curStretchY) * stiffness - velStretchY * damping) * dt;

      curSx += velSx * dt;
      curSy += velSy * dt;
      curTx += velTx * dt;
      curSkew += velSkew * dt;
      curRotX += velRotX * dt;
      curRotY += velRotY * dt;
      curStretchX += velStretchX * dt;
      curStretchY += velStretchY * dt;

      applyRubberMembraneTransform();

      const energy =
        Math.abs(1 - curSx) + Math.abs(1 - curSy) + Math.abs(curTx) * 0.01 +
        Math.abs(curSkew) * 0.015 + Math.abs(curStretchX) * 0.08 + Math.abs(curStretchY) * 0.08 +
        Math.abs(velSx) * 0.05 + Math.abs(velSy) * 0.05;

      if (energy > 0.002) {
        animFrameId = requestAnimationFrame(tick);
      } else {
        curSx = 1; curSy = 1; curTx = 0; curSkew = 0;
        curRotX = 0; curRotY = 0; curStretchX = 0; curStretchY = 0;
        velSx = 0; velSy = 0; velTx = 0; velSkew = 0;
        velRotX = 0; velRotY = 0; velStretchX = 0; velStretchY = 0;
        resetBalloonVisuals();
        animFrameId = null;
        pushHitBox(false);
      }
    };

    animFrameId = requestAnimationFrame(tick);
  }

  let activePointerId = null;

  function isPointerInStretchEdgeZone(e) {
    if (window.aikuMotionPrefs && !window.aikuMotionPrefs.isRubberEnabled()) {
      return false;
    }
    if (
      e.target?.closest?.(
        "input, select, button, textarea, canvas, a, label, [role='button'], [role='tab'], .sr-snip-card"
      )
    ) {
      return false;
    }
    if (e.target?.closest?.(".ear-left, .ear-right")) {
      return true;
    }
    const rect = island.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const edgeThickness = island.dataset.state === "idle" ? 11 : 15;
    const distLeft = e.clientX - rect.left;
    const distRight = rect.right - e.clientX;
    const distBottom = rect.bottom - e.clientY;
    const nearLeft = distLeft >= -18 && distLeft <= edgeThickness;
    const nearRight = distRight >= -18 && distRight <= edgeThickness;
    const nearBottom = distBottom >= -6 && distBottom <= edgeThickness;
    return nearLeft || nearRight || nearBottom;
  }

  wrapper.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (!isPointerInStretchEdgeZone(e)) return;
    stopSpringLoop();
    dragging = true;
    movedEnough = false;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    lastDy = 0;
  });

  wrapper.addEventListener("pointermove", (e) => {
    if (!dragging) {
      island.classList.toggle("edge-grab-ready", isPointerInStretchEdgeZone(e));
      return;
    }
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!movedEnough && Math.hypot(dx, dy) < 8) return;

    if (!movedEnough) {
      movedEnough = true;
      currentStretchDragging = true;
      island.classList.remove("edge-grab-ready");
      if (activePointerId !== null) {
        try {
          wrapper.setPointerCapture(activePointerId);
        } catch {}
      }
    }
    lastDy = dy;
    wrapper.classList.add("stretching");

    // Efek tarik kain karet yang sangat elastis & 100% mengikuti arah kursor
    const pullY = Math.max(-34, Math.min(200, dy));
    const pullX = Math.max(-210, Math.min(210, dx));

    const downFactor = Math.tanh(Math.max(0, pullY) / 105);
    const upFactor = Math.tanh(Math.max(0, -pullY) / 48);
    const signedX = Math.tanh(pullX / 125);
    const sideFactor = Math.abs(signedX);

    // Volume-preserving rubber fabric physics:
    // - Tarik ke bawah -> melar vertikal tinggi (hingga 1.46x) & pinggang sedikit menyempit seperti kain karet
    // - Tarik ke kanan/kiri -> condong (skewX positif) & bergeser mulus MENGIKUTI arah kursor
    curSy = 1 + downFactor * 0.46 - upFactor * 0.18 - sideFactor * 0.06;
    curSx = 1 + sideFactor * 0.24 - downFactor * 0.13 + upFactor * 0.09;
    curTx = signedX * 44;
    curSkew = signedX * 11.5;
    curRotX = downFactor * 4.5 - upFactor * 2.5;
    curRotY = signedX * 5.5;
    curStretchX = signedX;
    curStretchY = downFactor;

    applyRubberMembraneTransform();
  });

  const endStretch = () => {
    if (!dragging) return;
    dragging = false;
    currentStretchDragging = false;
    activePointerId = null;
    wrapper.classList.remove("stretching");

    if (movedEnough) {
      suppressNextClick = true;
      setTimeout(() => {
        suppressNextClick = false;
      }, 130);

      runBalloonSpringBounce();

      if (island.dataset.state === "idle" && lastDy > 56) {
        setIslandState("palette");
      } else if (island.dataset.state !== "idle" && lastDy < -26) {
        setIslandState("idle");
      }
    } else {
      pushHitBox(false);
    }
  };

  wrapper.addEventListener("pointerleave", () => {
    island.classList.remove("edge-grab-ready");
  });
  wrapper.addEventListener("pointerup", endStretch);
  wrapper.addEventListener("pointercancel", endStretch);
  window.addEventListener("pointerup", endStretch);
  window.addEventListener("blur", () => {
    dragging = false;
    currentStretchDragging = false;
    activePointerId = null;
    stopSpringLoop();
    curSx = 1; curSy = 1; curTx = 0; curSkew = 0;
    curRotX = 0; curRotY = 0; curStretchX = 0; curStretchY = 0;
    velSx = 0; velSy = 0; velTx = 0; velSkew = 0;
    velRotX = 0; velRotY = 0; velStretchX = 0; velStretchY = 0;
    resetBalloonVisuals();
    pushHitBox(false);
  });
}

function showActiveCapsule(title, subtitle = "Offline Local AI • Qwen 0.5B") {
  if (activeNotifTimer) {
    clearTimeout(activeNotifTimer);
    activeNotifTimer = null;
  }
  activeNotifMode = false;
  document.getElementById("active-notif-visual")?.classList.add("hidden");
  document.getElementById("active-notif-track")?.classList.add("hidden");
  document.getElementById("active-voice-visual")?.classList.remove("hidden");
  document.getElementById("active-title").textContent = title;
  document.getElementById("active-subtitle").textContent = subtitle;
  setIslandState("active");
}

function appendPaletteMessage(role, text, files = null, animate = false, meta = null) {
  const stream = document.getElementById("palette-chat-stream");
  stream.classList.remove("hidden");

  const div = document.createElement("div");
  div.className = `msg ${role === "user" ? "msg-user" : "msg-ai"}`;

  let bodyEl;
  if (role === "assistant" && chatStyle === "gemini") {
    const row = document.createElement("div");
    row.className = "gemini-ai-row";
    row.innerHTML = AIKU_ACOUSTIC_LOGO_SVG;
    bodyEl = document.createElement("div");
    bodyEl.className = "gemini-ai-content";
    row.appendChild(bodyEl);
    div.appendChild(row);
  } else {
    bodyEl = document.createElement("div");
    div.appendChild(bodyEl);
  }

  const formatFileSizeBytes = (b) => {
    const num = Number(b) || 0;
    if (num <= 0) return "Cloud";
    if (num >= 1024 * 1024 * 1024) return `${(num / 1024 ** 3).toFixed(2)} GB`;
    if (num >= 1024 * 1024) return `${(num / 1024 ** 2).toFixed(1)} MB`;
    if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${num} B`;
  };

  const attachExtras = () => {
    if (files && files.length > 0) {
      const list = document.createElement("div");
      list.className = "mini-file-list";
      list.innerHTML = files
        .map(
          (f) => `
            <div class="mini-file-row mono">
              <span class="truncate">${escapeHtml(f.relativePath)}</span>
              <span class="text-muted">${formatFileSizeBytes(f.sizeBytes)}</span>
            </div>
          `
        )
        .join("");
      div.appendChild(list);
    }
    if (role === "assistant" && text.length > 12) {
      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const speakBtn = document.createElement("button");
      speakBtn.type = "button";
      speakBtn.className = "msg-copy-btn mono";
      speakBtn.innerHTML = `<svg class="icon-inline-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px;margin-right:3px"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>Bacakan`;
      speakBtn.addEventListener("click", () => {
        speakText(text);
      });

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "msg-copy-btn mono";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text.replace(/\*\*([^*]+)\*\*/g, "$1"));
          copyBtn.textContent = "Copied";
          setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
        } catch {
          showToast("Gagal menyalin.", "err");
        }
      });

      actions.appendChild(speakBtn);
      actions.appendChild(copyBtn);
      if (meta && meta.engineLabel) {
        const metaSpan = document.createElement("span");
        metaSpan.className = "msg-meta-tag mono";
        const sec = (Math.max(40, Number(meta.latencyMs) || 300) / 1000).toFixed(1).replace(".", ",");
        const failInfo = meta.failoverCount > 0 ? ` · failover ${meta.failoverCount}` : "";
        metaSpan.textContent = `${sec} dtk · ${meta.engineLabel}${failInfo}`;
        actions.appendChild(metaSpan);
      }
      div.appendChild(actions);
    }
    stream.scrollTop = stream.scrollHeight;
  };

  stream.appendChild(div);
  syncWelcomeVisibility();

  if (role === "assistant" && animate) {
    div.classList.add("typing");
    const tokens = text.split(/(\s+)/);
    let idx = 0;
    let built = "";
    const step = () => {
      built += tokens.slice(idx, idx + 2).join("");
      idx += 2;
      bodyEl.innerHTML = `${formatSimpleMarkdown(built)}<span class="ai-caret"></span>`;
      stream.scrollTop = stream.scrollHeight;
      if (idx < tokens.length) {
        setTimeout(step, 24);
      } else {
        bodyEl.innerHTML = formatSimpleMarkdown(text);
        div.classList.remove("typing");
        attachExtras();
      }
    };
    step();
  } else {
    bodyEl.innerHTML = role === "assistant" ? formatSimpleMarkdown(text) : escapeHtml(text);
    attachExtras();
  }
}

let inspectorSelectedIds = new Set();
let inspectorFilterMode = "all"; // "all" | "DUPLICATE" | "OLD_INSTALLER" | "ORGANIZE"
let inspectorSearchQuery = "";
let inspectorRenderLimit = 60;

function formatInspectorBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "0 B";
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${n} B`;
}

function splitDirAndBase(relPath) {
  const norm = String(relPath || "").replaceAll("\\", "/");
  const idx = norm.lastIndexOf("/");
  if (idx === -1) {
    return { folder: "Folder Utama", baseName: norm };
  }
  return {
    folder: norm.slice(0, idx),
    baseName: norm.slice(idx + 1),
  };
}

/**
 * Menyorot bagian nama file yang berbeda (mis. angka di ujung " (1)", "_2", "v3")
 * agar pengguna langsung melihat perbedaan nama secara presisi tanpa terpotong "...".
 */
function renderHighlightedFileName(name, peerName) {
  const a = String(name || "");
  const b = String(peerName || "");
  if (!b || a === b) return escapeHtml(a);

  let prefixLen = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefixLen < minLen && a[prefixLen] === b[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    a[a.length - 1 - suffixLen] === b[b.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const head = a.slice(0, prefixLen);
  const diff = a.slice(prefixLen, a.length - suffixLen);
  const tail = suffixLen > 0 ? a.slice(a.length - suffixLen) : "";
  if (!diff) return escapeHtml(a);
  return `${escapeHtml(head)}<mark class="name-diff-hl">${escapeHtml(diff)}</mark>${escapeHtml(tail)}`;
}

let activeCompareOpId = null;

function closeInlineFileCompare() {
  activeCompareOpId = null;
  document.getElementById("inspector-compare-panel")?.classList.add("hidden");
  document.getElementById("inspector-list")?.classList.remove("hidden");
  const toolbarEl = document.getElementById("inspector-toolbar");
  if (toolbarEl && (activePlan?.operations?.length || 0) > 0) {
    toolbarEl.style.display = "flex";
  }
  trackHitBoxForMs(240);
}

function formatIsoShortDate(isoStr) {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr || "-";
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoStr || "-";
  }
}

async function openInlineFileCompare(leftPath, rightPath, opId) {
  const panel = document.getElementById("inspector-compare-panel");
  const listEl = document.getElementById("inspector-list");
  const toolbarEl = document.getElementById("inspector-toolbar");
  const verdictEl = document.getElementById("insp-cmp-verdict");
  const subEl = document.getElementById("insp-cmp-verdict-sub");
  const bodyEl = document.getElementById("insp-cmp-body");
  const cmpChk = document.getElementById("insp-cmp-checkbox");
  const cmpToggleLbl = document.getElementById("insp-cmp-toggle-label");
  const hashNoteEl = document.getElementById("insp-cmp-hash-note");
  if (!panel || !listEl || !bodyEl) return;

  activeCompareOpId = opId;
  listEl.classList.add("hidden");
  if (toolbarEl) toolbarEl.style.display = "none";
  panel.classList.remove("hidden");

  if (verdictEl) {
    verdictEl.className = "insp-cmp-verdict mono";
    verdictEl.textContent = "Memeriksa setiap byte kedua file...";
  }
  if (subEl) subEl.textContent = "Membaca isi file langsung di dalam sandbox aman...";
  bodyEl.innerHTML = `<div class="insp-empty-box" style="grid-column:1/-1">Memuat pratinjau isi File 1 &amp; File 2...</div>`;
  trackHitBoxForMs(280);

  const syncCompareCheckbox = () => {
    if (!cmpChk || !activeCompareOpId) return;
    const isChecked = inspectorSelectedIds.has(activeCompareOpId);
    cmpChk.checked = isChecked;
    if (cmpToggleLbl) {
      cmpToggleLbl.textContent = isChecked
        ? "File 2 dicentang untuk pindah ke _AI_Karantina"
        : "File 2 dibiarkan (tidak dipindahkan)";
    }
  };
  syncCompareCheckbox();

  if (cmpChk) {
    cmpChk.onchange = () => {
      if (!activeCompareOpId) return;
      if (cmpChk.checked) inspectorSelectedIds.add(activeCompareOpId);
      else inspectorSelectedIds.delete(activeCompareOpId);
      syncCompareCheckbox();
      renderInspectorOperationsList();
    };
  }

  try {
    const res = await rpc("previewCompareFiles", { leftPath, rightPath });
    if (verdictEl) {
      verdictEl.className = `insp-cmp-verdict mono ${res.byteIdentical ? "is-match" : "is-diff"}`;
      verdictEl.textContent = res.byteIdentical
        ? "✓ 100% IDENTIK BYTE-PER-BYTE"
        : "✗ ISI FILE BERBEDA!";
    }
    if (subEl) {
      subEl.textContent = res.verdictDetail || "";
    }
    if (hashNoteEl) {
      hashNoteEl.textContent = `SHA-256: ${String(res.left?.sha256 || "").slice(0, 16)}…`;
    }

    const renderPane = (snap, peerName, isKeep) => {
      const rel = toRelative(snap.path, currentSandboxRoot);
      const parts = splitDirAndBase(rel);
      let contentHtml = "";
      if (snap.previewKind === "image" && snap.imageDataUrl) {
        contentHtml = `<div class="insp-cmp-img-wrap"><img src="${snap.imageDataUrl}" alt="${escapeHtml(snap.fileName)}" /></div>`;
      } else if (snap.previewKind === "text") {
        const txt = snap.textPreview || "(File teks kosong)";
        const truncNote = snap.truncated ? "\n\n... (menampilkan 16 KB pertama; seluruh byte sudah diverifikasi)" : "";
        contentHtml = `<pre class="insp-cmp-text-pre mono">${escapeHtml(txt + truncNote)}</pre>`;
      } else {
        contentHtml = `
          <div class="insp-cmp-bin-box mono">
            <div><strong>Ukuran Exact:</strong> ${Number(snap.sizeBytes || 0).toLocaleString("id-ID")} byte</div>
            <div><strong>SHA-256 Penuh:</strong> ${escapeHtml(snap.sha256 || "")}</div>
            ${snap.note ? `<div style="margin-top:4px;color:#d4d4d8">${escapeHtml(snap.note)}</div>` : ""}
          </div>
        `;
      }

      return `
        <div class="insp-cmp-pane ${isKeep ? "pane-keep" : ""}">
          <div class="insp-col-role ${isKeep ? "role-keep" : "role-move"}">
            <span>${isKeep ? "✓ FILE 1 · TETAP DISIMPAN" : "FILE 2 · SALINAN KEMBAR"}</span>
            <span class="mono">${formatInspectorBytes(snap.sizeBytes)}</span>
          </div>
          <div class="insp-file-name">${renderHighlightedFileName(snap.fileName, peerName)}</div>
          <div class="insp-cmp-meta mono">
            <span>Folder: ${escapeHtml(parts.folder)}</span>
            <span>·</span>
            <span>${escapeHtml(formatIsoShortDate(snap.modifiedAt))}</span>
          </div>
          ${contentHtml}
        </div>
      `;
    };

    bodyEl.innerHTML =
      renderPane(res.left, res.right.fileName, true) +
      renderPane(res.right, res.left.fileName, false);
    trackHitBoxForMs(320);
  } catch (err) {
    if (verdictEl) {
      verdictEl.className = "insp-cmp-verdict mono is-diff";
      verdictEl.textContent = "Gagal Memuat Pratinjau";
    }
    if (subEl) subEl.textContent = String(err);
    bodyEl.innerHTML = `<div class="insp-empty-box" style="grid-column:1/-1">${escapeHtml(String(err))}</div>`;
  }
}

function classifyInspectorOp(op) {
  if (op.issueKind) return op.issueKind;
  if (op.origin === "HYGIENE_QUARANTINE") {
    return /duplikat|salinan identik/i.test(op.reason || "") ? "DUPLICATE" : "OLD_INSTALLER";
  }
  return op.action === "RENAME" ? "SMART_RENAME" : "ORGANIZE_CATEGORY";
}

function matchesInspectorFilter(op) {
  const kind = classifyInspectorOp(op);
  if (inspectorFilterMode === "DUPLICATE" && kind !== "DUPLICATE") return false;
  if (inspectorFilterMode === "OLD_INSTALLER" && kind !== "OLD_INSTALLER") return false;
  if (
    inspectorFilterMode === "ORGANIZE" &&
    kind !== "ORGANIZE_CATEGORY" &&
    kind !== "SMART_RENAME"
  ) {
    return false;
  }
  if (inspectorSearchQuery) {
    const q = inspectorSearchQuery.toLowerCase();
    const hay = `${op.source} ${op.destination} ${op.duplicateOf || ""} ${op.reason || ""}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function syncInspectorSummaryBar() {
  const ops = activePlan?.operations || [];
  let selectedCount = 0;
  let selectedBytes = 0;
  for (const op of ops) {
    if (inspectorSelectedIds.has(op.id)) {
      selectedCount += 1;
      selectedBytes += Number(op.sizeBytes) || 0;
    }
  }

  const metaEl = document.getElementById("inspector-meta");
  if (metaEl) {
    metaEl.textContent =
      ops.length === 0
        ? "Bersih · 0 file"
        : `${selectedCount} dipilih dari ${ops.length} file · ${formatInspectorBytes(selectedBytes)}`;
  }

  const applyBtn = document.getElementById("btn-inspector-apply");
  if (applyBtn) {
    applyBtn.disabled = selectedCount === 0;
    if (ops.length === 0) {
      applyBtn.textContent = "Tidak Ada Perubahan";
    } else if (selectedCount === 0) {
      applyBtn.textContent = "Pilih Minimal 1 File";
    } else {
      applyBtn.textContent = `Pindahkan ${selectedCount} File (${formatInspectorBytes(selectedBytes)})`;
    }
  }

  const visibleOps = ops.filter(matchesInspectorFilter);
  const allVisibleSelected =
    visibleOps.length > 0 && visibleOps.every((op) => inspectorSelectedIds.has(op.id));
  const toggleAllBtn = document.getElementById("btn-inspector-toggle-all");
  if (toggleAllBtn) {
    toggleAllBtn.textContent = allVisibleSelected ? "Lepas Pilihan" : "Pilih Semua";
    toggleAllBtn.style.display = ops.length > 0 ? "" : "none";
  }
}

function renderInspectorFilterPills() {
  const pillsWrap = document.getElementById("inspector-filter-pills");
  if (!pillsWrap) return;
  const ops = activePlan?.operations || [];
  const dupCount = ops.filter((o) => classifyInspectorOp(o) === "DUPLICATE").length;
  const instCount = ops.filter((o) => classifyInspectorOp(o) === "OLD_INSTALLER").length;
  const orgCount = ops.filter((o) => {
    const k = classifyInspectorOp(o);
    return k === "ORGANIZE_CATEGORY" || k === "SMART_RENAME";
  }).length;

  const items = [{ id: "all", label: `Semua (${ops.length})` }];
  if (dupCount > 0) items.push({ id: "DUPLICATE", label: `File Kembar · ${dupCount}` });
  if (instCount > 0) items.push({ id: "OLD_INSTALLER", label: `Installer Lama · ${instCount}` });
  if (orgCount > 0) items.push({ id: "ORGANIZE", label: `Rapikan Folder · ${orgCount}` });

  pillsWrap.innerHTML = "";
  items.forEach((it) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `quiet-seg-btn${inspectorFilterMode === it.id ? " active" : ""}`;
    btn.textContent = it.label;
    btn.addEventListener("click", () => {
      inspectorFilterMode = it.id;
      inspectorRenderLimit = 60;
      renderInspectorFilterPills();
      renderInspectorOperationsList();
    });
    pillsWrap.appendChild(btn);
  });
}

function renderInspectorOperationsList() {
  const list = document.getElementById("inspector-list");
  if (!list) return;
  list.innerHTML = "";

  const allOps = activePlan?.operations || [];
  if (allOps.length === 0) {
    list.innerHTML = `<div class="insp-empty-box">Folder sudah bersih &amp; rapi — tidak ditemukan file kembar maupun installer usang yang perlu dipindahkan.</div>`;
    syncInspectorSummaryBar();
    return;
  }

  const filtered = allOps.filter(matchesInspectorFilter);
  if (filtered.length === 0) {
    list.innerHTML = `<div class="insp-empty-box">Tidak ada file yang cocok dengan filter atau pencarian saat ini.</div>`;
    syncInspectorSummaryBar();
    return;
  }

  // Kelompokkan DUPLICATE berdasarkan file asli (duplicateOf / groupKey) agar user tahu persis file mana yang dipertahankan!
  const dupGroups = new Map();
  const singleOps = [];

  for (const op of filtered) {
    const kind = classifyInspectorOp(op);
    if (kind === "DUPLICATE") {
      const key = op.duplicateOf || op.groupKey || op.reason || op.id;
      if (!dupGroups.has(key)) {
        dupGroups.set(key, {
          canonicalPath: op.duplicateOf || "",
          items: [],
        });
      }
      dupGroups.get(key).items.push(op);
    } else {
      singleOps.push(op);
    }
  }

  let renderedCount = 0;

  if (dupGroups.size > 0) {
    const guide = document.createElement("div");
    guide.className = "insp-guide-banner";
    guide.innerHTML = `<span>Cara baca: Kotak <strong>Kiri (Hijau)</strong> adalah file utama yang <strong>tetap aman disimpan</strong>. Kotak <strong>Kanan</strong> adalah kembarannya (isi 100% sama persis) yang dicentang untuk dipindah ke <strong>_AI_Karantina</strong>.</span>`;
    list.appendChild(guide);
  }

  // 1. Render Kartu Grup File Kembar (Bersebelahan KIRI = KANAN agar langsung jelas mana kembar dengan mana!)
  let pairIndex = 0;
  for (const [, group] of dupGroups) {
    if (renderedCount >= inspectorRenderLimit) break;
    pairIndex += 1;
    const card = document.createElement("div");
    card.className = "insp-group-card";

    const keptRel = group.canonicalPath
      ? toRelative(group.canonicalPath, currentSandboxRoot)
      : "File asli tertua";
    const keptParts = splitDirAndBase(keptRel);
    const totalDupBytes = group.items.reduce((acc, it) => acc + (Number(it.sizeBytes) || 0), 0);
    const totalCopies = group.items.length + 1;

    card.innerHTML = `
      <div class="insp-group-head">
        <div class="insp-badge-row">
          <span class="insp-tag tag-dup mono">PASANGAN KEMBAR #${pairIndex}</span>
          <span class="insp-size-pill">Ditemukan ${totalCopies} file yang isinya 100% sama persis</span>
        </div>
        <span class="insp-size-pill mono">Hemat ${formatInspectorBytes(totalDupBytes)}</span>
      </div>
      <div class="insp-compare-grid">
        <div class="insp-col-kept" title="Lokasi lengkap: ${escapeHtml(keptRel)}">
          <div class="insp-col-role role-keep">
            <span>✓ FILE 1 · TETAP DISIMPAN</span>
          </div>
          <div class="insp-file-name">${renderHighlightedFileName(keptParts.baseName, splitDirAndBase(toRelative(group.items[0]?.source || "", currentSandboxRoot)).baseName)}</div>
          <div class="insp-folder-pill">Folder: <strong>${escapeHtml(keptParts.folder)}</strong></div>
        </div>

        <div class="insp-eq-bridge" title="Kedua file memiliki isi byte SHA-256 yang 100% identik">
          <div class="insp-eq-circle">=</div>
          <span class="insp-eq-txt">SAMA</span>
        </div>

        <div class="insp-dup-children"></div>
      </div>
    `;

    const childrenWrap = card.querySelector(".insp-dup-children");
    group.items.forEach((op, dupIdx) => {
      renderedCount += 1;
      const relSrc = toRelative(op.source, currentSandboxRoot);
      const srcParts = splitDirAndBase(relSrc);
      const checked = inspectorSelectedIds.has(op.id);
      const fileNum = dupIdx + 2;

      const row = document.createElement("label");
      row.className = `insp-check-row${checked ? "" : " is-unchecked"}`;
      row.title = `Lokasi lengkap: ${relSrc} (Akan dipindah ke _AI_Karantina jika dicentang)`;
      row.innerHTML = `
        <div class="insp-col-role role-move">
          <span>${checked ? "DIPINDAHKAN KE KARANTINA" : "DIBIARKAN (TIDAK DIPINDAH)"} · FILE ${fileNum}</span>
          <span class="mono">${formatInspectorBytes(op.sizeBytes)}</span>
        </div>
        <div class="insp-check-left">
          <input type="checkbox" class="insp-checkbox" ${checked ? "checked" : ""} />
          <div class="insp-file-info">
            <div class="insp-file-name">${renderHighlightedFileName(srcParts.baseName, keptParts.baseName)}</div>
            <div class="insp-preview-row-actions">
              <div class="insp-folder-pill">Folder: <strong>${escapeHtml(srcParts.folder)}</strong></div>
              ${
                group.canonicalPath
                  ? `<button type="button" class="btn-insp-preview">Bandingkan Isi</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;
      const cb = row.querySelector(".insp-checkbox");
      const roleSpan = row.querySelector(".role-move span");
      cb?.addEventListener("change", () => {
        if (cb.checked) inspectorSelectedIds.add(op.id);
        else inspectorSelectedIds.delete(op.id);
        row.classList.toggle("is-unchecked", !cb.checked);
        if (roleSpan) {
          roleSpan.textContent = `${cb.checked ? "DIPINDAHKAN KE KARANTINA" : "DIBIARKAN (TIDAK DIPINDAH)"} · FILE ${fileNum}`;
        }
        syncInspectorSummaryBar();
      });
      row.querySelector(".btn-insp-preview")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        void openInlineFileCompare(group.canonicalPath, op.source, op.id);
      });
      childrenWrap?.appendChild(row);
    });

    list.appendChild(card);
  }

  // 2. Render Kartu Installer Lama / Perapian Kategori
  for (const op of singleOps) {
    if (renderedCount >= inspectorRenderLimit) break;
    renderedCount += 1;

    const kind = classifyInspectorOp(op);
    const relSrc = toRelative(op.source, currentSandboxRoot);
    const srcParts = splitDirAndBase(relSrc);
    const relDst = toRelative(op.destination, currentSandboxRoot);
    const checked = inspectorSelectedIds.has(op.id);

    const isInstaller = kind === "OLD_INSTALLER";
    const tagClass = isInstaller ? "tag-inst" : "tag-org";
    const tagLabel = isInstaller
      ? `INSTALLER LAMA${op.ageDays ? ` · ${op.ageDays} HARI` : ""}`
      : op.action === "RENAME"
        ? "UBAH NAMA RAPI"
        : "RAPIKAN KE KATEGORI";

    const subExplain = isInstaller
      ? `Dari ${srcParts.folder} → Pindah aman ke ${relDst}`
      : `Dari ${srcParts.folder} → Tujuan: ${relDst}${op.reason ? ` (${op.reason})` : ""}`;

    const card = document.createElement("label");
    card.className = `insp-item-card${checked ? "" : " is-unchecked"}`;
    card.style.cursor = "pointer";
    card.innerHTML = `
      <div class="insp-check-left">
        <input type="checkbox" class="insp-checkbox" ${checked ? "checked" : ""} />
        <div class="insp-file-info">
          <div class="insp-group-head">
            <span class="insp-file-name" title="${escapeHtml(relSrc)}">${escapeHtml(srcParts.baseName)}</span>
            <div class="insp-badge-row">
              <span class="insp-tag ${tagClass} mono">${escapeHtml(tagLabel)}</span>
              <span class="insp-size-pill mono">${formatInspectorBytes(op.sizeBytes)}</span>
            </div>
          </div>
          <div class="insp-file-sub mono" title="${escapeHtml(subExplain)}">${escapeHtml(subExplain)}</div>
        </div>
      </div>
    `;

    const cb = card.querySelector(".insp-checkbox");
    cb?.addEventListener("change", () => {
      if (cb.checked) inspectorSelectedIds.add(op.id);
      else inspectorSelectedIds.delete(op.id);
      card.classList.toggle("is-unchecked", !cb.checked);
      syncInspectorSummaryBar();
    });

    list.appendChild(card);
  }

  if (filtered.length > renderedCount) {
    const moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "pill-btn-muted mono insp-more-btn";
    moreBtn.textContent = `Tampilkan ${Math.min(60, filtered.length - renderedCount)} lagi (sisa ${filtered.length - renderedCount} file)`;
    moreBtn.addEventListener("click", () => {
      inspectorRenderLimit += 60;
      renderInspectorOperationsList();
    });
    list.appendChild(moreBtn);
  }

  syncInspectorSummaryBar();
  trackHitBoxForMs(260);
}

function openInspectorWithPlan(plan, sandboxRoot, title = "Pratinjau Perapian Aman") {
  activePlan = plan;
  currentSandboxRoot = sandboxRoot || currentSandboxRoot;

  const ops = plan?.operations || [];
  const hasDuplicates = ops.some((o) => classifyInspectorOp(o) === "DUPLICATE");
  const hasInstallers = ops.some((o) => classifyInspectorOp(o) === "OLD_INSTALLER");

  // Default cerdas: centang semua item yang diusulkan, dan jika ada duplikat + installer sekaligus, buka di tab Semua dengan grup jelas
  inspectorSelectedIds = new Set(ops.map((o) => o.id));
  inspectorFilterMode = "all";
  inspectorSearchQuery = "";
  inspectorRenderLimit = 60;

  const searchInp = document.getElementById("inspector-search");
  if (searchInp) {
    searchInp.value = "";
    searchInp.style.display = ops.length > 4 ? "" : "none";
  }

  const friendlyTitle =
    hasDuplicates || hasInstallers
      ? "Pratinjau File Kembar & Installer Lama"
      : title === "Safe Dry-Run Preview"
        ? "Pratinjau Perapian Folder"
        : title;

  document.getElementById("inspector-title").textContent = friendlyTitle;
  document.getElementById("inspector-sandbox").textContent = `Folder: ${currentSandboxRoot}`;

  const toolbarEl = document.getElementById("inspector-toolbar");
  if (toolbarEl) {
    toolbarEl.style.display = ops.length > 0 ? "flex" : "none";
  }

  closeInlineFileCompare();
  renderInspectorFilterPills();
  renderInspectorOperationsList();
  setIslandState("inspector");
}

let currentAvailableModels = [];
let downloadPollTimer = null;

function startDownloadProgressPolling() {
  if (downloadPollTimer) return;
  downloadPollTimer = setInterval(async () => {
    try {
      const status = await rpc("getStatus");
      const dl = status.activeDownload;
      const btn = document.getElementById("btn-download-model");
      const idleLabel = document.getElementById("idle-label");

      const wrap = document.getElementById("download-progress-wrap");
      const nameEl = document.getElementById("dl-progress-name");
      const statsEl = document.getElementById("dl-progress-stats");
      const fillEl = document.getElementById("dl-progress-fill");

      if (!dl) {
        window.aikuLiveControls?.remove("model-dl");
        wrap?.classList.add("hidden");
        clearInterval(downloadPollTimer);
        downloadPollTimer = null;
        return;
      }

      if (dl.status === "downloading") {
        const mb = (dl.downloadedBytes / (1024 * 1024)).toFixed(1);
        const totalMb = dl.totalBytes ? (dl.totalBytes / (1024 * 1024)).toFixed(0) : null;
        const pctNum = dl.percent !== null ? Math.min(100, Math.max(0, dl.percent)) : 0;
        const pctLabel = dl.percent !== null ? `${pctNum.toFixed(1)}%` : `${mb} MB`;

        wrap?.classList.remove("hidden");
        if (nameEl) nameEl.textContent = dl.fileName;
        if (statsEl) statsEl.textContent = totalMb ? `${mb} / ${totalMb} MB (${pctLabel})` : `${mb} MB`;
        if (fillEl) fillEl.style.width = `${dl.percent !== null ? pctNum : 15}%`;

        if (btn) {
          btn.disabled = true;
          btn.textContent = `DL ${Math.round(pctNum)}%`;
        }
        if (idleLabel && timerRemainingSec === 0) {
          idleLabel.textContent = `DL ${Math.round(pctNum)}%`;
        }
        window.aikuLiveControls?.upsert("model-dl", {
          priority: 45,
          variant: "neutral",
          iconKey: "dl-on",
          iconHtml: HOVER_SVG_ICONS.cpu,
          title: "Unduh AI",
          meta: `${Math.round(pctNum)}%`,
          tip: `Mengunduh ${dl.fileName}`,
          onOpen: () => void openSecurityDrawer("sandbox"),
          actions: [
            {
              id: "open",
              label: "Lihat",
              tone: "default",
              onClick: () => void openSecurityDrawer("sandbox"),
            },
          ],
        });
      } else if (dl.status === "done") {
        window.aikuLiveControls?.remove("model-dl");
        if (fillEl) fillEl.style.width = "100%";
        if (statsEl) statsEl.textContent = "100% • Selesai";
        setTimeout(() => wrap?.classList.add("hidden"), 2000);
        clearInterval(downloadPollTimer);
        downloadPollTimer = null;
        showToast(`Model ${dl.fileName} selesai diunduh & siap offline!`, "ok");
        await refreshStatus();
        if (document.getElementById("island")?.dataset.state === "security") {
          await openSecurityDrawer("sandbox");
        }
      } else if (dl.status === "error") {
        window.aikuLiveControls?.remove("model-dl");
        wrap?.classList.add("hidden");
        clearInterval(downloadPollTimer);
        downloadPollTimer = null;
        showToast(`Download gagal: ${dl.error || "Network error"}`, "err");
        await refreshStatus();
        updateDownloadModelButton();
      }
    } catch {}
  }, 1500);
}

function updateDownloadModelButton() {
  const select = document.getElementById("settings-model");
  const btn = document.getElementById("btn-download-model");
  if (!select || !btn) return;

  const selected = currentAvailableModels.find((m) => m.fileName === select.value);
  if (selected?.downloaded) {
    btn.textContent = "Siap";
    btn.disabled = true;
  } else {
    btn.textContent = `Unduh (${selected?.sizeHint || ""})`;
    btn.disabled = false;
  }
}

function renderSettingsDirs() {
  const container = document.getElementById("settings-dirs-list");
  container.innerHTML = "";
  draftAllowedDirs.forEach((dir, idx) => {
    const chip = document.createElement("span");
    chip.className = "dir-chip mono";
    chip.innerHTML = `<span>${escapeHtml(dir)} ✓</span>`;
    if (draftAllowedDirs.length > 1) {
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "dir-chip-remove";
      rm.textContent = "×";
      rm.addEventListener("click", () => {
        draftAllowedDirs.splice(idx, 1);
        renderSettingsDirs();
      });
      chip.appendChild(rm);
    }
    container.appendChild(chip);
  });
}

function populateSettingsForm(status) {
  if (!status) return;
  draftAllowedDirs = [...(status.allowedDirectories || [])];
  renderSettingsDirs();

  const modelSelect = document.getElementById("settings-model");
  if (modelSelect && Array.isArray(status.availableModels)) {
    currentAvailableModels = status.availableModels;
    modelSelect.innerHTML = status.availableModels
      .map((m) => {
        const badge = m.downloaded ? "Siap Offline" : `Unduh ${m.sizeHint}`;
        return `<option value="${escapeHtml(m.fileName)}">${escapeHtml(m.label)} — ${badge}</option>`;
      })
      .join("");
    modelSelect.value = status.modelFileName;
    updateDownloadModelButton();
    if (status.activeDownload?.status === "downloading") {
      startDownloadProgressPolling();
    }
  }

  document.getElementById("settings-categories").value = (status.categories || []).join(", ");
  document.getElementById("settings-chat-style").value = chatStyle;
  const hotkeyInput = document.getElementById("settings-hotkey");
  if (hotkeyInput) {
    hotkeyInput.value = status.hotkey || "Alt+Space";
    hotkeyInput.classList.remove("recording");
  }
  document.getElementById("settings-ai-mode").value = status.aiMode || "hybrid";
  const keyInput = document.getElementById("settings-gemini-key");
  if (keyInput) {
    keyInput.value = "";
    keyInput.placeholder = status.hasGeminiApiKey
      ? "API Key tersimpan (isi baru untuk mengganti)"
      : "AIza... (opsional untuk soal sulit & riset web)";
  }
  document.getElementById("settings-days").value = String(status.oldInstallerDays ?? 30);
  const notifDurInput = document.getElementById("settings-notif-duration");
  if (notifDurInput) {
    notifDurInput.value = String(status.notifDurationSec ?? notifDurationSec);
  }
  const autoStartChk = document.getElementById("chk-autostart");
  if (autoStartChk) {
    autoStartChk.checked = Boolean(status.autoStartOnBoot);
  }
  document.getElementById("settings-threads").value = String(status.threads ?? 4);
  populateMultiAiHub(status);
  if (status.voiceStatus) {
    populateVoiceStudio(status.voiceStatus);
  }
  if (Array.isArray(status.skills)) {
    renderSkillsList(status.skills);
  }
}

const FALLBACK_PROVIDER_CATALOG = [
  { provider: "gemini", name: "Google Gemini", apiFormat: "gemini", keyPrefixHint: "AIza...", defaultRole: "research", models: [{ id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" }, { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" }, { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" }] },
  { provider: "openai", name: "OpenAI", apiFormat: "openai", keyPrefixHint: "sk-proj-...", defaultRole: "all", models: [{ id: "gpt-4o-mini", label: "GPT-4o Mini" }, { id: "gpt-4o", label: "GPT-4o" }, { id: "gpt-4.1", label: "GPT-4.1" }, { id: "o4-mini", label: "o4-mini" }] },
  { provider: "anthropic", name: "Anthropic Claude", apiFormat: "anthropic", keyPrefixHint: "sk-ant-...", defaultRole: "coding", models: [{ id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" }, { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet" }, { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku" }] },
  { provider: "groq", name: "Groq LPU", apiFormat: "openai", keyPrefixHint: "gsk_...", defaultRole: "fast", models: [{ id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" }, { id: "qwen-qwq-32b", label: "Qwen QwQ 32B" }, { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" }] },
  { provider: "openrouter", name: "OpenRouter (300+ Model)", apiFormat: "openai", keyPrefixHint: "sk-or-v1-...", defaultRole: "all", models: [{ id: "openrouter/auto", label: "OpenRouter Auto" }, { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (Free)" }, { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 (Free)" }] },
  { provider: "deepseek", name: "DeepSeek", apiFormat: "openai", keyPrefixHint: "sk-...", defaultRole: "coding", models: [{ id: "deepseek-chat", label: "DeepSeek V3 Chat" }, { id: "deepseek-reasoner", label: "DeepSeek R1 Reasoner" }] },
  { provider: "mistral", name: "Mistral AI", apiFormat: "openai", keyPrefixHint: "API Key Mistral...", defaultRole: "all", models: [{ id: "mistral-small-latest", label: "Mistral Small" }, { id: "mistral-large-latest", label: "Mistral Large" }, { id: "codestral-latest", label: "Codestral" }] },
  { provider: "xai", name: "xAI (Grok)", apiFormat: "openai", keyPrefixHint: "xai-...", defaultRole: "all", models: [{ id: "grok-3-mini-beta", label: "Grok 3 Mini" }, { id: "grok-2-latest", label: "Grok 2" }] },
  { provider: "together", name: "Together AI", apiFormat: "openai", keyPrefixHint: "API Key Together...", defaultRole: "all", models: [{ id: "meta-llama/Llama-3.3-70B-Instruct-Turbo", label: "Llama 3.3 70B Turbo" }] },
  { provider: "fireworks", name: "Fireworks AI", apiFormat: "openai", keyPrefixHint: "fw_...", defaultRole: "fast", models: [{ id: "accounts/fireworks/models/llama-v3p3-70b-instruct", label: "Llama 3.3 70B" }] },
  { provider: "cerebras", name: "Cerebras Wafer-Scale", apiFormat: "openai", keyPrefixHint: "csk-...", defaultRole: "fast", models: [{ id: "llama-3.3-70b", label: "Llama 3.3 70B" }] },
  { provider: "cohere", name: "Cohere Command", apiFormat: "openai", keyPrefixHint: "API Key Cohere...", defaultRole: "all", models: [{ id: "command-a-03-2025", label: "Command A" }] },
  { provider: "perplexity", name: "Perplexity Sonar (Web)", apiFormat: "openai", keyPrefixHint: "pplx-...", defaultRole: "research", models: [{ id: "sonar", label: "Sonar Web" }, { id: "sonar-pro", label: "Sonar Pro" }] },
  { provider: "nvidia", name: "NVIDIA NIM", apiFormat: "openai", keyPrefixHint: "nvapi-...", defaultRole: "coding", models: [{ id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B" }] },
  { provider: "github", name: "GitHub Models", apiFormat: "openai", keyPrefixHint: "ghp_... / github_pat_...", defaultRole: "coding", models: [{ id: "gpt-4o-mini", label: "GPT-4o Mini" }, { id: "gpt-4o", label: "GPT-4o" }] },
  { provider: "ollama", name: "Ollama Lokal (HTTP)", apiFormat: "openai", defaultBaseUrl: "http://127.0.0.1:11434/v1", keyPrefixHint: "Opsional (kosongkan untuk lokal)", defaultRole: "all", models: [{ id: "qwen2.5:7b", label: "Qwen 2.5 7B" }, { id: "llama3.2:3b", label: "Llama 3.2 3B" }] },
  { provider: "lmstudio", name: "LM Studio Lokal (HTTP)", apiFormat: "openai", defaultBaseUrl: "http://127.0.0.1:1234/v1", keyPrefixHint: "Opsional (lm-studio)", defaultRole: "all", models: [{ id: "local-model", label: "Loaded Local Model" }] },
  { provider: "custom", name: "Custom OpenAI / Anthropic Endpoint", apiFormat: "openai", defaultBaseUrl: "https://api.openai.com/v1", keyPrefixHint: "sk-... (opsional untuk server lokal)", defaultRole: "all", models: [{ id: "gpt-4o-mini", label: "Custom Model ID" }] },
];

function getActiveProviderCatalog() {
  return Array.isArray(latestStatusCache?.providerCatalog) && latestStatusCache.providerCatalog.length > 0
    ? latestStatusCache.providerCatalog
    : FALLBACK_PROVIDER_CATALOG;
}

function syncProviderDraftFields(providerId) {
  const catalog = getActiveProviderCatalog();
  const meta = catalog.find((c) => (c.provider || c.id) === providerId) || catalog[0];
  if (!meta) return;

  const presetSel = document.getElementById("ai-prov-model-preset");
  const modelInput = document.getElementById("ai-prov-model");
  const keyInput = document.getElementById("ai-prov-key");
  const roleSel = document.getElementById("ai-prov-role");
  const customRow = document.getElementById("ai-custom-endpoint-row");
  const baseUrlInput = document.getElementById("ai-prov-baseurl");
  const formatSel = document.getElementById("ai-prov-format");

  const models = Array.isArray(meta.models) ? meta.models : [];
  const firstModelId = typeof models[0] === "string" ? models[0] : models[0]?.id || meta.defaultModel || "gpt-4o-mini";

  if (presetSel) {
    presetSel.innerHTML = models
      .map((m) => {
        const mId = typeof m === "string" ? m : m.id;
        const mLabel = typeof m === "string" ? m : m.label || m.id;
        return `<option value="${escapeHtml(mId)}">${escapeHtml(mLabel)}</option>`;
      })
      .join("");
    presetSel.value = firstModelId;
  }
  if (modelInput) {
    modelInput.value = firstModelId;
  }
  if (keyInput) {
    keyInput.placeholder = meta.keyPrefixHint || meta.keyHint || "Tempel API Key di sini...";
  }
  if (roleSel && (meta.defaultRole || meta.recommendedRole)) {
    roleSel.value = meta.defaultRole || meta.recommendedRole || "all";
  }
  const needsEndpoint = providerId === "custom" || providerId === "ollama" || providerId === "lmstudio";
  customRow?.classList.toggle("hidden", !needsEndpoint);
  if (baseUrlInput) {
    baseUrlInput.value = needsEndpoint ? meta.defaultBaseUrl || "" : "";
  }
  if (formatSel && meta.apiFormat) {
    formatSel.value = meta.apiFormat;
  }
}

function populateMultiAiHub(status) {
  if (!status) return;
  const aiMode = status.aiMode || "hybrid";
  const strategy = status.routingStrategy || "priority";
  const pinnedId = status.activeProviderEntryId || null;

  document.querySelectorAll("#ai-hub-mode-pills .quiet-seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-ai-mode") === aiMode);
  });
  document.querySelectorAll("#ai-hub-strategy-pills .quiet-seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-ai-strat") === strategy);
  });

  const provSel = document.getElementById("ai-prov-select");
  if (provSel) {
    const catalog = getActiveProviderCatalog();
    const prevVal = provSel.value || "gemini";
    provSel.innerHTML = catalog
      .map((c) => {
        const pid = c.provider || c.id;
        return `<option value="${escapeHtml(pid)}">${escapeHtml(c.name)}</option>`;
      })
      .join("");
    provSel.value = catalog.some((c) => (c.provider || c.id) === prevVal) ? prevVal : "gemini";
    const modelInput = document.getElementById("ai-prov-model");
    if (modelInput && !modelInput.value.trim()) {
      syncProviderDraftFields(provSel.value);
    }
  }

  const providers = Array.isArray(status.providers) ? status.providers : [];
  const enabledCount = providers.filter((p) => p.enabled).length;
  const summaryEl = document.getElementById("ai-pool-summary");
  if (summaryEl) {
    summaryEl.textContent = `${enabledCount} aktif / ${providers.length} key`;
  }

  const poolList = document.getElementById("ai-pool-list");
  if (!poolList) return;
  poolList.innerHTML = "";

  if (providers.length === 0) {
    poolList.innerHTML = `<div class="ai-pool-empty">Belum ada API Key di Pool. Tambahkan 1 provider atau tempel banyak API Key lintas provider sekaligus di bawah (atau tetap gunakan GGUF Lokal 100% gratis).</div>`;
    return;
  }

  providers.forEach((entry) => {
    const row = document.createElement("div");
    const isPinned = Boolean(pinnedId && entry.id === pinnedId);
    row.className = `ai-pool-card${entry.enabled ? "" : " is-disabled"}${isPinned ? " is-pinned" : ""}`;

    let healthBadge = `<span class="ai-health-pill mono">Siap</span>`;
    if (entry.inCooldown) {
      healthBadge = `<span class="ai-health-pill cooldown mono" title="${escapeHtml(entry.lastError || "Rate limit")}">Cooldown ${entry.cooldownRemainingSec || 15}s</span>`;
    } else if (entry.lastLatencyMs) {
      healthBadge = `<span class="ai-health-pill ok mono">✓ ${entry.lastLatencyMs}ms</span>`;
    }

    row.innerHTML = `
      <div class="ai-pool-card-main">
        <div class="ai-pool-title-line">
          <span class="ai-prov-badge mono">${escapeHtml(String(entry.provider || "").toUpperCase())}</span>
          <strong class="ai-pool-label">${escapeHtml(entry.label || entry.providerName || entry.provider)}</strong>
          <span class="ai-role-badge mono">P${Number(entry.priority) || 10} · ${escapeHtml(entry.roleTag || "all")}</span>
          ${isPinned ? `<span class="ai-pin-badge mono">Utama</span>` : ""}
          ${healthBadge}
        </div>
        <div class="ai-pool-sub mono">
          <span>Model: ${escapeHtml(entry.model || "default")}</span>
          <span>·</span>
          <span>Key: ${escapeHtml(entry.maskedKey || "lokal")}</span>
          ${entry.successCount ? `<span>· ${entry.successCount}x dipakai</span>` : ""}
        </div>
      </div>
      <div class="ai-pool-actions">
        <button type="button" class="pill-btn-muted mono btn-pool-pin" title="Kunci sebagai key utama">${isPinned ? "Unpin" : "Pin"}</button>
        <button type="button" class="pill-btn-muted mono btn-pool-up" title="Naikkan prioritas">↑</button>
        <button type="button" class="pill-btn-muted mono btn-pool-test" title="Tes koneksi key ini">Tes</button>
        <button type="button" class="pill-btn-muted mono btn-pool-toggle">${entry.enabled ? "On" : "Off"}</button>
        <button type="button" class="icon-btn-tiny btn-pool-del" title="Hapus key dari pool">×</button>
      </div>
    `;

    row.querySelector(".btn-pool-pin")?.addEventListener("click", async () => {
      try {
        const nextPin = isPinned ? null : entry.id;
        await rpc("updateConfig", { activeProviderEntryId: nextPin });
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        showToast(nextPin ? `${entry.label} dikunci sebagai key utama.` : "Pin key dilepas (kembali ke rotasi pool).", "ok");
      } catch (err) {
        showToast(`Gagal mengubah pin: ${err}`, "err");
      }
    });

    row.querySelector(".btn-pool-up")?.addEventListener("click", async () => {
      try {
        const nextPrio = Math.max(1, (Number(entry.priority) || 10) - 5);
        await rpc("toggleAiProvider", { id: entry.id, priority: nextPrio });
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        showToast(`Prioritas ${entry.label} dinaikkan ke P${nextPrio}.`, "ok");
      } catch (err) {
        showToast(`Gagal mengubah prioritas: ${err}`, "err");
      }
    });

    row.querySelector(".btn-pool-test")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "...";
      try {
        const res = await rpc("testAiProvider", { id: entry.id });
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        if (res.ok) {
          showToast(`Koneksi ${entry.label} Aktif (${res.latencyMs}ms)`, "ok", `Model: ${res.model} · "${res.replyPreview}"`);
        } else {
          showToast(`Tes ${entry.label} gagal`, "err", res.error || "Periksa API Key / kuota");
        }
      } catch (err) {
        showToast(`Tes gagal: ${err}`, "err");
      } finally {
        btn.disabled = false;
        btn.textContent = "Tes";
      }
    });

    row.querySelector(".btn-pool-toggle")?.addEventListener("click", async () => {
      try {
        await rpc("toggleAiProvider", { id: entry.id, enabled: !entry.enabled });
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
      } catch (err) {
        showToast(`Gagal mengubah status key: ${err}`, "err");
      }
    });

    row.querySelector(".btn-pool-del")?.addEventListener("click", async () => {
      try {
        await rpc("deleteAiProvider", { id: entry.id });
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        showToast(`Key ${entry.label} dihapus dari Pool.`, "info");
      } catch (err) {
        showToast(`Gagal menghapus key: ${err}`, "err");
      }
    });

    poolList.appendChild(row);
  });
}

function initMultiAiHubStudio() {
  document.querySelectorAll("#ai-hub-mode-pills .quiet-seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const aiMode = btn.getAttribute("data-ai-mode") || "hybrid";
      const hiddenMode = document.getElementById("settings-ai-mode");
      if (hiddenMode) hiddenMode.value = aiMode;
      try {
        await rpc("updateConfig", { aiMode });
        currentEngineOverride = null;
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        const desc =
          aiMode === "offline"
            ? "100% Lokal GGUF tanpa koneksi cloud"
            : aiMode === "cloud"
              ? "Cloud Multi-Key Pool aktif untuk semua chat & tools"
              : "Hybrid Cerdas: Lokal hemat + Cloud Pool otomatis";
        showToast(`Mode Mesin AI: ${btn.textContent.trim()}`, "ok", desc);
      } catch (err) {
        showToast(`Gagal mengubah mode AI: ${err}`, "err");
      }
    });
  });

  document.querySelectorAll("#ai-hub-strategy-pills .quiet-seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const routingStrategy = btn.getAttribute("data-ai-strat") || "priority";
      try {
        await rpc("updateConfig", { routingStrategy });
        currentEngineOverride = null;
        await refreshStatus();
        if (latestStatusCache) populateMultiAiHub(latestStatusCache);
        const strategySub = {
          priority: "Urutan P1 → P2 otomatis failover saat terkena limit 429",
          round_robin: "Beban dibagi rata bergantian ke seluruh API Key aktif",
          smart_task: "Otomatis pilih provider terbaik sesuai jenis tugas (Coding/Web/Cepat)",
          ensemble: "Memanggil beberapa provider berbeda paralel & menyatukan jawaban terbaik!",
        };
        showToast(`Strategi Kombinasi: ${btn.textContent.trim()}`, "ok", strategySub[routingStrategy] || "");
      } catch (err) {
        showToast(`Gagal mengubah strategi: ${err}`, "err");
      }
    });
  });

  const provSel = document.getElementById("ai-prov-select");
  provSel?.addEventListener("change", () => {
    syncProviderDraftFields(provSel.value);
    trackHitBoxForMs(200);
  });

  // Auto-detect provider otomatis saat user menempelkan API Key (mis. gsk_..., sk-or-v1-..., sk-ant-..., AIza..., sk-proj-...)
  const keyDraftInput = document.getElementById("ai-prov-key");
  keyDraftInput?.addEventListener("input", () => {
    const k = keyDraftInput.value.trim();
    if (!k || !provSel || provSel.value === "custom") return;
    let detected = null;
    if (k.startsWith("AIza")) detected = "gemini";
    else if (k.startsWith("gsk_")) detected = "groq";
    else if (k.startsWith("sk-or-v1-") || k.startsWith("sk-or-")) detected = "openrouter";
    else if (k.startsWith("sk-ant-")) detected = "anthropic";
    else if (k.startsWith("xai-")) detected = "xai";
    else if (k.startsWith("pplx-")) detected = "perplexity";
    else if (k.startsWith("csk-")) detected = "cerebras";
    else if (k.startsWith("fw_")) detected = "fireworks";
    else if (k.startsWith("nvapi-")) detected = "nvidia";
    else if (k.startsWith("ghp_") || k.startsWith("github_pat_")) detected = "github";
    else if (k.startsWith("sk-proj-") || k.startsWith("sk-svcacct-")) detected = "openai";
    else if (/^sk-[0-9a-f]{32}$/i.test(k)) detected = "deepseek";

    if (detected && provSel.value !== detected) {
      provSel.value = detected;
      syncProviderDraftFields(detected);
    }
  });

  const presetSel = document.getElementById("ai-prov-model-preset");
  presetSel?.addEventListener("change", () => {
    const modelInput = document.getElementById("ai-prov-model");
    if (modelInput && presetSel.value) {
      modelInput.value = presetSel.value;
    }
  });

  const singleTabBtn = document.getElementById("btn-tab-single-key");
  const bulkTabBtn = document.getElementById("btn-tab-bulk-key");
  const singleBox = document.getElementById("ai-single-add-box");
  const bulkBox = document.getElementById("ai-bulk-add-box");

  singleTabBtn?.addEventListener("click", () => {
    singleTabBtn.classList.add("active");
    bulkTabBtn?.classList.remove("active");
    singleBox?.classList.remove("hidden");
    bulkBox?.classList.add("hidden");
    trackHitBoxForMs(220);
  });

  bulkTabBtn?.addEventListener("click", () => {
    bulkTabBtn.classList.add("active");
    singleTabBtn?.classList.remove("active");
    bulkBox?.classList.remove("hidden");
    singleBox?.classList.add("hidden");
    trackHitBoxForMs(220);
  });

  const readDraftProviderPayload = () => {
    const provider = document.getElementById("ai-prov-select")?.value || "gemini";
    const label = document.getElementById("ai-prov-label")?.value.trim() || "";
    const apiKey = document.getElementById("ai-prov-key")?.value.trim() || "";
    const model = document.getElementById("ai-prov-model")?.value.trim() || "gemini-2.5-flash";
    const roleTag = document.getElementById("ai-prov-role")?.value || "all";
    const priority = Math.min(100, Math.max(1, Number.parseInt(document.getElementById("ai-prov-prio")?.value || "10", 10) || 10));
    const baseUrl = document.getElementById("ai-prov-baseurl")?.value.trim() || "";
    const apiFormat = document.getElementById("ai-prov-format")?.value || "openai";
    return {
      provider,
      ...(label ? { label } : {}),
      apiKey,
      model,
      roleTag,
      priority,
      ...(baseUrl ? { baseUrl } : {}),
      ...(provider === "custom" ? { apiFormat } : {}),
    };
  };

  document.getElementById("btn-ai-test-draft")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    const draft = readDraftProviderPayload();
    if (!draft.apiKey && !["ollama", "lmstudio", "custom"].includes(draft.provider)) {
      showToast("Isi API Key terlebih dahulu sebelum tes koneksi.", "err");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Menguji...";
    try {
      const res = await rpc("testAiProvider", draft);
      if (res.ok) {
        showToast(`Tes Berhasil (${res.latencyMs}ms)`, "ok", `Model: ${res.model} · "${res.replyPreview}"`);
      } else {
        showToast("Tes Koneksi Gagal", "err", res.error || "Periksa kembali API Key atau ID model");
      }
    } catch (err) {
      showToast(`Tes gagal: ${err}`, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Tes";
    }
  });

  document.getElementById("btn-ai-add-entry")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    const draft = readDraftProviderPayload();
    if (!draft.apiKey && !["ollama", "lmstudio", "custom"].includes(draft.provider)) {
      showToast("Masukkan API Key terlebih dahulu.", "err");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Menyimpan...";
    try {
      await rpc("upsertAiProvider", { ...draft, enabled: true });
      const keyInput = document.getElementById("ai-prov-key");
      const labelInput = document.getElementById("ai-prov-label");
      if (keyInput) keyInput.value = "";
      if (labelInput) labelInput.value = "";
      await refreshStatus();
      if (latestStatusCache) populateMultiAiHub(latestStatusCache);
      showToast("Provider berhasil ditambahkan ke Multi-Key Pool!", "ok");
    } catch (err) {
      showToast(`Gagal menambah provider: ${err}`, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "+ Simpan ke Pool";
    }
  });

  document.getElementById("btn-ai-bulk-import")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    const textarea = document.getElementById("ai-bulk-keys");
    const rawText = textarea?.value.trim() || "";
    if (!rawText) {
      showToast("Tempel minimal 1 baris API Key di kotak Bulk Combiner.", "err");
      return;
    }
    const defaultProvider = document.getElementById("ai-bulk-default-prov")?.value || "";
    btn.disabled = true;
    btn.textContent = "Menggabungkan...";
    try {
      const res = await rpc("bulkImportAiKeys", {
        rawText,
        ...(defaultProvider ? { defaultProvider } : {}),
      });
      if (textarea) textarea.value = "";
      await refreshStatus();
      if (latestStatusCache) populateMultiAiHub(latestStatusCache);
      showToast(
        `${res.addedCount} API Key berhasil digabungkan ke Pool!`,
        res.addedCount > 0 ? "ok" : "warn",
        res.addedCount > 0
          ? `${res.providers?.length || res.addedCount} key siap rotasi & failover otomatis`
          : res.skippedDuplicate > 0
            ? `${res.skippedDuplicate} key dilewati karena sudah ada di Pool`
            : "Tidak ada format key baru yang dikenali"
      );
    } catch (err) {
      showToast(`Bulk import gagal: ${err}`, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "+ Gabungkan Semua API Key";
    }
  });

  document.getElementById("btn-save-local-model")?.addEventListener("click", async () => {
    const modelFileName = document.getElementById("settings-model")?.value;
    const threads = Number.parseInt(document.getElementById("settings-threads")?.value || "4", 10) || 4;
    try {
      await rpc("updateConfig", {
        threads,
        ...(modelFileName ? { modelFileName } : {}),
      });
      await refreshStatus();
      showToast("Konfigurasi GGUF Lokal diterapkan!", "ok", `${formatShortModelName(modelFileName)} · ${threads} CPU threads`);
    } catch (err) {
      showToast(`Gagal menyimpan model lokal: ${err}`, "err");
    }
  });

  document.getElementById("btn-unload-local-ram")?.addEventListener("click", async () => {
    try {
      await rpc("unloadModel");
      if (typeof invoke === "function") {
        void invoke("trim_working_set").catch(() => {});
      }
      await refreshStatus();
      showToast("RAM Model GGUF dibebaskan!", "ok", "Model lokal akan dimuat ulang on-demand saat diperlukan");
    } catch (err) {
      showToast(`Gagal membebaskan RAM: ${err}`, "err");
    }
  });
}

function renderSkillsList(skills) {
  const list = document.getElementById("skills-list");
  if (!list) return;
  list.innerHTML = "";
  if (!Array.isArray(skills) || skills.length === 0) {
    list.innerHTML = `<div class="skill-row"><span class="skill-desc">Belum ada skill terpasang. Klik + Upload SKILL.md untuk menambahkan.</span></div>`;
    return;
  }

  skills.forEach((sk) => {
    const row = document.createElement("div");
    row.className = "skill-row";
    const badges = [
      `<span class="skill-pill mono">/${escapeHtml(sk.id)}</span>`,
      sk.useWebSearch ? `<span class="skill-pill mono">Web</span>` : "",
      sk.alwaysActive ? `<span class="skill-pill mono">Selalu Aktif</span>` : "",
    ]
      .filter(Boolean)
      .join("");

    row.innerHTML = `
      <div class="skill-row-left">
        <input type="checkbox" class="skill-toggle" ${sk.enabled ? "checked" : ""} title="Aktifkan / Nonaktifkan skill" />
        <div class="skill-meta">
          <div class="skill-title-line">
            <span class="skill-name">${escapeHtml(sk.name)}</span>
            ${badges}
          </div>
          <div class="skill-desc">${escapeHtml(sk.description || "")}</div>
        </div>
      </div>
      ${
        sk.builtIn
          ? `<span class="skill-pill mono">Bawaan</span>`
          : `<button type="button" class="icon-btn-tiny skill-del-btn" title="Hapus skill">
              <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
              </svg>
            </button>`
      }
    `;

    row.querySelector(".skill-toggle")?.addEventListener("change", async (e) => {
      const enabled = Boolean(e.target.checked);
      try {
        const res = await rpc("toggleSkill", { id: sk.id, enabled });
        renderSkillsList(res.skills);
        showToast(`Skill ${sk.name} ${enabled ? "diaktifkan" : "dinonaktifkan"}.`, "ok");
      } catch (err) {
        showToast(`Gagal mengubah skill: ${err}`, "err");
      }
    });

    row.querySelector(".skill-del-btn")?.addEventListener("click", async () => {
      try {
        const res = await rpc("deleteSkill", { id: sk.id });
        renderSkillsList(res.skills);
        showToast(`Skill ${sk.name} dihapus.`, "ok");
      } catch (err) {
        showToast(`Gagal menghapus skill: ${err}`, "err");
      }
    });

    list.appendChild(row);
  });
}

async function loadSecurityHistory() {
  const list = document.getElementById("history-list");
  if (!list) return;
  list.innerHTML = `<div class="op-row"><span class="op-paths mono text-muted">Memuat riwayat aksi...</span></div>`;

  try {
    const hist = await rpc("getHistory");
    list.innerHTML = "";
    const records = hist.records ?? [];
    if (records.length === 0) {
      list.innerHTML = `<div class="op-row"><span class="op-paths mono text-muted">Belum ada riwayat perubahan file.</span></div>`;
      return;
    }

    for (const rec of records.slice(0, 10)) {
      const row = document.createElement("div");
      row.className = "op-row";
      row.innerHTML = `
        <div class="op-paths mono">
          <span>${escapeHtml(toRelative(rec.destination, currentSandboxRoot))}</span>
          <span class="text-muted"> ↩ ${escapeHtml(toRelative(rec.source, currentSandboxRoot))}</span>
        </div>
        <div class="header-right-group">
          <span class="op-badge mono sha">Tercatat</span>
          ${
            rec.rolledBackAt
              ? `<span class="op-badge mono rename">Dikembalikan</span>`
              : `<button type="button" class="pill-btn-muted mono btn-rb" data-tx-id="${escapeHtml(rec.transactionId)}">Kembalikan</button>`
          }
        </div>
      `;
      const rbBtn = row.querySelector(".btn-rb");
      if (rbBtn) {
        rbBtn.addEventListener("click", async () => {
          const txId = rbBtn.getAttribute("data-tx-id");
          rbBtn.disabled = true;
          rbBtn.textContent = "...";
          try {
            await rpc("rollback", { transactionId: txId });
            showToast("Berhasil! File dikembalikan ke posisi semula.", "ok");
            void refreshStatus();
            await loadSecurityHistory();
          } catch (err) {
            showToast(`Pengembalian dibatalkan: ${err}`, "err");
            rbBtn.disabled = false;
            rbBtn.textContent = "Kembalikan";
          }
        });
      }
      list.appendChild(row);
    }
  } catch (err) {
    list.innerHTML = `<div class="op-row"><span class="op-paths mono text-muted">Gagal memuat riwayat: ${escapeHtml(String(err))}</span></div>`;
  }
}

const SW_PANE_TITLES = {
  general: "Umum & Sistem",
  status: "Status & Indikator",
  appearance: "Tampilan",
  motion: "Animasi & Transisi",
  notifications: "Notifikasi & WhatsApp",
  productivity: "Musik, Timer & Pintasan",
  "ai-hub": "AI & Multi-API Hub",
  voice: "Voice Studio",
  history: "Riwayat & Rollback SHA-256",
  about: "Tentang aiku",
};

function normalizeSettingsSection(rawTab) {
  if (rawTab === "sandbox") return "general";
  if (rawTab === "shortcuts") return "productivity";
  if (SW_PANE_TITLES[rawTab]) return rawTab;
  return "appearance";
}

function switchSecurityTab(rawTab) {
  const sec = normalizeSettingsSection(rawTab);
  document.querySelectorAll("#sw-sidebar-nav .sw-nav-item, .sw-sidebar-foot .sw-nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.swTarget === sec);
  });
  const titleEl = document.getElementById("sw-active-title");
  if (titleEl) titleEl.textContent = SW_PANE_TITLES[sec] || "Pengaturan";

  document.getElementById("sw-pane-appearance")?.classList.toggle("active", sec === "appearance");
  document.getElementById("sw-pane-status")?.classList.toggle("active", sec === "status");
  document.getElementById("sw-pane-motion")?.classList.toggle("active", sec === "motion");
  document.getElementById("sw-pane-notifications")?.classList.toggle("active", sec === "notifications");
  document.getElementById("sw-pane-general-top")?.classList.toggle("active", sec === "general");
  document.getElementById("settings-form")?.classList.toggle("active", sec === "general");
  document.getElementById("sw-pane-productivity-top")?.classList.toggle("active", sec === "productivity");
  document.getElementById("shortcuts-panel")?.classList.toggle("active", sec === "productivity");
  document.getElementById("ai-hub-panel")?.classList.toggle("active", sec === "ai-hub");
  document.getElementById("voice-panel")?.classList.toggle("active", sec === "voice");
  document.getElementById("history-panel")?.classList.toggle("active", sec === "history");
  document.getElementById("sw-pane-about")?.classList.toggle("active", sec === "about");

  const scrollArea = document.getElementById("sw-scroll-area");
  if (scrollArea) scrollArea.scrollTop = 0;

  if (sec === "ai-hub" && latestStatusCache) {
    populateMultiAiHub(latestStatusCache);
  } else if (sec === "voice") {
    if (latestStatusCache?.voiceStatus) {
      populateVoiceStudio(latestStatusCache.voiceStatus);
    }
    void rpc("getVoiceStatus")
      .then((vs) => {
        if (latestStatusCache) latestStatusCache.voiceStatus = vs;
        populateVoiceStudio(vs);
      })
      .catch(() => {});
  } else if (sec === "productivity") {
    renderHoverShortcuts();
    syncShortcutBuilderFields();
  } else if (sec === "history") {
    void loadSecurityHistory();
  } else if (sec === "status") {
    window.aikuRefreshStatusPill?.();
  }
  trackHitBoxForMs(320);
}

function closeSettingsWindow() {
  const win = document.getElementById("aiku-settings-window");
  if (!win || win.classList.contains("hidden")) return;
  document.getElementById("aiku-dropdown-portal")?.classList.add("hidden");
  win.classList.add("sw-closing");
  setTimeout(() => {
    win.classList.add("hidden");
    win.classList.remove("sw-closing");
    trackHitBoxForMs(220);
  }, 180);
}

async function openSecurityDrawer(initialTab = "appearance") {
  const win = document.getElementById("aiku-settings-window");
  if (!win) return;

  if (latestStatusCache) {
    populateSettingsForm(latestStatusCache);
  }
  switchSecurityTab(initialTab);

  // Kembalikan Dynamic Island ke Idle di atas agar perubahan Tampilan/Indikator terlihat live!
  if (document.getElementById("island")?.dataset.state !== "idle" && !liveVoiceActive && !activeNotifMode) {
    setIslandState("idle");
  }

  win.classList.remove("hidden", "sw-closing");
  pushHitBox();
  requestAnimationFrame(() => pushHitBox());
  trackHitBoxForMs(560);

  try {
    const status = await rpc("getStatus");
    latestStatusCache = status;
    if (
      !win.classList.contains("hidden") &&
      !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName || "")
    ) {
      populateSettingsForm(status);
    }
  } catch (err) {
    if (!latestStatusCache) {
      showToast(`Gagal memuat pengaturan: ${err}`, "err");
    }
  }
}

function initStandaloneSettingsWindow() {
  const win = document.getElementById("aiku-settings-window");
  if (!win) return;

  let offsetX = 0;
  let offsetY = 0;
  let draggingWin = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let baseOffsetX = 0;
  let baseOffsetY = 0;

  const applyWinPos = () => {
    win.style.setProperty("--sw-tx", `${Math.round(offsetX)}px`);
    win.style.setProperty("--sw-ty", `${Math.round(offsetY)}px`);
    pushHitBox(draggingWin ? true : null);
  };

  const startDrag = (e) => {
    if (e.button !== 0) return;
    if (e.target?.closest?.("button, input, select, a, label")) return;
    draggingWin = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    baseOffsetX = offsetX;
    baseOffsetY = offsetY;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    pushHitBox(true);
  };

  const moveDrag = (e) => {
    if (!draggingWin) return;
    const maxShiftX = Math.max(40, (window.innerWidth - win.offsetWidth) / 2 - 12);
    offsetX = Math.max(-maxShiftX, Math.min(maxShiftX, baseOffsetX + (e.clientX - dragStartX)));
    offsetY = Math.max(-24, Math.min(130, baseOffsetY + (e.clientY - dragStartY)));
    applyWinPos();
  };

  const endDrag = () => {
    if (!draggingWin) return;
    draggingWin = false;
    pushHitBox(null);
    trackHitBoxForMs(180);
  };

  ["sw-sidebar-drag", "sw-header-drag"].forEach((id) => {
    const handle = document.getElementById(id);
    if (!handle) return;
    handle.addEventListener("pointerdown", startDrag);
    handle.addEventListener("pointermove", moveDrag);
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);
  });

  document.getElementById("btn-sw-center-win")?.addEventListener("click", () => {
    offsetX = 0;
    offsetY = 0;
    applyWinPos();
    trackHitBoxForMs(240);
  });

  document.getElementById("btn-sw-traffic-close")?.addEventListener("click", closeSettingsWindow);

  win.addEventListener("click", (e) => {
    const navBtn = e.target?.closest?.(".sw-nav-item[data-sw-target]");
    if (navBtn?.dataset.swTarget) {
      switchSecurityTab(navBtn.dataset.swTarget);
    }
  });

  // Sinkronisasi kontrol Notifikasi & WhatsApp di Jendela Pengaturan
  const chkNotifOn = document.getElementById("sw-notif-enabled");
  const chkNotifSound = document.getElementById("sw-notif-sound");
  const durSlider = document.getElementById("sw-notif-dur-slider");
  const durVal = document.getElementById("sw-notif-dur-val");
  const legacyDurInput = document.getElementById("settings-notif-duration");

  if (chkNotifOn) chkNotifOn.checked = notifCaptureEnabled;
  if (chkNotifSound) chkNotifSound.checked = notifSoundEnabled;
  if (durSlider) durSlider.value = String(Math.min(15, Math.max(2, notifDurationSec)));
  if (durVal) durVal.textContent = `${notifDurationSec} dtk`;
  document.querySelectorAll("#sw-notif-filter-pills .sw-seg-opt").forEach((b) => {
    b.classList.toggle("active", b.dataset.notifFilter === notifPopupFilter);
  });

  chkNotifOn?.addEventListener("change", () => {
    notifCaptureEnabled = Boolean(chkNotifOn.checked);
    localStorage.setItem("aiku_notif_enabled_v1", notifCaptureEnabled ? "1" : "0");
    if (notifCaptureEnabled) void pollIncomingWindowsNotifications();
  });

  chkNotifSound?.addEventListener("change", () => {
    notifSoundEnabled = Boolean(chkNotifSound.checked);
    localStorage.setItem("aiku_notif_sound_v1", notifSoundEnabled ? "1" : "0");
    if (notifSoundEnabled) playSoftChime();
  });

  document.getElementById("sw-notif-filter-pills")?.addEventListener("click", (e) => {
    const b = e.target?.closest?.(".sw-seg-opt[data-notif-filter]");
    if (!b) return;
    notifPopupFilter = b.dataset.notifFilter || "all";
    localStorage.setItem("aiku_notif_filter_v1", notifPopupFilter);
    document.querySelectorAll("#sw-notif-filter-pills .sw-seg-opt").forEach((el) => {
      el.classList.toggle("active", el.dataset.notifFilter === notifPopupFilter);
    });
  });

  durSlider?.addEventListener("input", () => {
    const v = Math.max(2, Math.min(15, Number(durSlider.value) || 5));
    notifDurationSec = v;
    localStorage.setItem("aiku_notif_dur_v1", String(v));
    if (durVal) durVal.textContent = `${v} dtk`;
    if (legacyDurInput) legacyDurInput.value = String(v);
  });

  document.getElementById("sw-btn-test-wa")?.addEventListener("click", () => {
    const simId = `sim-wa-${Date.now()}`;
    const simItem = {
      id: simId,
      appId: "5319275A.WhatsAppDesktop!App",
      appName: "WhatsApp",
      isWhatsApp: true,
      category: "whatsapp",
      sender: "Rekan Tim",
      body: "Halo! Notifikasi WhatsApp berhasil terhubung ke Dynamic Island aiku.",
      arrivalTimeMs: Date.now(),
    };
    inboxItems = [simItem, ...inboxItems].slice(0, 40);
    unreadNotifCount += 1;
    lastActiveNotifInboxId = simId;
    updateInboxBadge();
    if (notifSoundEnabled) playSoftChime();
    showIslandNotification("WhatsApp • Rekan Tim", simItem.body, "ok", true);
  });

  document.getElementById("sw-btn-open-inbox")?.addEventListener("click", () => {
    closeSettingsWindow();
    setIslandState("palette");
    ledgeHub?.switchTab("ai");
    openInboxPanel();
  });
}

function appendThinkingBubble() {
  const stream = document.getElementById("palette-chat-stream");
  stream.classList.remove("hidden");
  const div = document.createElement("div");
  div.className = "msg msg-ai typing";
  div.innerHTML = `<div class="thinking-dots"><span></span><span></span><span></span></div>`;
  stream.appendChild(div);
  syncWelcomeVisibility();
  stream.scrollTop = stream.scrollHeight;
  return div;
}

function appendSensitiveAlertCard(alertData) {
  const stream = document.getElementById("palette-chat-stream");
  if (!stream) return;
  stream.classList.remove("hidden");

  const isDanger = alertData.severity === "danger";
  const card = document.createElement("div");
  card.className = `security-alert-card${isDanger ? " danger" : ""}`;

  const iconSvg = isDanger ? ALERT_SVG_ICONS.err : ALERT_SVG_ICONS.warn;
  const badgeLabel = isDanger ? "DIBLOKIR P0 GUARD" : "PENGATURAN SENSITIF";

  card.innerHTML = `
    <div class="security-alert-Card-top">
      <div class="security-alert-head">
        <div class="security-alert-icon">${iconSvg}</div>
        <div class="security-alert-title">${escapeHtml(alertData.title || "Konfirmasi Keamanan")}</div>
      </div>
      <span class="security-alert-badge mono">${badgeLabel}</span>
    </div>
    <div class="security-alert-desc">${escapeHtml(alertData.description || "")}</div>
    <div class="security-diff-box mono">${escapeHtml(alertData.diffLabel || "")}</div>
  `;

  if (alertData.payload && !isDanger) {
    const actions = document.createElement("div");
    actions.className = "security-alert-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn-sec-cancel mono";
    cancelBtn.textContent = "Batalkan";

    const approveBtn = document.createElement("button");
    approveBtn.type = "button";
    approveBtn.className = "btn-sec-approve mono";
    approveBtn.textContent = "Setujui & Terapkan";

    cancelBtn.addEventListener("click", () => {
      approveBtn.disabled = true;
      cancelBtn.disabled = true;
      cancelBtn.textContent = "Dibatalkan";
      showIslandNotification("Perubahan Sensitif Dibatalkan", alertData.title, "warn");
    });

    approveBtn.addEventListener("click", async () => {
      approveBtn.disabled = true;
      cancelBtn.disabled = true;
      approveBtn.textContent = "Menerapkan...";
      try {
        await rpc("updateConfig", alertData.payload);
        approveBtn.textContent = "Diterapkan";
        await refreshStatus();
        showIslandNotification(
          "Pengaturan Sensitif Diterapkan",
          alertData.diffLabel || alertData.title,
          "ok"
        );
      } catch (err) {
        approveBtn.textContent = "Ditolak";
        showIslandNotification("Gagal Menerapkan Pengaturan", String(err), "err");
      }
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(approveBtn);
    card.appendChild(actions);
  }

  stream.appendChild(card);
  syncWelcomeVisibility();
  stream.scrollTop = stream.scrollHeight;
}

function appendCommandApprovalCard(cmdData) {
  const stream = document.getElementById("palette-chat-stream");
  if (!stream || !cmdData?.cmdId) return;
  stream.classList.remove("hidden");

  const card = document.createElement("div");
  card.className = "security-alert-card";

  card.innerHTML = `
    <div class="security-alert-Card-top">
      <div class="security-alert-head">
        <div class="security-alert-icon">${ALERT_SVG_ICONS.info}</div>
        <div class="security-alert-title">Konfirmasi Eksekusi Perintah Sistem</div>
      </div>
      <span class="security-alert-badge mono">POWERSHELL AGENT</span>
    </div>
    <div class="security-alert-desc">Tinjau perintah berikut sebelum dijalankan di direktori <code class="mono">${escapeHtml(cmdData.cwd || ".")}</code>:</div>
    <div class="security-diff-box mono">${escapeHtml(cmdData.command || "")}</div>
  `;

  const outputWrap = document.createElement("div");
  outputWrap.className = "cmd-output-box mono hidden";
  card.appendChild(outputWrap);

  const actions = document.createElement("div");
  actions.className = "security-alert-actions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn-sec-cancel mono";
  cancelBtn.textContent = "Batalkan";

  const approveBtn = document.createElement("button");
  approveBtn.type = "button";
  approveBtn.className = "btn-sec-approve mono";
  approveBtn.textContent = "Setujui & Jalankan";

  cancelBtn.addEventListener("click", () => {
    approveBtn.disabled = true;
    cancelBtn.disabled = true;
    cancelBtn.textContent = "Dibatalkan";
    showIslandNotification("Perintah Dibatalkan", cmdData.command, "warn");
  });

  approveBtn.addEventListener("click", async () => {
    approveBtn.disabled = true;
    cancelBtn.disabled = true;
    approveBtn.textContent = "Menjalankan...";
    try {
      const res = await rpc("executeApprovedCommand", {
        cmdId: cmdData.cmdId,
        confirmToken: "USER_APPROVED_CMD",
      });
      approveBtn.textContent = `Selesai (${res.durationMs}ms)`;
      outputWrap.textContent = res.output || "(Selesai tanpa output)";
      outputWrap.classList.remove("hidden");
      chatHistory.push({
        role: "assistant",
        content: `[Hasil eksekusi perintah "${res.command}" (exit ${res.exitCode}):\n${res.output}]`.slice(0, 3800),
      });
      stream.scrollTop = stream.scrollHeight;
      trackHitBoxForMs(250);
    } catch (err) {
      approveBtn.textContent = "Gagal";
      outputWrap.textContent = String(err);
      outputWrap.classList.remove("hidden");
      showIslandNotification("Eksekusi Perintah Gagal", String(err), "err");
    }
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(approveBtn);
  card.appendChild(actions);

  stream.appendChild(card);
  syncWelcomeVisibility();
  stream.scrollTop = stream.scrollHeight;
}

function attachAssistantActions(div, text, stream, meta = null) {
  if (!text || text.length <= 12) return;
  const actions = document.createElement("div");
  actions.className = "msg-actions";

  const speakBtn = document.createElement("button");
  speakBtn.type = "button";
  speakBtn.className = "msg-copy-btn mono";
  speakBtn.innerHTML = `<svg class="icon-inline-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1.5px;margin-right:3px"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>Bacakan`;
  speakBtn.addEventListener("click", () => {
    speakText(text);
  });

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "msg-copy-btn mono";
  copyBtn.textContent = "Copy";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text.replace(/\*\*([^*]+)\*\*/g, "$1"));
      copyBtn.textContent = "Copied";
      setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
    } catch {
      showToast("Gagal menyalin.", "err");
    }
  });

  actions.appendChild(speakBtn);
  actions.appendChild(copyBtn);
  if (meta && meta.engineLabel) {
    const metaSpan = document.createElement("span");
    metaSpan.className = "msg-meta-tag mono";
    const sec = (Math.max(40, Number(meta.latencyMs) || 300) / 1000).toFixed(1).replace(".", ",");
    const failInfo = meta.failoverCount > 0 ? ` · failover ${meta.failoverCount}` : "";
    metaSpan.textContent = `${sec} dtk · ${meta.engineLabel}${failInfo}`;
    actions.appendChild(metaSpan);
  }
  div.appendChild(actions);
  if (stream) stream.scrollTop = stream.scrollHeight;
}

function splitStreamedThinkAndAnswer(raw) {
  const startIdx = raw.indexOf("<think>");
  if (startIdx === -1) {
    return { hasThink: false, inThink: false, thought: "", answer: raw };
  }
  const afterStart = raw.slice(startIdx + 7);
  const endIdx = afterStart.indexOf("</think>");
  if (endIdx === -1) {
    return {
      hasThink: true,
      inThink: true,
      thought: afterStart.trimStart(),
      answer: raw.slice(0, startIdx).trim(),
    };
  }
  const thought = afterStart.slice(0, endIdx).trim();
  const answer = `${raw.slice(0, startIdx)}${afterStart.slice(endIdx + 8)}`.trimStart();
  return { hasThink: true, inThink: false, thought, answer };
}

function createThoughtDetailsElement() {
  const details = document.createElement("details");
  details.className = "ai-thought-box";
  details.innerHTML = `<summary class="ai-thought-summary"><span class="ai-thought-label">Thinking...</span><svg class="ai-thought-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg></summary><div class="ai-thought-body"></div>`;
  return details;
}

async function handleChatPrompt(rawMessage) {
  const message = rawMessage.trim();
  if (!message) return;

  const enableAiForFiles = document.getElementById("chk-ai-docs")?.checked ?? false;
  chatHistory.push({ role: "user", content: message });
  appendPaletteMessage("user", message);

  const stream = document.getElementById("palette-chat-stream");
  const thinkingEl = appendThinkingBubble();
  let streamedText = "";
  let liveBodyEl = null;
  let thoughtBoxEl = null;
  let answerBodyEl = null;
  let thinkStartMs = null;
  let thinkEndMs = null;
  let thinkTickTimer = null;
  let userToggledThought = false;
  let streamRafId = null;
  let voicePastThink = false;

  const stopThinkTicker = () => {
    if (thinkTickTimer) {
      clearInterval(thinkTickTimer);
      thinkTickTimer = null;
    }
    if (streamRafId !== null) {
      cancelAnimationFrame(streamRafId);
      streamRafId = null;
    }
  };

  const voiceSession = autoSpeakChat ? createRealtimeVoiceSession() : null;

  const ensureLiveContainers = () => {
    if (liveBodyEl) return;
    thinkingEl.innerHTML = "";
    if (chatStyle === "gemini") {
      const row = document.createElement("div");
      row.className = "gemini-ai-row";
      row.innerHTML = AIKU_ACOUSTIC_LOGO_SVG;
      liveBodyEl = document.createElement("div");
      liveBodyEl.className = "gemini-ai-content";
      row.appendChild(liveBodyEl);
      thinkingEl.appendChild(row);
    } else {
      liveBodyEl = document.createElement("div");
      thinkingEl.appendChild(liveBodyEl);
    }
    answerBodyEl = document.createElement("div");
    liveBodyEl.appendChild(answerBodyEl);
  };

  const renderStreamFrame = () => {
    streamRafId = null;
    ensureLiveContainers();
    const parsed = splitStreamedThinkAndAnswer(streamedText);

    if (parsed.hasThink) {
      if (!thoughtBoxEl) {
        thoughtBoxEl = createThoughtDetailsElement();
        thoughtBoxEl.open = true;
        thoughtBoxEl.querySelector(".ai-thought-summary")?.addEventListener("click", () => {
          userToggledThought = true;
        });
        liveBodyEl.insertBefore(thoughtBoxEl, answerBodyEl);
        thinkStartMs = Date.now();
        thinkTickTimer = setInterval(() => {
          if (!thoughtBoxEl || !thoughtBoxEl.classList.contains("is-thinking")) {
            if (thinkTickTimer) {
              clearInterval(thinkTickTimer);
              thinkTickTimer = null;
            }
            return;
          }
          const lEl = thoughtBoxEl.querySelector(".ai-thought-label");
          const sec = Math.max(1, Math.round((Date.now() - (thinkStartMs || Date.now())) / 1000));
          if (lEl) lEl.textContent = `Thinking for ${sec}s`;
        }, 1000);
      }
      const labelEl = thoughtBoxEl.querySelector(".ai-thought-label");
      const bodyEl = thoughtBoxEl.querySelector(".ai-thought-body");
      if (parsed.inThink) {
        thoughtBoxEl.classList.add("is-thinking");
        const sec = Math.max(1, Math.round((Date.now() - (thinkStartMs || Date.now())) / 1000));
        if (labelEl) labelEl.textContent = `Thinking for ${sec}s`;
      } else {
        if (!thinkEndMs) {
          thinkEndMs = Date.now();
          if (thinkTickTimer) {
            clearInterval(thinkTickTimer);
            thinkTickTimer = null;
          }
          if (!userToggledThought) {
            thoughtBoxEl.open = false;
          }
        }
        thoughtBoxEl.classList.remove("is-thinking");
        const sec = Math.max(1, Math.round((thinkEndMs - (thinkStartMs || thinkEndMs)) / 1000));
        if (labelEl) labelEl.textContent = `Thought for ${sec}s`;
      }
      if (bodyEl) {
        bodyEl.textContent = parsed.thought.trim().replace(/\n{3,}/g, "\n\n");
        bodyEl.scrollTop = bodyEl.scrollHeight;
      }
    }

    if (!parsed.inThink && answerBodyEl) {
      answerBodyEl.innerHTML = parsed.answer
        ? `${formatSimpleMarkdown(parsed.answer)}<span class="ai-caret"></span>`
        : `<span class="ai-caret"></span>`;
    }
    if (stream) stream.scrollTop = stream.scrollHeight;
  };

  const onTokenChunk = (chunk) => {
    streamedText += chunk;
    if (voiceSession) {
      if (!voicePastThink) {
        if (!streamedText.includes("<think>")) {
          voicePastThink = true;
          voiceSession.pushTextToken(chunk);
        } else if (streamedText.includes("</think>")) {
          voicePastThink = true;
          const afterClose = streamedText.split("</think>").pop() || "";
          if (afterClose) voiceSession.pushTextToken(afterClose);
        }
      } else {
        voiceSession.pushTextToken(chunk.replace(/<\/?think>/gi, ""));
      }
    }
    // Gabungkan banyak token ke satu frame layar (maks 60fps) -> 0% DOM reflow lag!
    if (streamRafId === null) {
      streamRafId = requestAnimationFrame(renderStreamFrame);
    }
  };

  try {
    const res = await rpcStream(
      "chat",
      {
        message,
        history: chatHistory.slice(-8),
        enableAiForFiles,
        streamVoice: Boolean(voiceSession?.useOfflineWav),
        enableThinking: Boolean(chatThinkingEnabled && !autoSpeakChat),
        ...(currentEngineOverride ? { engineOverride: currentEngineOverride } : {}),
      },
      onTokenChunk,
      (wavB64) => voiceSession?.pushAudioBase64(wavB64)
    );
    stopThinkTicker();
    if (streamedText && !liveBodyEl) {
      renderStreamFrame();
    }
    voiceSession?.finishStream();
    if (autoSpeakChat && !streamedText.trim() && res.reply) {
      speakText(res.reply);
    }

    let historyContent = res.reply;
    if (res.attachment?.type === "files" && Array.isArray(res.attachment.files) && res.attachment.files.length > 0) {
      const topNames = res.attachment.files
        .slice(0, 8)
        .map((f) => f.relativePath)
        .join(", ");
      historyContent = `${res.reply}\n[File terlampir: ${topNames}]`.slice(0, 3800);
    }
    chatHistory.push({ role: "assistant", content: historyContent.slice(0, 3800) });

    // Jika token sudah di-stream langsung secara real-time, finalisasi di bubble yang sama!
    if (liveBodyEl && !res.attachment) {
      if (res.thinking) {
        if (!thoughtBoxEl) {
          thoughtBoxEl = createThoughtDetailsElement();
          liveBodyEl.insertBefore(thoughtBoxEl, answerBodyEl);
        }
        thoughtBoxEl.classList.remove("is-thinking");
        const labelEl = thoughtBoxEl.querySelector(".ai-thought-label");
        const bodyEl = thoughtBoxEl.querySelector(".ai-thought-body");
        if (labelEl) labelEl.textContent = `Thought for ${res.thinkingDurationSec || 1}s`;
        if (bodyEl) bodyEl.textContent = String(res.thinking).trim().replace(/\n{3,}/g, "\n\n");
      } else if (thoughtBoxEl) {
        thoughtBoxEl.remove();
      }
      if (answerBodyEl) {
        answerBodyEl.innerHTML = formatSimpleMarkdown(res.reply);
      }
      syncLiveReasoningGraph(message, res.thinking || "", res.reply || "", false);
      thinkingEl.classList.remove("typing");
      attachAssistantActions(thinkingEl, res.reply, stream, res.meta || null);
      return;
    }

    thinkingEl.remove();

    if (res.attachment?.type === "plan" && res.attachment.plan) {
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
      openInspectorWithPlan(res.attachment.plan, res.attachment.sandboxRoot);
    } else if (res.attachment?.type === "history") {
      await openSecurityDrawer("history");
    } else if (res.attachment?.type === "timer" && res.attachment.seconds) {
      startFocusTimer(res.attachment.seconds);
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
    } else if (res.attachment?.type === "reminder" && res.attachment.seconds) {
      startFocusTimer(res.attachment.seconds, res.attachment.text || "Pengingat");
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
    } else if (res.attachment?.type === "setting_applied") {
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
      if (res.attachment.setting === "notifDurationSec") {
        notifDurationSec = Number(res.attachment.value) || 4;
      } else if (res.attachment.setting === "chatStyle") {
        applyChatStyle(res.attachment.value);
      } else if (res.attachment.setting === "hotkey" && typeof invoke === "function") {
        void invoke("set_global_hotkey", { hotkey: String(res.attachment.value) }).catch(() => {});
      } else if (res.attachment.setting === "addHoverShortcut" && res.attachment.value) {
        if (hoverShortcuts.length >= 5) hoverShortcuts.pop();
        hoverShortcuts.push(res.attachment.value);
        saveHoverShortcuts();
      }
      void refreshStatus();
      showIslandNotification(
        res.attachment.notifTitle || "Pengaturan Diperbarui",
        res.attachment.notifSub || "Diterapkan oleh Asisten AI",
        "ok"
      );
    } else if (res.attachment?.type === "sensitive_alert") {
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
      appendSensitiveAlertCard(res.attachment);
    } else if (res.attachment?.type === "command_approval") {
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
      appendCommandApprovalCard(res.attachment);
    } else if (res.attachment?.type === "files") {
      appendPaletteMessage("assistant", res.reply, res.attachment.files, false, res.meta || null);
    } else {
      appendPaletteMessage("assistant", res.reply, null, false, res.meta || null);
    }
  } catch (err) {
    stopThinkTicker();
    thinkingEl.remove();
    showToast(`Error: ${err}`, "err");
  }
}

async function runQuickOrganize() {
  const enableAi = document.getElementById("chk-ai-docs")?.checked ?? false;
  showActiveCapsule("Menyiapkan Safe Dry-Run...", enableAi ? "Qwen 0.5B Smart Docs" : "Fast Path (0 MB AI)");
  try {
    const data = await rpc("planOrganize", { enableAi });
    openInspectorWithPlan(data.plan, data.sandboxRoot, "Safe Dry-Run Preview");
  } catch (err) {
    showToast(`Organize error: ${err}`, "err");
    setIslandState("palette");
  }
}

async function runQuickHygiene() {
  showActiveCapsule("Mencari File Kembar...", "Memeriksa file duplikat & installer lama");
  try {
    const data = await rpc("planHygiene");
    openInspectorWithPlan(data.plan, data.sandboxRoot, "Quarantine Dry-Run");
  } catch (err) {
    showToast(`Hygiene error: ${err}`, "err");
    setIslandState("palette");
  }
}

async function runSummarizeClipboard() {
  try {
    const clipText = (await navigator.clipboard.readText()).trim();
    if (!clipText) {
      showToast("Clipboard kosong.", "err");
      return;
    }
    recordClipboardEntry(clipText);
    showActiveCapsule("Meringkas Clipboard...", "Quick TL;DR • Qwen 0.5B");
    const res = await rpc("quickTldr", { text: clipText });
    appendPaletteMessage("assistant", `**Ringkasan (${res.wordCount} kata):**\n${res.summary}`, null, true);
    setIslandState("palette");
  } catch (err) {
    showToast(`Gagal meringkas: ${err}`, "err");
    setIslandState("palette");
  }
}

async function runFormatPdfClipboard() {
  try {
    const clipText = (await navigator.clipboard.readText()).trim();
    if (!clipText) {
      showToast("Clipboard kosong.", "err");
      return;
    }
    recordClipboardEntry(clipText);
    const res = await rpc("formatClipboard", { text: clipText });
    await navigator.clipboard.writeText(res.formatted);
    appendPaletteMessage("assistant", `**Teks PDF dirapikan & disalin:**\n${res.formatted.slice(0, 350)}`, null, true);
    showToast("Teks PDF rapi & tersalin!", "ok");
    setIslandState("palette");
  } catch (err) {
    showToast(`Gagal merapikan: ${err}`, "err");
  }
}

async function runExtractTodoClipboard() {
  try {
    const clipText = (await navigator.clipboard.readText()).trim();
    if (!clipText) {
      showToast("Clipboard kosong. Salin teks catatan/tugas dulu.", "err");
      return;
    }
    const res = await rpc("extractTodos", { text: clipText });
    if (!res.items || res.items.length === 0) {
      showToast("Tidak ada item to-do yang terdeteksi di clipboard.", "err");
      return;
    }
    await navigator.clipboard.writeText(res.markdown);
    appendPaletteMessage(
      "assistant",
      `**${res.items.length} To-Do diekstrak & disalin (Markdown):**\n${res.markdown}`,
      null,
      true
    );
    showToast(`${res.items.length} To-Do disalin sebagai Markdown checklist!`, "ok");
    setIslandState("palette");
  } catch (err) {
    showToast(`Gagal ekstrak To-Do: ${err}`, "err");
  }
}

async function applyActivePlan() {
  if (!activePlan || activePlan.operations.length === 0) return;
  const selectedIds = Array.from(inspectorSelectedIds);
  if (selectedIds.length === 0) {
    showToast("Pilih minimal 1 file yang ingin dipindahkan.", "warn");
    return;
  }
  showActiveCapsule("Memindahkan File Terpilih...", `Mencatat ${selectedIds.length} aksi ke log Rollback SHA-256`);
  try {
    const res = await rpc("executePlan", {
      planId: activePlan.planId,
      confirmToken: "CONFIRM_EXECUTE",
      selectedIds,
    });
    activePlan = null;
    inspectorSelectedIds.clear();
    showToast(`Berhasil memindahkan ${res.executedCount} file • Kapan pun bisa dikembalikan di Riwayat SHA`, "ok");
    await refreshStatus();
    setIslandState("idle");
  } catch (err) {
    showToast(`Eksekusi gagal: ${err}`, "err");
    setIslandState("inspector");
  }
}

async function saveSettings(event) {
  event.preventDefault();
  const chosenStyle = document.getElementById("settings-chat-style")?.value ?? "default";
  applyChatStyle(chosenStyle);

  const categories = document
    .getElementById("settings-categories")
    .value.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const oldInstallerDays = Number.parseInt(document.getElementById("settings-days").value, 10);
  const parsedNotifDur = Number.parseInt(
    document.getElementById("settings-notif-duration")?.value || "4",
    10
  );
  const nextNotifDuration = Math.min(30, Math.max(1, Number.isNaN(parsedNotifDur) ? 4 : parsedNotifDur));
  notifDurationSec = nextNotifDuration;
  const autoStartOnBoot = Boolean(document.getElementById("chk-autostart")?.checked);
  const hotkeyVal = document.getElementById("settings-hotkey")?.value.trim() || "Alt+Space";
  const threads = Number.parseInt(document.getElementById("settings-threads").value, 10);
  const modelFileName = document.getElementById("settings-model")?.value;
  const aiMode = document.getElementById("settings-ai-mode")?.value || "hybrid";
  const rawGeminiKey = document.getElementById("settings-gemini-key")?.value.trim();

  const saveBtn = document.getElementById("btn-settings-save");
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = "Menyimpan...";
  }

  try {
    if (typeof invoke === "function") {
      void invoke("set_global_hotkey", { hotkey: hotkeyVal }).catch(() => {});
    }
    await rpc("updateConfig", {
      allowedDirectories: draftAllowedDirs,
      categories,
      oldInstallerDays,
      notifDurationSec: nextNotifDuration,
      autoStartOnBoot,
      hotkey: hotkeyVal,
      threads,
      aiMode,
      ...(modelFileName ? { modelFileName } : {}),
      ...(rawGeminiKey ? { geminiApiKey: rawGeminiKey } : {}),
    });

    // Perbarui cache lokal seketika & jalankan refresh di latar belakang (non-blocking!)
    if (latestStatusCache) {
      latestStatusCache = {
        ...latestStatusCache,
        allowedDirectories: [...draftAllowedDirs],
        categories,
        oldInstallerDays,
        notifDurationSec: nextNotifDuration,
        autoStartOnBoot,
        hotkey: hotkeyVal,
        threads,
        aiMode,
        ...(modelFileName ? { modelFileName } : {}),
        ...(rawGeminiKey ? { hasGeminiApiKey: true } : {}),
      };
    }

    showIslandNotification(
      "Pengaturan Tersimpan",
      `Hotkey: ${hotkeyVal} • Notif: ${nextNotifDuration}s`,
      "ok",
      true
    );
    void refreshStatus();
  } catch (err) {
    showToast(`Ditolak: ${err}`, "err");
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Simpan Pengaturan";
    }
  }
}

function extractWakeWordCommand(transcript) {
  const clean = String(transcript || "").trim();
  if (!clean) return null;

  // Cocokkan berbagai pelafalan STT bahasa Indonesia untuk "Halo aiKu" / "Hai aiKu" / "aiKu ..."
  const greetingWakeRe =
    /\b(?:halo|hallo|hello|hai|hey|hei|oke|ok|oi)\s+(?:ai\s*ku|aiku|ay\s*ku|ayku|aiko|eiku|haiku|i\s*ku|iku)\b[,.:!\s-]*(.*)$/i;
  const m1 = clean.match(greetingWakeRe);
  if (m1) {
    return { triggered: true, command: (m1[1] || "").trim() };
  }

  const directWakeRe = /^(?:ai\s*ku|aiku|ayku|aiko|eiku)\b[,.:!\s-]*(.*)$/i;
  const m2 = clean.match(directWakeRe);
  if (m2) {
    return { triggered: true, command: (m2[1] || "").trim() };
  }

  return null;
}

function stopWakeWordListener() {
  if (wakeWordRestartTimer) {
    clearTimeout(wakeWordRestartTimer);
    wakeWordRestartTimer = null;
  }
  if (wakeWordRecognition) {
    try {
      wakeWordRecognition.onend = null;
      wakeWordRecognition.onerror = null;
      wakeWordRecognition.onresult = null;
      wakeWordRecognition.stop();
    } catch {}
    wakeWordRecognition = null;
  }
}

let wakeWordQuickFailCount = 0;

function scheduleWakeWordRestart(delayMs = 650) {
  if (!wakeWordEnabled || wakeWordBlockedByPermission || liveVoiceActive || voiceRecorder) return;
  if (wakeWordRestartTimer) clearTimeout(wakeWordRestartTimer);
  wakeWordRestartTimer = setTimeout(() => {
    wakeWordRestartTimer = null;
    startWakeWordListener();
  }, delayMs);
}

function startWakeWordListener() {
  if (!wakeWordEnabled || wakeWordBlockedByPermission || liveVoiceActive || voiceRecorder || wakeWordRecognition) {
    return;
  }
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return;

  try {
    const rec = new SpeechRec();
    const startedAtMs = Date.now();
    wakeWordRecognition = rec;
    rec.lang = "id-ID";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let wakeDebounceTimer = null;
    let pendingWakeCommand = "";

    const activateFromWakeWord = (cmd) => {
      wakeWordQuickFailCount = 0;
      if (wakeDebounceTimer) {
        clearTimeout(wakeDebounceTimer);
        wakeDebounceTimer = null;
      }
      stopWakeWordListener();
      playSoftChime();
      liveVoiceActive = true;
      if (cmd && cmd.length >= 3) {
        void processLiveVoicePrompt(cmd);
      } else {
        listenOnceForLiveVoice('"Ya, ada apa? Aku mendengarkan..."');
      }
    };

    rec.onresult = (ev) => {
      wakeWordQuickFailCount = 0;
      if (liveVoiceActive || activeOfflineAudio) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const transcript = res?.[0]?.transcript || "";
        const matched = extractWakeWordCommand(transcript);
        if (!matched) continue;

        if (res.isFinal) {
          activateFromWakeWord(matched.command);
          return;
        }

        pendingWakeCommand = matched.command;
        if (wakeDebounceTimer) clearTimeout(wakeDebounceTimer);
        wakeDebounceTimer = setTimeout(() => {
          activateFromWakeWord(pendingWakeCommand);
        }, 650);
      }
    };

    rec.onerror = (ev) => {
      if (
        ev.error === "not-allowed" ||
        ev.error === "service-not-allowed" ||
        ev.error === "audio-capture"
      ) {
        wakeWordBlockedByPermission = true;
        stopWakeWordListener();
      }
    };

    rec.onend = () => {
      if (wakeWordRecognition === rec) {
        wakeWordRecognition = null;
      }
      if (wakeWordEnabled && !wakeWordBlockedByPermission && !liveVoiceActive && !voiceRecorder) {
        // Cegah loop restart cepat (audiodg.exe / WebView2 CPU spike) saat sedang offline atau STT memutus cepat
        const livedMs = Date.now() - startedAtMs;
        if (livedMs < 3500) {
          wakeWordQuickFailCount = Math.min(6, wakeWordQuickFailCount + 1);
        } else {
          wakeWordQuickFailCount = 0;
        }
        const backoffMs =
          wakeWordQuickFailCount === 0
            ? 800
            : Math.min(30_000, 1200 * Math.pow(2, wakeWordQuickFailCount - 1));
        scheduleWakeWordRestart(backoffMs);
      }
    };

    rec.start();
  } catch {
    wakeWordRecognition = null;
  }
}

async function processLiveVoicePrompt(rawSpoken) {
  if (!liveVoiceActive) return;
  clearLiveListeningTimers();
  stopLiveMicMeter();

  const spoken = normalizeIndonesianSpokenText(rawSpoken);
  if (!spoken) {
    listenOnceForLiveVoice();
    return;
  }

  // Perintah suara untuk menutup sesi Live Voice hands-free kembali ke siaga "Halo aiKu"
  if (/^(?:stop|berhenti|cukup|selesai|sudah|makasih\s+aiku|terima\s+kasih\s+aiku|tidur\s+aiku)[!.]*$/i.test(spoken)) {
    stopLiveVoice(false);
    setIslandState("idle");
    return;
  }

  const modelShort = formatShortModelName(latestStatusCache?.modelFileName);
  chatHistory.push({ role: "user", content: spoken });
  appendPaletteMessage("user", spoken);
  showActiveCapsule(`"${spoken.slice(0, 44)}"`, `Live Voice • ${modelShort} berpikir...`);

  let liveTranscript = "";
  let startedSpeakingVisual = false;
  const voiceSession = createRealtimeVoiceSession(() => {
    if (liveVoiceActive) {
      // Jeda 350ms agar sisa gema speaker laptop hilang total sebelum mikrofon mendengarkan lagi
      setTimeout(() => {
        if (liveVoiceActive) listenOnceForLiveVoice();
      }, 350);
    }
  });

  const markSpeaking = () => {
    if (startedSpeakingVisual || !liveVoiceActive) return;
    startedSpeakingVisual = true;
    document.querySelector(".ai-orb")?.classList.add("speaking");
    const subEl = document.getElementById("active-subtitle");
    if (subEl) subEl.textContent = "Live Voice • aiKu berbicara (klik orb untuk menyela)";
  };

  try {
    const res = await rpcStream(
      "chat",
      {
        message: spoken,
        history: chatHistory.slice(-8),
        enableAiForFiles: document.getElementById("chk-ai-docs")?.checked ?? false,
        streamVoice: Boolean(voiceSession.useOfflineWav),
        enableThinking: false,
        ...(currentEngineOverride ? { engineOverride: currentEngineOverride } : {}),
      },
      (chunk) => {
        if (!liveVoiceActive) return;
        liveTranscript += chunk;
        voiceSession.pushTextToken(chunk);
        if (!voiceSession.useOfflineWav && liveTranscript.length >= 16) {
          markSpeaking();
        }
        const titleEl = document.getElementById("active-title");
        if (titleEl) {
          titleEl.textContent = liveTranscript.trim().slice(-56);
        }
      },
      (wavB64) => {
        if (!liveVoiceActive) return;
        markSpeaking();
        voiceSession.pushAudioBase64(wavB64);
      }
    );

    chatHistory.push({ role: "assistant", content: res.reply.slice(0, 3800) });
    appendPaletteMessage("assistant", res.reply, res.attachment?.files ?? null, false, res.meta || null);

    if (res.attachment?.type === "plan" && res.attachment.plan) {
      stopLiveVoice(false);
      openInspectorWithPlan(res.attachment.plan, res.attachment.sandboxRoot);
      speakText(res.reply);
      return;
    }

    if (!liveTranscript.trim() && res.reply) {
      markSpeaking();
      speakText(res.reply, () => {
        if (liveVoiceActive) listenOnceForLiveVoice();
      });
      return;
    }

    voiceSession.finishStream();
  } catch (err) {
    showToast(`Live Voice error: ${err}`, "err");
    stopLiveVoice(true);
  }
}

/**
 * Mode Mendengarkan Akurat ala Gemini Live:
 * - Eksklusif 1 jalur mikrofon (tanpa bentrok WASAPI) + maxAlternatives=3 + tunggu koreksi kalimat final (isFinal)!
 * - Smart Adaptive Silence VAD: memberi ruang tarik napas 1.1-1.45 detik, lalu memicu finalisasi STT sebelum mengirim teks.
 * - Auto-timeout tenang (14 detik sunyi -> kembali ke siaga "Halo aiKu").
 */
function listenOnceForLiveVoice(promptLabel = '"Silakan bicara..."') {
  if (!liveVoiceActive) return;
  stopWakeWordListener();
  clearLiveListeningTimers();
  stopLiveMicMeter();

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    stopLiveVoice(true);
    showToast("Mikrofon/SpeechRecognition tidak tersedia di WebView ini.", "err");
    return;
  }

  document.querySelector(".ai-orb")?.classList.remove("speaking");
  showActiveCapsule(promptLabel, "Live Voice • Mendengarkan alami...");
  pulseListeningOrbVisual(0.2);

  const recognition = new SpeechRec();
  activeRecognition = recognition;
  recognition.lang = "id-ID";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;

  let committed = false;
  let waitingFinalFlush = false;
  let accumulatedFinal = "";
  let latestInterim = "";

  const finalizeAndSend = () => {
    if (committed || !liveVoiceActive) return;
    const fullSpoken = normalizeIndonesianSpokenText(`${accumulatedFinal} ${latestInterim}`);
    if (!fullSpoken) return;
    committed = true;
    clearLiveListeningTimers();
    stopLiveMicMeter();
    if (activeRecognition === recognition) activeRecognition = null;
    void processLiveVoicePrompt(fullSpoken);
  };

  const requestGracefulCommit = () => {
    if (committed || waitingFinalFlush || !liveVoiceActive) return;
    clearLiveListeningTimers();
    // Jika masih ada kata interim yang belum difinalisasi oleh mesin STT, panggil stop() dulu
    // dan tunggu event onend agar koreksi kalimat final (isFinal=true) masuk lebih dulu!
    if (latestInterim) {
      waitingFinalFlush = true;
      const subEl = document.getElementById("active-subtitle");
      if (subEl) subEl.textContent = "Live Voice • Menyempurnakan teks...";
      try {
        recognition.stop();
      } catch {
        finalizeAndSend();
      }
      // Pengaman jika onend tidak datang dalam 600ms
      liveSilenceCommitTimer = setTimeout(() => {
        finalizeAndSend();
      }, 600);
      return;
    }
    try {
      recognition.onend = null;
      recognition.stop();
    } catch {}
    finalizeAndSend();
  };

  // Jika 14 detik tidak ada suara sama sekali, tutup dengan tenang ke Idle Pill & kembali siaga "Halo aiKu"
  liveIdleTimeoutTimer = setTimeout(() => {
    if (!committed && liveVoiceActive && !accumulatedFinal && !latestInterim) {
      stopLiveVoice(false);
      setIslandState("idle");
    }
  }, 14_000);

  recognition.onspeechstart = () => {
    if (liveVoiceActive) pulseListeningOrbVisual(0.82);
  };

  recognition.onspeechend = () => {
    if (liveVoiceActive) pulseListeningOrbVisual(0.25);
  };

  recognition.onresult = (e) => {
    if (committed || !liveVoiceActive) return;

    let finalPart = "";
    let interimPart = "";
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i];
      if (!res) continue;
      if (res.isFinal) {
        finalPart += `${pickBestRecognitionAlternative(res)} `;
      } else {
        interimPart += res[0]?.transcript || "";
      }
    }

    accumulatedFinal = finalPart.trim();
    latestInterim = interimPart.trim();
    const preview = normalizeIndonesianSpokenText(`${accumulatedFinal} ${latestInterim}`);

    if (preview) {
      if (liveIdleTimeoutTimer) {
        clearTimeout(liveIdleTimeoutTimer);
        liveIdleTimeoutTimer = null;
      }
      pulseListeningOrbVisual(latestInterim ? 0.78 : 0.42);
      const titleEl = document.getElementById("active-title");
      const subEl = document.getElementById("active-subtitle");
      if (titleEl) titleEl.textContent = `"${preview.slice(-58)}"`;
      if (subEl) subEl.textContent = "Live Voice • Mendengarkan...";

      if (waitingFinalFlush) {
        return;
      }

      // Smart Adaptive Silence VAD:
      // Tunggu 1.1s jika segmen terakhir sudah isFinal, atau 1.45s jika masih interim agar tidak terpotong!
      const lastWasFinal = Boolean(e.results[e.results.length - 1]?.isFinal);
      const wordCount = preview.split(/\s+/).filter(Boolean).length;
      const silenceMs = lastWasFinal && wordCount >= 3 ? 1100 : 1450;

      if (liveSilenceCommitTimer) clearTimeout(liveSilenceCommitTimer);
      liveSilenceCommitTimer = setTimeout(() => {
        requestGracefulCommit();
      }, silenceMs);
    }
  };

  recognition.onend = () => {
    if (activeRecognition === recognition) activeRecognition = null;
    if (committed || !liveVoiceActive) return;

    const leftover = normalizeIndonesianSpokenText(`${accumulatedFinal} ${latestInterim}`);
    if (leftover) {
      finalizeAndSend();
      return;
    }
    setTimeout(() => {
      if (liveVoiceActive && !committed) listenOnceForLiveVoice(promptLabel);
    }, 300);
  };

  recognition.onerror = (ev) => {
    if (activeRecognition === recognition) activeRecognition = null;
    if (committed || !liveVoiceActive) return;
    if (ev.error === "no-speech" || ev.error === "aborted") {
      const leftover = normalizeIndonesianSpokenText(`${accumulatedFinal} ${latestInterim}`);
      if (leftover) {
        finalizeAndSend();
      } else {
        setTimeout(() => {
          if (liveVoiceActive && !committed) listenOnceForLiveVoice(promptLabel);
        }, 350);
      }
    } else if (ev.error === "network" && liveVoiceNetworkRetries < 2) {
      liveVoiceNetworkRetries += 1;
      setTimeout(() => {
        if (liveVoiceActive && !committed) listenOnceForLiveVoice(promptLabel);
      }, 650);
    } else {
      const friendlyErr =
        ev.error === "network"
          ? "Layanan Speech-to-Text butuh koneksi internet stabil (atau diblokir WebView/VPN)."
          : ev.error === "not-allowed"
            ? "Izin mikrofon ditolak — aktifkan izin mic untuk aiku di Windows Settings."
            : `Mic error: ${ev.error}`;
      showToast(friendlyErr, "err");
      stopLiveVoice(true);
    }
  };

  recognition.start();
}

let liveVoiceNetworkRetries = 0;

function startVoiceInput() {
  if (liveVoiceActive) {
    stopLiveVoice(true);
    return;
  }
  const hadWakeWord = Boolean(wakeWordRecognition);
  stopWakeWordListener();
  liveVoiceActive = true;
  liveVoiceNetworkRetries = 0;
  if (hadWakeWord) {
    // Beri jeda singkat agar WebView2 melepas sesi wake-word sebelum membuka sesi Live Voice
    setTimeout(() => {
      if (liveVoiceActive) listenOnceForLiveVoice();
    }, 180);
  } else {
    listenOnceForLiveVoice();
  }
}

let wallpaperGraphEnabled = localStorage.getItem("aiku_wallpaper_graph") === "1";

function syncLiveReasoningGraph() {
  // Data percakapan lokal otomatis masuk ke Unified AI Memory Hub (worker.ts) dan tampil di Live Wallpaper Graph.
}

function initGraphViewPanel() {
  const toggleBtn = document.getElementById("btn-palette-graph");
  if (!toggleBtn) return;

  const syncBtnVisual = (active) => {
    wallpaperGraphEnabled = Boolean(active);
    toggleBtn.classList.toggle("active", wallpaperGraphEnabled);
    toggleBtn.dataset.tip = wallpaperGraphEnabled
      ? "Knowledge Graph Widget: AKTIF (Klik untuk tutup)"
      : "Knowledge Graph Widget: NONAKTIF (Klik untuk buka widget ringan)";
    if (wallpaperGraphEnabled) {
      window.aikuLiveControls?.upsert("graph-widget", {
        priority: 56,
        variant: "neutral",
        iconKey: "graph-on",
        iconHtml: HOVER_SVG_ICONS.spark,
        title: "Graph Widget",
        meta: "ON",
        tip: "Widget Knowledge Graph aktif di desktop",
        onOpen: () => {
          setIslandState("palette");
          ledgeHub?.switchTab("ai");
        },
        actions: [
          {
            id: "close",
            label: "Tutup",
            tone: "danger",
            tip: "Tutup jendela Knowledge Graph Widget",
            onClick: () => void applyWallpaperState(false, false),
          },
        ],
      });
    } else {
      window.aikuLiveControls?.remove("graph-widget");
    }
  };

  const applyWallpaperState = async (enable, silent = false) => {
    try {
      if (typeof invoke === "function") {
        const res = await invoke("set_wallpaper_graph_enabled", { enabled: enable });
        syncBtnVisual(Boolean(res));
        localStorage.setItem("aiku_wallpaper_graph", res ? "1" : "0");
        if (res) {
          void rpc("syncAntigravityMemory").catch(() => {});
        }
        if (!silent) {
          showToast(
            res
              ? "Knowledge Graph Widget dibuka di pojok kanan bawah!"
              : "Knowledge Graph Widget ditutup.",
            "ok"
          );
        }
      } else {
        const resp = await fetch("/api/wallpaper-toggle", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-AiKu-Token": getSessionToken(),
          },
          body: JSON.stringify({ enabled: enable }),
        });
        const data = await resp.json();
        const active = Boolean(data?.enabled);
        syncBtnVisual(active);
        localStorage.setItem("aiku_wallpaper_graph", active ? "1" : "0");
        if (active) {
          void rpc("syncAntigravityMemory").catch(() => {});
        }
        if (!silent) {
          showToast(
            active
              ? "Knowledge Graph Widget dibuka di pojok kanan bawah!"
              : "Knowledge Graph Widget ditutup.",
            "ok"
          );
        }
      }
    } catch (err) {
      showToast(`Gagal mengatur Live Wallpaper: ${err}`, "err");
    }
  };

  toggleBtn.addEventListener("click", () => {
    void applyWallpaperState(!wallpaperGraphEnabled, false);
  });

  // Pulihkan status wallpaper tersimpan saat startup
  if (typeof invoke === "function") {
    void invoke("get_wallpaper_graph_status")
      .then((running) => {
        if (running) {
          syncBtnVisual(true);
        } else if (wallpaperGraphEnabled) {
          void applyWallpaperState(true, true);
        } else {
          syncBtnVisual(false);
        }
      })
      .catch(() => syncBtnVisual(false));
  } else {
    syncBtnVisual(false);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Klik di luar Dynamic Island -> mengecil ke State 1 (Idle Pill), TIDAK auto-hide!
  // Tekan Ctrl 2x cepat -> Toggle Hide / Show penuh!
  if (typeof listen === "function") {
    void listen("island-blur", () => {
      setIdleHovered(false);
      const current = document.getElementById("island")?.dataset.state;
      // Jangan menutup banner notifikasi masuk (activeNotifMode) saat user klik di aplikasi lain;
      // biarkan hitung mundur durasi notifikasi selesai dengan tenang!
      if (current && current !== "idle" && current !== "active") {
        setIslandState("idle");
      }
    });
    void listen("aiku-native-notifications", (ev) => {
      const payload = ev?.payload;
      if (payload && Array.isArray(payload.allItems)) {
        ingestNotificationBatch(payload.allItems, "Native Push 0.7s");
      }
    });
    void listen("island-cursor-enter", () => {
      revealFromAutoHide();
      if (document.getElementById("island")?.dataset.state === "idle") {
        setIdleHovered(true);
      }
    });
    void listen("island-cursor-leave", () => {
      setIdleHovered(false);
    });
    void listen("island-toggle-auto-hide", () => {
      setAutoHideEnabled(!autoHideEnabled, { fromHotkey: true });
    });
    void listen("island-toggle-hide", () => {
      setAutoHideEnabled(!autoHideEnabled, { fromHotkey: true });
    });
    void listen("island-summon", () => {
      revealFromAutoHide();
      setIslandState("palette");
    });
    void listen("ai-chat-chunk", (ev) => {
      const p = ev.payload;
      if (p && typeof p === "object" && typeof p.chunk === "string") {
        const entry = activeStreamHandlers.get(p.id);
        entry?.onChunk?.(p.chunk);
      } else if (typeof p === "string") {
        for (const entry of activeStreamHandlers.values()) {
          entry.onChunk?.(p);
        }
      }
    });
    void listen("ai-audio-chunk", (ev) => {
      const p = ev.payload;
      if (p && typeof p === "object" && typeof p.audio === "string") {
        const entry = activeStreamHandlers.get(p.id);
        entry?.onAudioChunk?.(p.audio);
      } else if (typeof p === "string") {
        for (const entry of activeStreamHandlers.values()) {
          entry.onAudioChunk?.(p);
        }
      }
    });
  }

  // Hover deterministik (berfungsi baik di Tauri maupun di preview browser lokal)
  const rootIslandEl = document.getElementById("island");
  const autoHideStripEl = document.getElementById("auto-hide-strip");
  const autoHideToggleCb = document.getElementById("ls-auto-hide");

  syncAutoHideToggleUi();
  autoHideToggleCb?.addEventListener("change", () => {
    setAutoHideEnabled(Boolean(autoHideToggleCb.checked), { fromHotkey: false });
  });

  autoHideStripEl?.addEventListener("mouseenter", () => {
    revealFromAutoHide();
    if (rootIslandEl?.dataset.state === "idle") {
      setIdleHovered(true);
    }
  });
  autoHideStripEl?.addEventListener("click", () => {
    revealFromAutoHide();
    setIslandState("palette");
  });

  rootIslandEl?.addEventListener("mouseenter", () => {
    revealFromAutoHide();
    if (rootIslandEl.dataset.state === "idle") {
      setIdleHovered(true);
    }
  });
  rootIslandEl?.addEventListener("mouseleave", () => {
    if (!currentStretchDragging) {
      setIdleHovered(false);
    }
  });

  // ResizeObserver & fokus <select> menjaga hit-box selalu presisi mengikuti ukuran nyata Dynamic Island!
  if (typeof ResizeObserver === "function" && rootIslandEl) {
    const ro = new ResizeObserver(() => {
      pushHitBox();
    });
    ro.observe(rootIslandEl);
    const toastEl = document.getElementById("island-toast");
    if (toastEl) ro.observe(toastEl);
    const swEl = document.getElementById("aiku-settings-window");
    if (swEl) ro.observe(swEl);
  }
  document.addEventListener("focusin", () => pushHitBox());
  document.addEventListener("focusout", () => setTimeout(() => pushHitBox(), 60));
  document.addEventListener("change", () => setTimeout(() => pushHitBox(), 40));

  // Klik di mana pun di luar Dynamic Island (area kosong halaman, atau jendela lain / aplikasi lain) -> mengecil ke Idle Pill
  const collapseOnOutsideInteraction = () => {
    if (currentStretchDragging || liveVoiceActive) return;
    const current = document.getElementById("island")?.dataset.state;
    if (!current || current === "idle") return;
    if (current === "active" && !activeNotifMode) return;
    if (document.activeElement?.tagName === "SELECT") return;
    setIslandState("idle");
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        e.target instanceof Element &&
        e.target.closest(".notch-wrapper, #aiku-settings-window, #island-toast, #aiku-dropdown-portal")
      ) {
        return;
      }
      collapseOnOutsideInteraction();
    },
    true
  );
  // Mode browser / jendela biasa: kehilangan fokus (klik jendela lain) juga mengecilkan kapsul
  window.addEventListener("blur", () => {
    if (typeof listen === "function") return; // Di Tauri sudah ditangani event native island-blur
    setTimeout(collapseOnOutsideInteraction, 80);
  });

  document.getElementById("view-idle").addEventListener("click", (e) => {
    if (suppressNextClick || e.target.closest("#btn-idle-mic, #idle-companion-slot, #idle-live-controls, #idle-hover-dock")) return;
    setIslandState("palette");
  });
  document.getElementById("btn-customize-hover")?.addEventListener("click", (e) => {
    e.stopPropagation();
    void openSecurityDrawer("shortcuts");
  });
  document.getElementById("btn-idle-mic").addEventListener("click", (e) => {
    e.stopPropagation();
    startVoiceInput();
  });
  document.getElementById("active-voice-visual")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!liveVoiceActive) return;
    // Tap-to-Interrupt (Barge-In ala Gemini Live): hentikan suara AI & langsung dengarkan lagi!
    stopActiveSpeech();
    document.querySelector(".ai-orb")?.classList.remove("speaking");
    listenOnceForLiveVoice('"Ya, lanjutkan..."');
  });
  document.getElementById("btn-active-plus5")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (timerRemainingSec > 0) {
      timerRemainingSec += 300;
      const clock = formatTimerClock(timerRemainingSec);
      const titleEl = document.getElementById("active-title");
      if (titleEl && /^\d{1,2}:\d{2}/.test(titleEl.textContent || "")) {
        titleEl.textContent = clock;
      }
      showToast("+5 menit ditambahkan ke timer.", "ok");
    }
  });
  document.getElementById("btn-active-stop").addEventListener("click", () => {
    if (activeNotifMode) {
      if (activeNotifTimer) clearTimeout(activeNotifTimer);
      activeNotifTimer = null;
      activeNotifMode = false;
      document.getElementById("active-notif-track")?.classList.add("hidden");
      document.getElementById("active-notif-visual")?.classList.add("hidden");
      document.getElementById("active-voice-visual")?.classList.remove("hidden");
      setIslandState("idle");
      return;
    }
    if (timerRemainingSec > 0 && !liveVoiceActive) {
      stopFocusTimer(false);
      setIslandState("idle");
      return;
    }
    stopLiveVoice(true);
  });
  document.getElementById("chip-live-voice")?.addEventListener("click", () => startVoiceInput());

  // Quiet Redesign v2.0: Engine Quick Switcher Popover + Chat/Hitung/File Mode Pills + File Attach
  document.getElementById("btn-engine-pill")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = document.getElementById("engine-quick-popover");
    if (!pop) return;
    if (!pop.classList.contains("hidden")) {
      pop.classList.add("panel-closing");
      setTimeout(() => {
        morphIslandHeight(() => {
          pop.classList.add("hidden");
          pop.classList.remove("panel-closing");
        });
      }, 150);
    } else {
      renderQuickEnginePopover();
      morphIslandHeight(() => {
        pop.classList.remove("hidden", "panel-closing");
      });
    }
    trackHitBoxForMs((window.aikuMotionPrefs?.getDurMs?.() ?? 560) + 180);
  });
  document.getElementById("eqp-open-hub")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("engine-quick-popover")?.classList.add("hidden");
    void openSecurityDrawer("ai-hub");
  });
  document.getElementById("btn-welcome-ai-hub")?.addEventListener("click", () => {
    void openSecurityDrawer("ai-hub");
  });
  document.addEventListener("click", (e) => {
    const pop = document.getElementById("engine-quick-popover");
    if (pop && !pop.classList.contains("hidden")) {
      if (!(e.target instanceof Element) || !e.target.closest("#engine-quick-popover, #btn-engine-pill, #welcome-engine-badge")) {
        pop.classList.add("hidden");
      }
    }
  });

  document.querySelectorAll("#ai-mode-pills .ai-mode-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("#ai-mode-pills .ai-mode-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      aiCommandSubMode = pill.getAttribute("data-ai-sub") || "chat";
      const inp = document.getElementById("palette-input");
      if (inp) {
        if (aiCommandSubMode === "calc") {
          inp.placeholder = "Ketik hitungan atau konversi (mis. 18% dari 2.450.000, 24px to rem)...";
        } else if (aiCommandSubMode === "file") {
          inp.placeholder = "Cari file, baca dokumen, atau ketik 'rapikan file'...";
        } else {
          inp.placeholder = "Tanya aiku, hitung, cari file, atau ketik perintah...";
        }
        inp.focus();
      }
    });
  });

  document.getElementById("btn-chat-attach")?.addEventListener("click", () => {
    document.getElementById("chat-file-picker")?.click();
  });
  document.getElementById("chat-file-picker")?.addEventListener("change", async (ev) => {
    const input = ev.target;
    const files = Array.from(input?.files ?? []);
    if (files.length === 0) return;
    try {
      const first = files[0];
      const ext = (first.name.split(".").pop() || "").toLowerCase();
      if (["jpg", "jpeg", "png", "webp", "bmp"].includes(ext)) {
        await window.aikuPowerToolsApi?.openOcrWithFile?.(first);
      } else if (
        ["txt", "md", "json", "csv", "log", "js", "ts", "tsx", "jsx", "py", "rs", "html", "css", "yaml", "yml"].includes(ext)
      ) {
        const snippet = (await first.text()).slice(0, 3400);
        void handleChatPrompt(`Analisis & ringkas isi file "${first.name}" berikut:\n\n${snippet}`);
      } else {
        showSmartDropHub(files);
      }
    } finally {
      input.value = "";
    }
  });

  document.getElementById("palette-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("palette-input");
    const val = input.value.trim();
    input.value = "";
    if (!val) return;
    if (browserSearchMode) {
      setBrowserSearchInputMode(false);
      void rpc("openBrowserSearch", { target: val })
        .then((res) => showToast(res.message, "ok"))
        .catch((err) => showToast(`Gagal membuka browser: ${err}`, "err"));
      return;
    }
    void handleChatPrompt(val);
  });
  const thinkToggleBtn = document.getElementById("btn-palette-think");
  if (thinkToggleBtn) {
    thinkToggleBtn.classList.toggle("active", chatThinkingEnabled);
    thinkToggleBtn.addEventListener("click", () => {
      chatThinkingEnabled = !chatThinkingEnabled;
      localStorage.setItem("aiku_chat_thinking", chatThinkingEnabled ? "1" : "0");
      thinkToggleBtn.classList.toggle("active", chatThinkingEnabled);
      showToast(
        chatThinkingEnabled ? "Mode Thinking Chat: ON" : "Mode Thinking Chat: OFF",
        "info",
        chatThinkingEnabled
          ? "Berpikir mendalam aktif di Chat (tetap OFF saat Voice)"
          : "Jawaban langsung cepat tanpa jeda thinking"
      );
    });
  }
  const ttsToggleBtn = document.getElementById("btn-palette-tts");
  if (ttsToggleBtn) {
    ttsToggleBtn.classList.toggle("active", autoSpeakChat);
    ttsToggleBtn.addEventListener("click", () => {
      autoSpeakChat = !autoSpeakChat;
      localStorage.setItem("aiku_auto_speak", autoSpeakChat ? "1" : "0");
      ttsToggleBtn.classList.toggle("active", autoSpeakChat);
      if (!autoSpeakChat) stopActiveSpeech();
      showToast(
        autoSpeakChat ? "Auto-Bicara Realtime Aktif" : "Auto-Bicara Dimatikan",
        "info",
        autoSpeakChat ? "Balasan chat akan langsung disuarakan per-kalimat" : ""
      );
    });
  }
  document.getElementById("btn-palette-mic").addEventListener("click", startVoiceInput);
  document.getElementById("btn-open-inbox")?.addEventListener("click", () => {
    const panel = document.getElementById("inbox-panel");
    if (panel && !panel.classList.contains("hidden")) {
      closeInboxPanel();
    } else {
      openInboxPanel();
    }
  });
  document.getElementById("btn-inbox-close")?.addEventListener("click", () => closeInboxPanel());
  document.getElementById("inbox-filter-all")?.addEventListener("click", () => {
    inboxFilter = "all";
    document.getElementById("inbox-filter-all")?.classList.add("active");
    document.getElementById("inbox-filter-wa")?.classList.remove("active");
    renderInboxList();
  });
  document.getElementById("inbox-filter-wa")?.addEventListener("click", () => {
    inboxFilter = "wa";
    document.getElementById("inbox-filter-wa")?.classList.add("active");
    document.getElementById("inbox-filter-all")?.classList.remove("active");
    renderInboxList();
  });
  document.getElementById("btn-inbox-sim")?.addEventListener("click", () => {
    const now = Date.now();
    const samples = [
      {
        id: `sim-wa-${now}-1`,
        appId: "WhatsAppDesktop",
        appName: "WhatsApp",
        isWhatsApp: true,
        sender: "Raka Pratama",
        body: "Bro, file presentasi yang tadi sudah beres belum?",
        arrivalTimeMs: now,
      },
      {
        id: `sim-wa-${now}-2`,
        appId: "WhatsAppDesktop",
        appName: "WhatsApp",
        isWhatsApp: true,
        sender: "Dina Kartika",
        body: "Jadi meeting jam 10 nanti atau mundur ya?",
        arrivalTimeMs: now - 15000,
      },
    ];
    inboxItems = [...samples, ...inboxItems].slice(0, 30);
    selectedInboxId = samples[0].id;
    lastActiveNotifInboxId = samples[0].id;
    renderInboxList();
    showIslandNotification(
      `WhatsApp • ${samples[0].sender}`,
      samples[0].body,
      "info",
      true
    );
  });
  document.getElementById("btn-inbox-draft")?.addEventListener("click", async () => {
    const selected = inboxItems.find((it) => it.id === selectedInboxId);
    const input = document.getElementById("inbox-reply-input");
    const draftBtn = document.getElementById("btn-inbox-draft");
    if (!selected || !input || !draftBtn) return;
    draftBtn.disabled = true;
    draftBtn.textContent = "Menulis...";
    try {
      const res = await rpc("draftReply", { sender: selected.sender, body: selected.body });
      input.value = res.draft || "";
      input.focus();
    } catch (err) {
      showToast(`Gagal membuat draf: ${err}`, "err");
    } finally {
      draftBtn.disabled = false;
      draftBtn.textContent = "Draft AI";
    }
  });
  document.getElementById("inbox-reply-box")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const selected = inboxItems.find((it) => it.id === selectedInboxId);
    const input = document.getElementById("inbox-reply-input");
    const replyText = input?.value.trim();
    if (!selected || !replyText) return;
    try {
      await navigator.clipboard.writeText(replyText);
    } catch {}
    if (selected.isWhatsApp) {
      try {
        if (typeof invoke === "function") {
          await invoke("open_whatsapp_reply", { text: replyText });
        } else {
          await rpc("replyWhatsApp", { text: replyText });
        }
        if (input) input.value = "";
        showIslandNotification(
          `Membuka WhatsApp (${selected.sender})`,
          "Balasan siap kirim & sudah disalin ke clipboard",
          "ok"
        );
      } catch (err) {
        showToast(`Gagal membuka WhatsApp: ${err}`, "err");
      }
    } else {
      if (input) input.value = "";
      showIslandNotification("Balasan Disalin", `Teks balasan untuk ${selected.sender} disalin ke clipboard`, "ok");
    }
  });

  // Klik area notifikasi Fase 2 -> jika dari Inbox/WA langsung buka Inbox; jika notif umum langsung tutup ke Idle
  document.getElementById("view-active")?.addEventListener("click", (e) => {
    if (e.target.closest("#btn-active-stop, #btn-active-plus5") || !activeNotifMode) return;
    const inboxId = lastActiveNotifInboxId;
    lastActiveNotifInboxId = null;
    clearActiveNotifVisuals();
    if (inboxId) {
      setIslandState("palette");
      openInboxPanel(inboxId);
    } else {
      setIslandState("idle");
    }
  });

  document.getElementById("btn-open-security").addEventListener("click", () => {
    const win = document.getElementById("aiku-settings-window");
    if (win && !win.classList.contains("hidden")) {
      closeSettingsWindow();
    } else {
      void openSecurityDrawer("appearance");
    }
  });
  document.getElementById("btn-quit-app").addEventListener("click", () => {
    if (typeof invoke === "function") void invoke("quit_app");
    else window.close();
  });

  document.getElementById("chip-organize")?.addEventListener("click", () => void runQuickOrganize());
  document.getElementById("chip-clipboard")?.addEventListener("click", () => void runSummarizeClipboard());
  document.getElementById("chip-hygiene")?.addEventListener("click", () => void runQuickHygiene());
  document.getElementById("chip-format-pdf")?.addEventListener("click", () => void runFormatPdfClipboard());
  document.getElementById("chip-extract-todo")?.addEventListener("click", () => void runExtractTodoClipboard());
  document.getElementById("chip-pomodoro")?.addEventListener("click", () => {
    if (timerRemainingSec > 0) {
      stopFocusTimer(false);
    } else {
      startFocusTimer(25 * 60);
      showToast("Timer fokus 25 menit dimulai! Lihat hitung mundur di Idle Pill.", "ok");
    }
  });
  document.getElementById("chip-more-tools")?.addEventListener("click", (e) => {
    const moreGrid = document.getElementById("more-tools-grid");
    const btn = e.currentTarget;
    if (moreGrid) {
      const isHidden = moreGrid.classList.toggle("hidden");
      btn.classList.toggle("active", !isHidden);
    }
  });
  document.getElementById("chip-clip-history")?.addEventListener("click", () => showClipboardHistory());

  // Tombol Quick-Start pada Welcoming Hero Card & Reset Chat
  document.querySelectorAll(".welcome-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const promptText = pill.getAttribute("data-prompt");
      if (promptText) {
        void handleChatPrompt(promptText);
      }
    });
  });

  // Interaktivitas Welcoming Hero Card (Spotlight, Emblem, Engine Switcher, Tips & Live Clock)
  const welcomeCardEl = document.getElementById("palette-welcome");
  if (welcomeCardEl) {
    welcomeCardEl.addEventListener("pointermove", (e) => {
      const rect = welcomeCardEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      welcomeCardEl.style.setProperty("--mx", `${xPct.toFixed(1)}%`);
      welcomeCardEl.style.setProperty("--my", `${yPct.toFixed(1)}%`);
    });
    welcomeCardEl.addEventListener("pointerleave", () => {
      welcomeCardEl.style.setProperty("--mx", "18%");
      welcomeCardEl.style.setProperty("--my", "12%");
    });
  }

  document.getElementById("welcome-emblem-btn")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    btn.classList.remove("is-pulsing");
    void btn.offsetWidth;
    btn.classList.add("is-pulsing");
    setTimeout(() => btn.classList.remove("is-pulsing"), 240);
    cycleWelcomeTip(true);
    updateWelcomeClock();
  });

  document.getElementById("welcome-engine-badge")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("btn-engine-pill")?.click();
  });

  document.getElementById("btn-welcome-tip-next")?.addEventListener("click", () => {
    cycleWelcomeTip(true);
  });

  updateWelcomeClock();
  setInterval(() => {
    const wc = document.getElementById("palette-welcome");
    if (wc && !wc.classList.contains("hidden")) {
      updateWelcomeClock();
    }
  }, 30000);
  setInterval(() => {
    const wc = document.getElementById("palette-welcome");
    const islandNode = document.getElementById("island");
    if (wc && !wc.classList.contains("hidden") && islandNode?.dataset.state === "palette") {
      cycleWelcomeTip(true);
    }
  }, 9500);

  document.getElementById("btn-clear-chat")?.addEventListener("click", () => clearChatConversation());

  // Music Player Controls (Windows 11 GSMTC)
  document.getElementById("btn-media-prev")?.addEventListener("click", () => void pollMediaPlayer("prev"));
  document.getElementById("btn-media-toggle")?.addEventListener("click", () => void pollMediaPlayer("toggle"));
  document.getElementById("btn-media-next")?.addEventListener("click", () => void pollMediaPlayer("next"));

  // =========================================================================
  // SMART DROP ACTION HUB — Seret File Apa Saja ke Dynamic Island -> Aksi 1-Klik!
  // Mendukung Native OS Drag-Drop Tauri v2 (tauri://drag-drop) & HTML5 Drop.
  // =========================================================================
  const islandEl = document.getElementById("island");
  const smartDropSheet = document.getElementById("smart-drop-sheet");
  const sdExtBadge = document.getElementById("sd-ext-badge");
  const sdFileTitle = document.getElementById("sd-file-title");
  const sdFileSize = document.getElementById("sd-file-size");
  const sdActionsGrid = document.getElementById("sd-actions-grid");
  const sdCloseBtn = document.getElementById("sd-btn-close");

  function hideSmartDropSheet() {
    smartDropSheet?.classList.add("hidden");
    trackHitBoxForMs(240);
  }

  sdCloseBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    hideSmartDropSheet();
  });

  function formatDropBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function buildSmartDropActions(files) {
    const count = files.length;
    const first = files[0];
    const exts = files.map((f) => (f.name.split(".").pop() || "").toLowerCase());
    const allPdf = exts.every((e) => e === "pdf");
    const allImg = exts.every((e) => ["jpg", "jpeg", "png", "webp", "bmp", "gif"].includes(e));
    const isWord = count === 1 && ["docx", "doc", "rtf"].includes(exts[0]);
    const isPpt = count === 1 && ["pptx", "ppt"].includes(exts[0]);
    const isExcel = count === 1 && ["xlsx", "xls", "csv"].includes(exts[0]);
    const isHtml = count === 1 && ["html", "htm"].includes(exts[0]);
    const allText = exts.every((e) =>
      ["txt", "md", "json", "csv", "log", "js", "ts", "tsx", "jsx", "py", "css", "html", "htm", "xml", "yaml", "yml"].includes(e)
    );

    const api = window.aikuPowerToolsApi;
    const actions = [];

    const addDocForgeRun = (label, badge, tone, toolId, extraOpts = {}) => {
      actions.push({
        label,
        badge,
        tone,
        run: async () => {
          await api?.runDocForgeInstant(toolId, files, extraOpts);
          hideSmartDropSheet();
        },
      });
    };

    if (allPdf && count >= 2) {
      addDocForgeRun(`Gabung ${count} PDF`, "+", "red", "merge");
      actions.push({
        label: "Buka di DocForge",
        badge: "PDF",
        tone: "slate",
        run: async () => {
          hideSmartDropSheet();
          api?.openDocForgeWithFiles("merge", files);
        },
      });
    } else if (allPdf && count === 1) {
      addDocForgeRun("PDF → Word", "W", "blue", "pdf_to_word");
      addDocForgeRun("PDF → JPG", "JPG", "amber", "pdf_to_jpg");
      addDocForgeRun("PDF → PPT", "P", "coral", "pdf_to_ppt");
      addDocForgeRun("PDF → Excel", "X", "green", "pdf_to_excel");
      addDocForgeRun("Kompres PDF", "↓", "green", "compress");
      addDocForgeRun("PDF → PDF/A", "/A", "slate", "pdf_to_pdfa");
      actions.push({
        label: "Potong / Putar / Watermark",
        badge: "✂",
        tone: "red",
        run: async () => {
          hideSmartDropSheet();
          api?.openDocForgeWithFiles("split", files);
        },
      });
    } else if (allImg) {
      addDocForgeRun(count > 1 ? `${count} Gambar → PDF` : "JPG → PDF", "PDF", "amber", "jpg_to_pdf");
      if (count === 1) {
        actions.push({
          label: "Baca Teks (OCR)",
          badge: "OCR",
          tone: "blue",
          run: async () => {
            hideSmartDropSheet();
            await api?.openOcrWithFile(first);
          },
        });
        actions.push({
          label: "Kompres / Ubah Format",
          badge: "↓",
          tone: "green",
          run: async () => {
            hideSmartDropSheet();
            await api?.openImageCompressorWithFile(first);
          },
        });
      }
    } else if (isWord) {
      addDocForgeRun("Word → PDF", "PDF", "blue", "word_to_pdf");
    } else if (isPpt) {
      addDocForgeRun("PPT → PDF", "PDF", "coral", "ppt_to_pdf");
    } else if (isExcel) {
      addDocForgeRun("Excel → PDF", "PDF", "green", "excel_to_pdf");
    } else if (isHtml) {
      addDocForgeRun("HTML → PDF", "PDF", "amber", "html_to_pdf");
    }

    if (allText) {
      actions.push({
        label: "Ringkas (AI TL;DR)",
        badge: "AI",
        tone: "blue",
        run: async () => {
          hideSmartDropSheet();
          const content = (await first.text()).slice(0, 6000);
          ledgeHub?.switchTab("ai");
          showActiveCapsule(`Meringkas ${first.name}...`, "Smart Drop TL;DR");
          try {
            const res = await rpc("quickTldr", { text: content });
            appendPaletteMessage("assistant", `**Ringkasan ${first.name}:**\n${res.summary}`, null, true);
            setIslandState("palette");
          } catch (err) {
            showToast(`Gagal meringkas file: ${err}`, "err");
            setIslandState("palette");
          }
        },
      });
      actions.push({
        label: "Terjemahkan",
        badge: "ID/EN",
        tone: "slate",
        run: async () => {
          hideSmartDropSheet();
          const text = await first.text();
          api?.openTranslateWithText(text);
        },
      });
      actions.push({
        label: count >= 2 ? "Bandingkan 2 File (Diff)" : "Buka di Diff Checker",
        badge: "±",
        tone: "amber",
        run: async () => {
          hideSmartDropSheet();
          const t1 = await files[0].text();
          const t2 = files[1] ? await files[1].text() : "";
          api?.openDiffWithTexts(t1, t2);
        },
      });
    }

    // Aksi universal untuk semua jenis file
    actions.push({
      label: "Simpan ke File Tray",
      badge: "TRAY",
      tone: "slate",
      run: async () => {
        hideSmartDropSheet();
        ledgeHub?.addFilesToTray?.(files);
        ledgeHub?.switchTab("tray");
        showToast(`${count} file disimpan ke File Tray!`, "ok");
      },
    });

    if (actions.length === 1) {
      actions.unshift({
        label: "Tanya AI tentang file ini",
        badge: "AI",
        tone: "blue",
        run: async () => {
          hideSmartDropSheet();
          ledgeHub?.switchTab("ai");
          const inp = document.getElementById("palette-input");
          if (inp) {
            inp.value = `Bantu saya mengolah atau menganalisis file ${first.name}`;
            inp.focus();
          }
        },
      });
    }

    return {
      extLabel: allPdf ? "PDF" : allImg ? "IMG" : (exts[0] || "FILE").toUpperCase().slice(0, 5),
      actions,
    };
  }

  function showSmartDropHub(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0 || !smartDropSheet || !sdActionsGrid) return;

    const totalSize = files.reduce((sum, f) => sum + (f.size || 0), 0);
    const { extLabel, actions } = buildSmartDropActions(files);

    const sdFileCount = document.getElementById("sd-file-count");
    if (sdFileCount) sdFileCount.textContent = `${files.length} file`;
    if (sdExtBadge) sdExtBadge.textContent = extLabel;
    if (sdFileTitle) {
      sdFileTitle.textContent =
        files.length === 1 ? files[0].name : `${files.length} file (${files[0].name}, …)`;
    }
    if (sdFileSize) sdFileSize.textContent = `${extLabel} · ${formatDropBytes(totalSize)}`;

    sdActionsGrid.innerHTML = "";
    actions.slice(0, 5).forEach((act, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sd-act-btn${idx === 0 ? " primary-drop-act" : ""}`;
      btn.innerHTML = `<span>${escapeHtml(act.label)}</span>`;
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        btn.disabled = true;
        const origHtml = btn.innerHTML;
        btn.innerHTML = `<span>Memproses...</span>`;
        try {
          await act.run();
        } catch (err) {
          showToast(`Gagal memproses: ${err}`, "err");
        } finally {
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      });
      sdActionsGrid.appendChild(btn);
    });

    smartDropSheet.classList.remove("hidden");
    setIslandState("palette");
    trackHitBoxForMs(360);
  }

  // 1. HTML5 Drag & Drop (Browser / Web Preview / Internal Drop)
  islandEl?.addEventListener("dragover", (e) => {
    e.preventDefault();
    islandEl.classList.add("drag-over");
  });
  islandEl?.addEventListener("dragleave", () => islandEl.classList.remove("drag-over"));
  islandEl?.addEventListener("drop", (e) => {
    e.preventDefault();
    islandEl.classList.remove("drag-over");
    if (e.dataTransfer?.files?.length) {
      showSmartDropHub(e.dataTransfer.files);
    }
  });

  // 2. Native OS Drag & Drop Tauri v2 (dari Windows Explorer / Desktop langsung ke Dynamic Island!)
  if (typeof listen === "function" && typeof invoke === "function") {
    void listen("tauri://drag-enter", () => {
      revealFromAutoHide();
      islandEl?.classList.add("drag-over");
      if (islandEl?.dataset.state === "idle") setIdleHovered(true);
    });
    void listen("tauri://drag-leave", () => {
      islandEl?.classList.remove("drag-over");
    });
    void listen("tauri://drag-drop", async (ev) => {
      islandEl?.classList.remove("drag-over");
      const rawPaths = Array.isArray(ev.payload?.paths)
        ? ev.payload.paths
        : Array.isArray(ev.payload)
          ? ev.payload
          : [];
      if (rawPaths.length === 0) return;
      try {
        const loaded = await invoke("read_dropped_files", { paths: rawPaths });
        if (!Array.isArray(loaded) || loaded.length === 0) {
          showToast("Hanya file (bukan folder) yang dapat diproses di Smart Drop.", "warn");
          return;
        }
        const jsFiles = loaded.map((item) => {
          const bin = atob(item.base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return new File([bytes], item.name, { type: item.mime_hint || "application/octet-stream" });
        });
        showSmartDropHub(jsFiles);
      } catch (err) {
        showToast(`Gagal membaca file yang diseret: ${err}`, "err");
      }
    });
  }

  // Poll responsif status Music Player & Notifikasi Windows/WhatsApp (1.8 dtk agar toast singkat WA tidak pernah terlewat!)
  void pollMediaPlayer("get");
  setInterval(() => {
    if (!document.hidden) {
      void pollMediaPlayer("get");
    }
  }, 6500);
  void pollIncomingWindowsNotifications();
  setInterval(() => {
    if (!document.hidden) {
      void pollIncomingWindowsNotifications();
    }
  }, 1800);

  document.getElementById("btn-inspector-gear").addEventListener("click", () => void openSecurityDrawer("sandbox"));
  document.getElementById("btn-inspector-undo").addEventListener("click", () => void openSecurityDrawer("history"));
  document.getElementById("btn-inspector-cancel").addEventListener("click", () => {
    closeInlineFileCompare();
    setIslandState("palette");
  });
  document.getElementById("btn-cmp-back")?.addEventListener("click", () => closeInlineFileCompare());
  document.getElementById("btn-inspector-search")?.addEventListener("click", () => {});
  document.getElementById("inspector-search")?.addEventListener("input", (e) => {
    inspectorSearchQuery = String(e.target.value || "").trim();
    inspectorRenderLimit = 60;
    renderInspectorOperationsList();
  });
  document.getElementById("btn-inspector-toggle-all")?.addEventListener("click", () => {
    const ops = (activePlan?.operations || []).filter(matchesInspectorFilter);
    if (ops.length === 0) return;
    const allSelected = ops.every((op) => inspectorSelectedIds.has(op.id));
    for (const op of ops) {
      if (allSelected) inspectorSelectedIds.delete(op.id);
      else inspectorSelectedIds.add(op.id);
    }
    renderInspectorOperationsList();
  });
  document.getElementById("btn-inspector-apply").addEventListener("click", () => void applyActivePlan());

  document.getElementById("btn-security-back").addEventListener("click", closeSettingsWindow);
  document.getElementById("seg-ai-hub")?.addEventListener("click", () => switchSecurityTab("ai-hub"));
  document.getElementById("seg-sandbox")?.addEventListener("click", () => switchSecurityTab("sandbox"));
  document.getElementById("seg-voice")?.addEventListener("click", () => switchSecurityTab("voice"));
  document.getElementById("seg-shortcuts")?.addEventListener("click", () => switchSecurityTab("shortcuts"));
  document.getElementById("seg-history")?.addEventListener("click", () => switchSecurityTab("history"));
  initStandaloneSettingsWindow();
  initMultiAiHubStudio();

  // Voice Clone Studio Event Handlers (100% Offline)
  document.getElementById("btn-voice-setup")?.addEventListener("click", async () => {
    const btn = document.getElementById("btn-voice-setup");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Memulai...";
    try {
      await rpc("setupVoiceEngine");
      startVoiceSetupPolling();
      showToast("Mengunduh Piper ID + OpenVoice ONNX di latar belakang...", "ok");
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Unduh Mesin Suara";
      showToast(`Gagal memulai instalasi suara: ${err}`, "err");
    }
  });

  document.getElementById("btn-voice-record")?.addEventListener("click", () => {
    void toggleVoiceSampleRecording();
  });

  document.getElementById("btn-skill-upload")?.addEventListener("click", () => {
    document.getElementById("skill-file-input")?.click();
  });

  document.getElementById("skill-file-input")?.addEventListener("change", async (ev) => {
    const input = ev.target;
    const files = Array.from(input?.files ?? []);
    if (files.length === 0) return;
    try {
      let latestSkills = null;
      for (const file of files) {
        const content = await file.text();
        const res = await rpc("uploadSkill", { filename: file.name, content });
        latestSkills = res.skills;
      }
      if (latestSkills) {
        renderSkillsList(latestSkills);
      }
      showToast(
        files.length === 1
          ? `Skill "${files[0].name}" berhasil dipasang!`
          : `${files.length} file SKILL.md berhasil dipasang!`,
        "ok"
      );
    } catch (err) {
      showToast(`Gagal upload SKILL.md: ${err}`, "err");
    } finally {
      input.value = "";
    }
  });

  document.getElementById("btn-voice-upload")?.addEventListener("click", () => {
    const vStatus = latestStatusCache?.voiceStatus;
    if (!vStatus?.openVoiceReady) {
      showToast("Klik 'Unduh Mesin Suara' terlebih dahulu sebelum upload sampel clone.", "err");
      return;
    }
    document.getElementById("voice-file-input")?.click();
  });

  document.getElementById("voice-file-input")?.addEventListener("change", async (ev) => {
    const input = ev.target;
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await submitVoiceSampleArrayBuffer(buf);
    } finally {
      input.value = "";
    }
  });

  document.getElementById("btn-voice-del-profile")?.addEventListener("click", async () => {
    const profSel = document.getElementById("voice-profile-select");
    const profileId = profSel?.value;
    if (!profileId) return;
    try {
      const res = await rpc("deleteVoiceProfile", { profileId });
      if (latestStatusCache && res.voiceStatus) {
        latestStatusCache.voiceStatus = res.voiceStatus;
      }
      populateVoiceStudio(res.voiceStatus);
      showToast("Profil suara dihapus.", "ok");
    } catch (err) {
      showToast(`Gagal menghapus profil: ${err}`, "err");
    }
  });

  document.getElementById("btn-voice-test")?.addEventListener("click", () => {
    const mode = document.getElementById("voice-tts-mode")?.value || "ava_hd";
    const profileId = document.getElementById("voice-profile-select")?.value || undefined;
    const speed = Number.parseFloat(document.getElementById("voice-speed")?.value || "1.03") || 1.03;
    const testBtn = document.getElementById("btn-voice-test");
    const testLabel = document.getElementById("btn-voice-test-label");

    if (mode === "piper" && !latestStatusCache?.voiceStatus?.piperReady) {
      showToast("Mesin Piper offline belum terpasang. Klik 'Unduh Mesin Suara' atau gunakan mode Manusia HD.", "err");
      return;
    }
    if (mode === "clone") {
      if (!latestStatusCache?.voiceStatus?.openVoiceReady) {
        showToast("Mesin OpenVoice ONNX belum terpasang. Klik 'Unduh Mesin Suara' untuk memakai Voice Clone.", "err");
        return;
      }
      if (!profileId) {
        showToast("Rekam 10 detik atau upload sampel suara dulu untuk memakai Custom Voice Clone.", "err");
        return;
      }
    }

    if (testBtn) testBtn.disabled = true;
    if (testLabel) testLabel.textContent = "Mensintesis...";
    speakText(
      "Halo Iqbal, sekarang aku berbicara dengan alunan napas dan intonasi yang jauh lebih hangat seperti manusia sehari-hari. Ada yang ingin kamu kerjakan hari ini?",
      () => {
        if (testBtn) testBtn.disabled = false;
        if (testLabel) testLabel.textContent = "Tes Suara";
      },
      { mode, profileId, speed }
    );
    // Kembalikan tombol jika pemutaran berlangsung > 11 detik
    setTimeout(() => {
      if (testBtn) testBtn.disabled = false;
      if (testLabel) testLabel.textContent = "Tes Suara";
    }, 11500);
  });

  document.getElementById("btn-voice-save-cfg")?.addEventListener("click", async () => {
    const ttsMode = document.getElementById("voice-tts-mode")?.value || "ava_hd";
    const activeProfileId = document.getElementById("voice-profile-select")?.value || null;
    const voiceSpeed = Number.parseFloat(document.getElementById("voice-speed")?.value || "1.03") || 1.03;
    const saveBtn = document.getElementById("btn-voice-save-cfg");

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Menyimpan...";
    }
    try {
      await rpc("updateConfig", {
        ttsMode,
        activeProfileId,
        voiceSpeed,
      });
      if (latestStatusCache?.voiceStatus) {
        latestStatusCache.voiceStatus = {
          ...latestStatusCache.voiceStatus,
          ttsMode,
          activeProfileId,
          speed: voiceSpeed,
        };
        populateVoiceStudio(latestStatusCache.voiceStatus);
      }
      const modeLabel = describeVoiceModeLabel(ttsMode);
      showIslandNotification("Mode Suara Tersimpan", `Aktif: ${modeLabel}`, "ok", true);
      void refreshStatus();
    } catch (err) {
      showToast(`Gagal menyimpan mode suara: ${err}`, "err");
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Simpan Mode Suara";
      }
    }
  });
  document.getElementById("sc-type")?.addEventListener("change", syncShortcutBuilderFields);
  document.getElementById("sc-target-app")?.addEventListener("change", syncShortcutBuilderFields);
  document.getElementById("sc-target-sys")?.addEventListener("change", syncShortcutBuilderFields);
  document.getElementById("btn-sc-reset")?.addEventListener("click", () => {
    hoverShortcuts = [...DEFAULT_HOVER_SHORTCUTS];
    saveHoverShortcuts();
    showToast("Shortcut hover dikembalikan ke default.", "ok");
  });
  document.getElementById("btn-sc-add")?.addEventListener("click", () => {
    if (hoverShortcuts.length >= 5) {
      showToast("Maksimal 5 shortcut di bar hover. Hapus salah satu dulu.", "err");
      return;
    }
    const type = document.getElementById("sc-type")?.value || "app";
    const icon = document.getElementById("sc-icon")?.value || "app";
    let target = "";
    let defaultLabel = "Shortcut";

    if (type === "app") {
      target = document.getElementById("sc-target-app")?.value || "OPEN_CHROME";
      defaultLabel = APP_PRESET_META[target]?.label || "App";
    } else if (type === "web") {
      const rawWeb = document.getElementById("sc-target-web")?.value.trim() || "";
      target = rawWeb || "PROMPT_SEARCH";
      defaultLabel = rawWeb ? rawWeb.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 12) : "Search";
    } else if (type === "system") {
      target = document.getElementById("sc-target-sys")?.value || "OPEN_SANDBOX";
      defaultLabel = SYSTEM_PRESET_META[target]?.label || "Sistem";
    }

    const customLabel = document.getElementById("sc-label")?.value.trim();
    const label = (customLabel || defaultLabel).slice(0, 14);

    hoverShortcuts.push({
      id: `sc-${Date.now()}`,
      type,
      target,
      label,
      icon,
    });
    saveHoverShortcuts();
    const webInput = document.getElementById("sc-target-web");
    if (webInput) webInput.value = "";
    showToast(`Shortcut "${label}" ditambahkan ke menu Hover!`, "ok");
  });
  document.getElementById("settings-form").addEventListener("submit", (e) => void saveSettings(e));

  // Interactive 1-3 Key Hotkey Recorder
  const hotkeyInput = document.getElementById("settings-hotkey");
  if (hotkeyInput) {
    let recordingHotkey = false;
    hotkeyInput.addEventListener("focus", () => {
      recordingHotkey = true;
      hotkeyInput.classList.add("recording");
      hotkeyInput.dataset.prevVal = hotkeyInput.value;
      hotkeyInput.value = "Tekan 1–3 tombol...";
    });
    hotkeyInput.addEventListener("blur", () => {
      recordingHotkey = false;
      hotkeyInput.classList.remove("recording");
      if (hotkeyInput.value === "Tekan 1–3 tombol...") {
        hotkeyInput.value = hotkeyInput.dataset.prevVal || "Alt+Space";
      }
    });
    hotkeyInput.addEventListener("keydown", (e) => {
      if (!recordingHotkey) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        hotkeyInput.value = hotkeyInput.dataset.prevVal || "Alt+Space";
        hotkeyInput.blur();
        return;
      }

      const keys = [];
      if (e.ctrlKey) keys.push("Ctrl");
      if (e.altKey) keys.push("Alt");
      if (e.shiftKey) keys.push("Shift");

      const rawKey = e.key;
      const isModifierOnly = ["Control", "Alt", "Shift", "Meta"].includes(rawKey);
      if (!isModifierOnly) {
        let normalized = "";
        if (rawKey === " ") normalized = "Space";
        else if (rawKey === "`") normalized = "Backquote";
        else if (/^F([1-9]|1[0-2])$/i.test(rawKey)) normalized = rawKey.toUpperCase();
        else if (/^[a-zA-Z0-9]$/.test(rawKey)) normalized = rawKey.toUpperCase();
        else if (["Tab", "Enter", "Insert", "Delete", "Home", "End", "PageUp", "PageDown"].includes(rawKey)) {
          normalized = rawKey;
        }
        if (normalized && !keys.includes(normalized)) {
          keys.push(normalized);
        }
      }

      if (keys.length >= 1 && keys.length <= 3) {
        const combo = keys.slice(0, 3).join("+");
        hotkeyInput.value = combo;
        if (!isModifierOnly) {
          hotkeyInput.dataset.prevVal = combo;
          hotkeyInput.blur();
          showIslandNotification("Hotkey Direkam", `${combo} — klik Simpan untuk menerapkan`, "info");
        }
      }
    });
  }
  document.getElementById("btn-test-notif")?.addEventListener("click", () => {
    const durInput = document.getElementById("settings-notif-duration");
    if (durInput) {
      const val = Number.parseInt(durInput.value, 10);
      if (!Number.isNaN(val)) notifDurationSec = Math.min(30, Math.max(1, val));
    }
    showIslandNotification(
      "Notifikasi Dynamic Island Aktif",
      `Mengecil otomatis ke Fase 1 dalam ${notifDurationSec} detik`,
      "ok",
      true
    );
  });
  document.getElementById("settings-model")?.addEventListener("change", updateDownloadModelButton);
  document.getElementById("btn-download-model")?.addEventListener("click", async () => {
    const select = document.getElementById("settings-model");
    const btn = document.getElementById("btn-download-model");
    if (!select || !btn) return;
    const chosenFile = select.value;
    btn.disabled = true;
    btn.textContent = "Memulai...";
    showToast(`Mulai mengunduh ${chosenFile} di latar belakang...`, "ok");
    try {
      await rpc("setupModel", { modelFileName: chosenFile });
      startDownloadProgressPolling();
    } catch (err) {
      showToast(`Gagal memulai download: ${err}`, "err");
      updateDownloadModelButton();
    }
  });
  document.getElementById("btn-add-dir").addEventListener("click", () => {
    const input = document.getElementById("settings-new-dir");
    const val = input.value.trim();
    if (val && !draftAllowedDirs.includes(val)) {
      draftAllowedDirs.push(val);
      input.value = "";
      renderSettingsDirs();
    }
  });
  document.getElementById("btn-open-sandbox").addEventListener("click", async () => {
    try {
      const res = await rpc("safeCommand", { command: "OPEN_SANDBOX" });
      showToast(res.message.replace(/`/g, ""), "ok");
    } catch (err) {
      showToast(`${err}`, "err");
    }
  });

  ["handle-palette", "handle-inspector", "handle-security"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => setIslandState("idle"));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const sw = document.getElementById("aiku-settings-window");
      if (sw && !sw.classList.contains("hidden")) {
        closeSettingsWindow();
        return;
      }
      setIslandState("idle");
    }
  });

  const wakeChk = document.getElementById("chk-wake-word");
  if (wakeChk) {
    wakeChk.checked = wakeWordEnabled;
    wakeChk.addEventListener("change", () => {
      wakeWordEnabled = Boolean(wakeChk.checked);
      localStorage.setItem("aiku_wake_word", wakeWordEnabled ? "1" : "0");
      if (wakeWordEnabled) {
        wakeWordBlockedByPermission = false;
        startWakeWordListener();
        showToast('Siaga suara "Halo aiKu" diaktifkan!', "ok");
      } else {
        stopWakeWordListener();
        showToast('Siaga suara "Halo aiKu" dimatikan.', "info");
      }
    });
  }

function initModernHoverTooltips() {
  const tipEl = document.createElement("div");
  tipEl.id = "aiku-tooltip";
  tipEl.className = "aiku-tooltip";
  tipEl.setAttribute("role", "tooltip");
  document.body.appendChild(tipEl);

  let activeTarget = null;
  let showTimer = null;

  const hideTip = () => {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    activeTarget = null;
    tipEl.classList.remove("visible");
  };

  const positionAndShow = (target, text) => {
    tipEl.textContent = text;
    tipEl.style.left = "0px";
    tipEl.style.top = "0px";
    const rect = target.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const pad = 8;

    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - tipRect.width - pad, left));

    let top = rect.bottom + 7;
    if (top + tipRect.height + pad > window.innerHeight) {
      top = Math.max(pad, rect.top - tipRect.height - 7);
    }

    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
    tipEl.classList.add("visible");
  };

  document.addEventListener(
    "pointerover",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest("[data-tip], [title]") : null;
      if (!el || el === activeTarget) return;

      // Ubah title bawaan browser menjadi data-tip agar tooltip kuning standar tidak bertumpuk
      if (!el.hasAttribute("data-tip") && el.hasAttribute("title")) {
        const t = el.getAttribute("title") || "";
        if (t.trim()) {
          el.setAttribute("data-tip", t.trim());
          el.removeAttribute("title");
        }
      }

      const text = el.getAttribute("data-tip");
      if (!text) return;

      hideTip();
      activeTarget = el;
      showTimer = setTimeout(() => {
        if (activeTarget === el && document.contains(el)) {
          positionAndShow(el, text);
        }
      }, 140);
    },
    true
  );

  document.addEventListener(
    "pointerout",
    (e) => {
      if (!activeTarget) return;
      const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
      if (!related || !activeTarget.contains(related)) {
        hideTip();
      }
    },
    true
  );

  document.addEventListener("pointerdown", hideTip, true);
  window.addEventListener("blur", hideTip);
}

function initObsidianDropdowns() {
  const portal = document.getElementById("aiku-dropdown-portal");
  if (!portal) return;

  let activeSelect = null;
  let focusedIdx = -1;
  let visibleOptionBtns = [];

  const CHECK_SVG =
    '<svg class="aiku-dd-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-6.5"/></svg>';
  const SEARCH_SVG =
    '<svg class="aiku-dd-search-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>';

  const closePortal = ({ restoreFocus = false } = {}) => {
    const prev = activeSelect;
    if (prev) {
      delete prev.dataset.aikuDdOpen;
    }
    activeSelect = null;
    focusedIdx = -1;
    visibleOptionBtns = [];
    portal.classList.add("hidden");
    portal.innerHTML = "";
    pushHitBox();
    if (restoreFocus && prev && document.contains(prev)) {
      try {
        prev.focus({ preventScroll: true });
      } catch {}
    }
  };

  const setFocusedIndex = (idx) => {
    visibleOptionBtns.forEach((b) => b.classList.remove("is-focused"));
    if (idx < 0 || idx >= visibleOptionBtns.length) {
      focusedIdx = -1;
      return;
    }
    focusedIdx = idx;
    const btn = visibleOptionBtns[idx];
    btn.classList.add("is-focused");
    btn.scrollIntoView({ block: "nearest" });
  };

  const formatOptionContent = (rawLabel) => {
    const label = String(rawLabel || "").trim();
    const frag = document.createDocumentFragment();
    const left = document.createElement("span");
    left.className = "aiku-dd-item-left";

    if (/^Mic:\s*/i.test(label)) {
      const tag = document.createElement("span");
      tag.className = "aiku-dd-tag";
      tag.textContent = "MIC";
      const main = document.createElement("span");
      main.className = "aiku-dd-main";
      main.textContent = label.replace(/^Mic:\s*/i, "");
      left.append(tag, main);
    } else if (label.includes(" — ")) {
      const sep = label.indexOf(" — ");
      const proc = label.slice(0, sep).trim();
      const title = label.slice(sep + 3).trim();
      const tag = document.createElement("span");
      tag.className = "aiku-dd-tag tag-app";
      tag.textContent = proc.length > 10 ? proc.slice(0, 10) : proc;
      const main = document.createElement("span");
      main.className = "aiku-dd-main";
      main.textContent = title;
      left.append(tag, main);
    } else {
      const main = document.createElement("span");
      main.className = "aiku-dd-main";
      main.textContent = label;
      left.append(main);
    }
    frag.append(left);
    return frag;
  };

  const openPortal = (selectEl) => {
    if (!selectEl || selectEl.disabled) return;
    if (activeSelect === selectEl && !portal.classList.contains("hidden")) {
      closePortal({ restoreFocus: true });
      return;
    }
    closePortal();

    activeSelect = selectEl;
    selectEl.dataset.aikuDdOpen = "1";
    try {
      selectEl.focus({ preventScroll: true });
    } catch {}

    const allOptions = Array.from(selectEl.options || []);
    portal.innerHTML = "";

    let searchInput = null;
    if (allOptions.length >= 8) {
      const searchWrap = document.createElement("div");
      searchWrap.className = "aiku-dd-search-wrap";
      searchWrap.innerHTML = SEARCH_SVG;
      searchInput = document.createElement("input");
      searchInput.type = "text";
      searchInput.className = "aiku-dd-search-input";
      searchInput.placeholder = "Cari pilihan...";
      searchInput.autocomplete = "off";
      searchWrap.appendChild(searchInput);
      portal.appendChild(searchWrap);
    }

    const listEl = document.createElement("div");
    listEl.className = "aiku-dd-list";
    portal.appendChild(listEl);

    const renderList = (query = "") => {
      listEl.innerHTML = "";
      visibleOptionBtns = [];
      focusedIdx = -1;
      const q = query.trim().toLowerCase();

      const appendOption = (opt) => {
        const text = opt.textContent || opt.label || opt.value || "";
        if (q && !text.toLowerCase().includes(q)) return;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `aiku-dd-item${opt.value === selectEl.value ? " is-selected" : ""}`;
        btn.disabled = Boolean(opt.disabled);
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", opt.value === selectEl.value ? "true" : "false");
        btn.appendChild(formatOptionContent(text));

        if (opt.value === selectEl.value) {
          const chk = document.createElement("span");
          chk.innerHTML = CHECK_SVG;
          btn.appendChild(chk.firstChild);
        }

        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (btn.disabled) return;
          const prevVal = selectEl.value;
          selectEl.value = opt.value;
          closePortal({ restoreFocus: true });
          if (prevVal !== opt.value) {
            selectEl.dispatchEvent(new Event("input", { bubbles: true }));
            selectEl.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });

        listEl.appendChild(btn);
        if (!btn.disabled) visibleOptionBtns.push(btn);
      };

      Array.from(selectEl.children).forEach((child) => {
        if (child.tagName === "OPTGROUP") {
          const groupOpts = Array.from(child.children).filter((c) => c.tagName === "OPTION");
          const matching = q
            ? groupOpts.filter((o) => (o.textContent || "").toLowerCase().includes(q))
            : groupOpts;
          if (matching.length > 0 && child.label) {
            const gl = document.createElement("div");
            gl.className = "aiku-dd-group-label mono";
            gl.textContent = child.label;
            listEl.appendChild(gl);
          }
          matching.forEach(appendOption);
        } else if (child.tagName === "OPTION") {
          appendOption(child);
        }
      });

      if (visibleOptionBtns.length === 0) {
        const empty = document.createElement("div");
        empty.className = "aiku-dd-empty";
        empty.textContent = "Tidak ada pilihan cocok.";
        listEl.appendChild(empty);
      } else {
        const selIdx = visibleOptionBtns.findIndex((b) => b.classList.contains("is-selected"));
        setFocusedIndex(selIdx >= 0 ? selIdx : 0);
      }
    };

    renderList("");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        renderList(searchInput.value);
        pushHitBox();
      });
      searchInput.addEventListener("keydown", (ke) => {
        if (ke.key === "ArrowDown") {
          ke.preventDefault();
          setFocusedIndex(Math.min(visibleOptionBtns.length - 1, focusedIdx + 1));
        } else if (ke.key === "ArrowUp") {
          ke.preventDefault();
          setFocusedIndex(Math.max(0, focusedIdx - 1));
        } else if (ke.key === "Enter" && focusedIdx >= 0 && visibleOptionBtns[focusedIdx]) {
          ke.preventDefault();
          visibleOptionBtns[focusedIdx].click();
        } else if (ke.key === "Escape") {
          ke.preventDefault();
          closePortal({ restoreFocus: true });
        }
      });
    }

    // Measure & position floating menu cleanly inside viewport
    portal.style.left = "0px";
    portal.style.top = "0px";
    portal.classList.remove("hidden");

    const rect = selectEl.getBoundingClientRect();
    const minW = allOptions.length >= 6 ? 210 : 150;
    const targetW = Math.min(360, Math.max(rect.width + 24, minW));
    portal.style.width = `${Math.round(targetW)}px`;

    const menuRect = portal.getBoundingClientRect();
    const pad = 8;
    const spaceBelow = window.innerHeight - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const openUp = spaceBelow < Math.min(menuRect.height, 190) && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + targetW > window.innerWidth - pad) {
      left = Math.max(pad, rect.right - targetW);
    }
    left = Math.max(pad, Math.min(window.innerWidth - targetW - pad, left));

    let top = openUp ? rect.top - menuRect.height - 5 : rect.bottom + 5;
    top = Math.max(pad, Math.min(window.innerHeight - menuRect.height - pad, top));

    portal.style.setProperty("--dd-slide-y", openUp ? "5px" : "-5px");
    portal.style.left = `${Math.round(left)}px`;
    portal.style.top = `${Math.round(top)}px`;

    pushHitBox();
    trackHitBoxForMs(240);

    if (searchInput) {
      setTimeout(() => searchInput.focus({ preventScroll: true }), 10);
    }
  };

  document.addEventListener(
    "mousedown",
    (e) => {
      const sel = e.target instanceof Element ? e.target.closest("select") : null;
      if (!sel || sel.multiple || sel.size > 1) return;
      if (e.button !== 0 || sel.disabled) return;
      e.preventDefault();
      openPortal(sel);
    },
    true
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (activeSelect && !portal.classList.contains("hidden")) {
        if (document.activeElement?.classList?.contains("aiku-dd-search-input")) return;
        if (e.key === "Escape") {
          e.preventDefault();
          closePortal({ restoreFocus: true });
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          setFocusedIndex(Math.min(visibleOptionBtns.length - 1, focusedIdx + 1));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setFocusedIndex(Math.max(0, focusedIdx - 1));
        } else if (e.key === "Enter" && focusedIdx >= 0 && visibleOptionBtns[focusedIdx]) {
          e.preventDefault();
          visibleOptionBtns[focusedIdx].click();
        }
        return;
      }

      const focusedSel = document.activeElement?.tagName === "SELECT" ? document.activeElement : null;
      if (focusedSel && !focusedSel.multiple && (e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        openPortal(focusedSel);
      }
    },
    true
  );

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!activeSelect || portal.classList.contains("hidden")) return;
      if (e.target instanceof Element && (e.target.closest("#aiku-dropdown-portal") || e.target.closest("select") === activeSelect)) {
        return;
      }
      closePortal();
    },
    true
  );

  window.addEventListener("blur", () => closePortal());
  document.addEventListener("scroll", (ev) => {
    if (!activeSelect || portal.classList.contains("hidden")) return;
    if (ev.target instanceof Element && ev.target.closest("#aiku-dropdown-portal")) return;
    closePortal();
  }, true);
}

  // Inisialisasi 5-Core-Nav + Semua Fitur App Drawer & Power Tools
  if (typeof window.initAikuLedgeHub === "function") {
    ledgeHub = window.initAikuLedgeHub({
      rpc,
      showToast,
      setIslandState,
      trackHitBox: trackHitBoxForMs,
    });
    if (typeof window.initAikuPowerTools === "function" && ledgeHub) {
      window.initAikuPowerTools({
        rpc,
        rpcStream,
        recordClip: recordClipboardEntry,
        showToast,
        switchTab: ledgeHub.switchTab,
        setIslandState,
        trackHitBox: trackHitBoxForMs,
      });
    }
  }

  // Graph View (Live AI Reasoning + Workspace File Graph — InfraNodus Style)
  initGraphViewPanel();

  // Delegated Copy button handler untuk seluruh Code Output block di chat
  document.getElementById("palette-chat-stream")?.addEventListener("click", async (e) => {
    const copyBtn = e.target?.closest?.(".ai-code-copy-btn");
    if (!copyBtn) return;
    e.stopPropagation();
    const wrap = copyBtn.closest(".ai-code-wrap");
    const codeText = wrap?.querySelector("pre code")?.textContent ?? "";
    if (!codeText) return;
    try {
      await navigator.clipboard.writeText(codeText);
      const label = copyBtn.querySelector("span");
      copyBtn.classList.add("copied");
      if (label) label.textContent = "Tersalin";
      setTimeout(() => {
        copyBtn.classList.remove("copied");
        if (label) label.textContent = "Salin";
      }, 1600);
    } catch {
      showToast("Gagal menyalin kode ke clipboard.", "err");
    }
  });

  // Aktifkan fisika karet elastis (tarik tepian Dynamic Island!), Dropdown Obsidian, Tooltip Hover & Mini Companion
  initObsidianDropdowns();
  initModernHoverTooltips();
  initElasticJellyPhysics();
  if (typeof window.initAikuMiniCompanion === "function") {
    window.aikuCompanion = window.initAikuMiniCompanion({
      rpc,
      trackHitBox: trackHitBoxForMs,
    });
  }

  // Terapkan gaya chat tersimpan (default / gemini), render shortcut hover & mulai di State 1 (Idle Pill)
  localStorage.removeItem("aiku_ui_theme");
  applyChatStyle(chatStyle);
  renderHoverShortcuts();
  setIslandState("idle");
  runBootWelcomeAnimation();
  trackHitBoxForMs(900);
  void refreshStatus();
  // Mode Hemat RAM: JANGAN pre-warm model LLM 2.6 GB saat startup — hanya muat on-demand saat benar-benar chat AI lokal!
  if (typeof invoke === "function") {
    setTimeout(() => void invoke("trim_working_set").catch(() => {}), 2500);
  }

  // Mulai siaga Wake Word "Halo aiKu" otomatis (tanpa klik tombol mic!)
  if (wakeWordEnabled) {
    setTimeout(() => startWakeWordListener(), 1200);
    // Fallback jika browser menahan mikrofon sebelum ada 1 interaksi awal di tab
    const armWakeOnGesture = () => {
      if (wakeWordEnabled && !wakeWordRecognition && !liveVoiceActive) {
        startWakeWordListener();
      }
    };
    window.addEventListener("pointerdown", armWakeOnGesture, { once: true });
    window.addEventListener("keydown", armWakeOnGesture, { once: true });
  }
});
