/* aiku Ledge — Quick Scratchpad Notes, To-Do & Google Calendar Hub (ES Module) */
import { STORAGE_KEYS, getIsoWeek } from "./constants.js";

export function initNotesAndCalendar({ bridge, island, getActiveTab, syncIdleStatsPill, getLiveStatsWhenIdle, getStatSlots }) {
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
  

  function appendNote(text, header = "") {
    const clean = String(text || "").trim();
    if (!clean) return false;
    const stamp = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    const prefix = header ? `[${stamp} · ${header}]\n` : `[${stamp}]\n`;
    const prev = (noteArea ? noteArea.value : localStorage.getItem(STORAGE_KEYS.notes) || "").trim();
    const next = prev ? `${prev}\n\n${prefix}${clean}` : `${prefix}${clean}`;
    if (noteArea) {
      noteArea.value = next;
      updateScratchpadStats(true);
    }
    try { localStorage.setItem(STORAGE_KEYS.notes, next); } catch {}
    return true;
  }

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
    if (island?.dataset.state === "palette" && (getActiveTab() === "notes" || getActiveTab() === "calendar")) {
      renderCalendar();
    }
    if (getLiveStatsWhenIdle() && getStatSlots().includes("clock")) {
      syncIdleStatsPill();
    }
  }, 10000);
  
  updateGcalSyncBadge();
  renderTodoList();
  renderCalendar();
  setTimeout(() => void initGoogleCalendarOAuthStatus(), 1200);
  

  function addTodoItems(items) {
    const list = Array.isArray(items) ? items : [items];
    let added = 0;
    const todayKey = getTodayDateKey();
    for (const raw of list) {
      const title = String(raw || "").replace(/^([-*•]|\d+[.)]|\[[ xX]\])\s+/, "").trim().slice(0, 140);
      if (!title) continue;
      todos.unshift({ id: "td_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6), title, done: false, dateKey: todayKey, createdAt: Date.now() });
      added += 1;
    }
    if (added > 0) {
      saveTodos();
      renderTodoList();
      renderCalendar();
    }
    return added;
  }

  return { appendNote, addTodoItems };
}
