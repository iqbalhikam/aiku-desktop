/* aiku Ledge — Clipboard Manager & 4-Slot File Drop Tray (ES Module) */
import { STORAGE_KEYS, escapeHtml } from "./constants.js";

export function initClipboardAndTray({ bridge, switchTab, getActiveTab }) {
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
    if (getActiveTab() === "clipboard") renderClipboardList();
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
          <span class="lc-item-text">${escapeHtml(item.text.replace(/\s+/g, " "))}</span>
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
          <span class="lf-ext-badge mono">${escapeHtml(ext)}</span>
          <span class="lf-name">${escapeHtml(item.name)}</span>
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
  
  return { recordClip, addFilesToTray };
}
