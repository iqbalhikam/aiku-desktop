/* ============================================================================
   aiku — Indexed Folder Semantic Search UI (ES Module)
   Searches PDF, DOCX, TXT, MD, CSV, JSON contents by meaning inside the
   Dynamic Island without leaving the current workflow.
   ============================================================================ */

import { escapeHtml } from "../ledge/constants.js";

export function initIndexedSearchUi({ bridge }) {
  const toggleBtn = document.getElementById("btn-palette-docsearch");
  const panel = document.getElementById("docsearch-panel");
  const closeBtn = document.getElementById("docsearch-btn-close");
  const input = document.getElementById("docsearch-input");
  const extSelect = document.getElementById("docsearch-ext");
  const reindexBtn = document.getElementById("docsearch-btn-reindex");
  const foldersBtn = document.getElementById("docsearch-btn-folders");
  const foldersBar = document.getElementById("docsearch-folders-bar");
  const folderInput = document.getElementById("docsearch-folder-input");
  const addFolderBtn = document.getElementById("docsearch-btn-add-folder");
  const foldersList = document.getElementById("docsearch-folders-list");
  const statusEl = document.getElementById("docsearch-status");
  const resultsEl = document.getElementById("docsearch-results");

  if (!panel || !toggleBtn) return null;

  let debounceTimer = null;
  let lastStatus = null;

  function renderFolders(folders = []) {
    if (!foldersList) return;
    if (!folders.length) {
      foldersList.innerHTML =
        '<span class="docsearch-empty-note mono">Belum ada folder terindeks. Tambahkan folder Documents atau Skripsi.</span>';
      return;
    }
    foldersList.innerHTML = folders
      .map(
        (folder) => `
      <span class="docsearch-folder-chip mono" title="${escapeHtml(folder)}">
        <span class="truncate">${escapeHtml(folder)}</span>
        <button type="button" class="docsearch-folder-rm" data-remove-folder="${escapeHtml(folder)}" title="Hapus folder dari indeks">×</button>
      </span>`
      )
      .join("");
  }

  async function refreshStatus() {
    try {
      const st = await bridge.rpc("folderIndex.getStatus", {});
      lastStatus = st;
      if (statusEl && st) {
        const stateText = st.indexing ? "Mengindeks di latar…" : "Siap";
        statusEl.textContent = `${stateText} · ${st.totalFiles} dokumen · ${st.totalChunks} fragmen · ${st.folders.length} folder`;
      }
      renderFolders(st?.folders || []);
    } catch (err) {
      if (statusEl) statusEl.textContent = `Gagal memuat indeks: ${err?.message || err}`;
    }
  }

  function renderResults(resp) {
    if (!resultsEl) return;
    const matches = resp?.results || [];
    if (!resp?.query) {
      resultsEl.innerHTML =
        '<div class="docsearch-hint">Ketik topik, konsep, atau potongan kalimat — aiku akan mencari ke dalam isi PDF, DOCX, TXT &amp; MD.</div>';
      return;
    }
    if (!matches.length) {
      const tip =
        (resp.totalIndexedFiles || 0) === 0
          ? "Belum ada dokumen terindeks. Klik '+ Folder' atau 'Indeks' di kanan atas."
          : "Tidak ada kecocokan isi dokumen untuk kueri ini.";
      resultsEl.innerHTML = `<div class="docsearch-hint">${escapeHtml(tip)}</div>`;
      return;
    }

    const conceptsHtml =
      Array.isArray(resp.expandedConcepts) && resp.expandedConcepts.length > 0
        ? `<div class="docsearch-concepts mono">Ekspansi makna: ${escapeHtml(resp.expandedConcepts.slice(0, 5).join(" · "))}</div>`
        : "";

    const itemsHtml = matches
      .map(
        (m) => `
      <div class="docsearch-item" data-file-path="${escapeHtml(m.filePath)}">
        <div class="docsearch-item-head">
          <span class="docsearch-item-name truncate" title="${escapeHtml(m.filePath)}">${escapeHtml(m.fileName)}</span>
          <span class="docsearch-item-meta mono">${escapeHtml(m.ext.replace(".", "").toUpperCase())} · ${m.relevancePercent}%</span>
        </div>
        <div class="docsearch-item-snippet">${escapeHtml(m.snippet)}</div>
        <div class="docsearch-item-actions">
          <button type="button" class="island-chip mono docsearch-act-open" data-path="${escapeHtml(m.filePath)}">Buka File</button>
          <button type="button" class="island-chip mono docsearch-act-ai" data-name="${escapeHtml(m.fileName)}" data-snippet="${escapeHtml(m.snippet)}">Tanya AI</button>
        </div>
      </div>`
      )
      .join("");

    resultsEl.innerHTML = `${conceptsHtml}${itemsHtml}`;
  }

  async function runSearch() {
    const q = input?.value?.trim() || "";
    const ext = extSelect?.value || "";
    if (!q) {
      renderResults({ query: "", results: [], totalIndexedFiles: lastStatus?.totalFiles ?? 0 });
      return;
    }
    try {
      const resp = await bridge.rpc("folderIndex.search", { query: q, ext, limit: 8 });
      if (statusEl && resp) {
        statusEl.textContent = `${resp.results.length} hasil dari ${resp.totalIndexedFiles} dokumen (${resp.durationMs} ms)`;
      }
      renderResults(resp);
    } catch (err) {
      if (resultsEl) {
        resultsEl.innerHTML = `<div class="docsearch-hint">Gagal mencari: ${escapeHtml(err?.message || String(err))}</div>`;
      }
    }
  }

  function setOpen(open) {
    panel.classList.toggle("hidden", !open);
    toggleBtn.classList.toggle("active", open);
    bridge.trackHitBox?.(240);
    if (open) {
      void refreshStatus();
      if (!input?.value?.trim()) {
        renderResults({ query: "", results: [], totalIndexedFiles: lastStatus?.totalFiles ?? 0 });
      }
      setTimeout(() => input?.focus(), 40);
    }
  }

  toggleBtn.addEventListener("click", () => {
    setOpen(panel.classList.contains("hidden"));
  });

  closeBtn?.addEventListener("click", () => setOpen(false));

  input?.addEventListener("input", () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => void runSearch(), 180);
  });

  extSelect?.addEventListener("change", () => {
    void runSearch();
  });

  foldersBtn?.addEventListener("click", () => {
    foldersBar?.classList.toggle("hidden");
    bridge.trackHitBox?.(200);
  });

  addFolderBtn?.addEventListener("click", async () => {
    const rawPath = folderInput?.value?.trim() || "";
    if (!rawPath) return;
    addFolderBtn.disabled = true;
    try {
      const st = await bridge.rpc("folderIndex.addFolder", { folderPath: rawPath });
      folderInput.value = "";
      lastStatus = st;
      renderFolders(st?.folders || []);
      bridge.showToast(`Folder ditambahkan & ${st.totalFiles} dokumen terindeks.`, "ok");
      await refreshStatus();
      if (input?.value?.trim()) await runSearch();
    } catch (err) {
      bridge.showToast(`Gagal menambah folder: ${err?.message || err}`, "error");
    } finally {
      addFolderBtn.disabled = false;
    }
  });

  foldersList?.addEventListener("click", async (ev) => {
    const rmBtn = ev.target?.closest?.(".docsearch-folder-rm");
    const folderPath = rmBtn?.dataset?.removeFolder;
    if (!folderPath) return;
    try {
      await bridge.rpc("folderIndex.removeFolder", { folderPath });
      bridge.showToast("Folder dihapus dari indeks.", "ok");
      await refreshStatus();
      if (input?.value?.trim()) await runSearch();
    } catch (err) {
      bridge.showToast(`Gagal menghapus folder: ${err?.message || err}`, "error");
    }
  });

  reindexBtn?.addEventListener("click", async () => {
    reindexBtn.disabled = true;
    if (statusEl) statusEl.textContent = "Mengindeks ulang dokumen PDF/DOCX/TXT…";
    try {
      const st = await bridge.rpc("folderIndex.rebuild", { force: false });
      lastStatus = st;
      bridge.showToast(`Indeks selesai: ${st.totalFiles} dokumen (${st.totalChunks} fragmen).`, "ok");
      await refreshStatus();
      if (input?.value?.trim()) await runSearch();
    } catch (err) {
      bridge.showToast(`Gagal mengindeks: ${err?.message || err}`, "error");
    } finally {
      reindexBtn.disabled = false;
    }
  });

  resultsEl?.addEventListener("click", async (ev) => {
    const openBtn = ev.target?.closest?.(".docsearch-act-open");
    if (openBtn?.dataset?.path) {
      try {
        await bridge.rpc("openFilePath", { filePath: openBtn.dataset.path });
      } catch (err) {
        bridge.showToast(`Tidak dapat membuka file: ${err?.message || err}`, "error");
      }
      return;
    }

    const aiBtn = ev.target?.closest?.(".docsearch-act-ai");
    if (aiBtn) {
      const name = aiBtn.dataset.name || "dokumen";
      const snippet = aiBtn.dataset.snippet || "";
      setOpen(false);
      const chatInput = document.getElementById("palette-input");
      const chatForm = document.getElementById("palette-form");
      if (chatInput) {
        chatInput.value = `Berdasarkan cuplikan dari "${name}" berikut, jelaskan poin utamanya:\n\n"${snippet}"`;
        chatInput.focus();
        chatForm?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    }
  });

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    refreshStatus,
  };
}
