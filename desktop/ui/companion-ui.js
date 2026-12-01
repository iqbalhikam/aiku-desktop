/* ============================================================================
   aiku — Reactive Mini Companion (Ultra-Lightweight Vanilla SVG + CSS)
   Zero framework overhead, zero continuous rAF loops, <1% CPU.
   States: PAUSED, SPEAKING, LISTENING, BUSY, OVERHEATED, LOW_BATTERY,
           MUSIC, SLEEPY, CURIOUS, IDLE + Click Reaction (HAPPY).
   ============================================================================ */

(function () {
  const COMPANION_STORAGE_KEY = "aiku_companion_enabled_v1";
  const POLL_INTERVAL_MS = 4000;

  const COMPANION_SVG_MARKUP = `
    <svg class="cmp-svg" viewBox="0 0 38 18" width="32" height="16" fill="none" aria-hidden="true">
      <!-- Minimalist Headphone Arc (tampil saat MUSIC) -->
      <g class="cmp-headphones">
        <path d="M9.5 8.5a9.5 9.5 0 0 1 19 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        <rect x="7.5" y="7.2" width="2.4" height="5.2" rx="1.2" fill="currentColor" />
        <rect x="28.1" y="7.2" width="2.4" height="5.2" rx="1.2" fill="currentColor" />
      </g>

      <!-- Main Expressive Eyes Group -->
      <g class="cmp-eyes-wrap">
        <!-- Left Eye -->
        <g class="cmp-eye cmp-eye-l">
          <rect class="cmp-eye-pill" x="11.2" y="5.2" width="5.2" height="7.6" rx="2.6" fill="currentColor" />
          <circle class="cmp-eye-glint" cx="13.2" cy="7.4" r="0.95" fill="var(--obsidian, #08080b)" />
        </g>
        <!-- Right Eye -->
        <g class="cmp-eye cmp-eye-r">
          <rect class="cmp-eye-pill" x="21.6" y="5.2" width="5.2" height="7.6" rx="2.6" fill="currentColor" />
          <circle class="cmp-eye-glint" cx="23.6" cy="7.4" r="0.95" fill="var(--obsidian, #08080b)" />
        </g>

        <!-- Happy / Click Reaction Curved Eyes (^ ^) -->
        <g class="cmp-happy-arcs">
          <path d="M11 10.6c1.1-2.4 4.3-2.4 5.4 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <path d="M21.6 10.6c1.1-2.4 4.3-2.4 5.4 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </g>

        <!-- Sleepy Closed Eyelids (u u) -->
        <g class="cmp-sleep-arcs">
          <path d="M11.2 9.4c1.1 2 4.1 2 5.2 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          <path d="M21.6 9.4c1.1 2 4.1 2 5.2 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </g>

        <!-- Paused Flat Resting Lines (- -) -->
        <g class="cmp-paused-lines">
          <line x1="11.2" y1="9.2" x2="16.4" y2="9.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          <line x1="21.6" y1="9.2" x2="26.8" y2="9.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </g>

        <!-- Overheated / Focused Brows -->
        <g class="cmp-brows">
          <line x1="10.8" y1="4.4" x2="16.6" y2="6.0" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          <line x1="27.2" y1="4.4" x2="21.4" y2="6.0" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </g>
      </g>

      <!-- Overheated Sweat Drop -->
      <path class="cmp-sweat" d="M31.6 4.2c1.2 1.8 1.9 2.9 1.9 3.9a1.9 1.9 0 0 1-3.8 0c0-1 .7-2.1 1.9-3.9z" fill="currentColor" />

      <!-- Sleepy Floating zZz -->
      <text class="cmp-zzz" x="28.6" y="6.8" fill="currentColor" font-size="6.4" font-weight="700" font-family="monospace">zZ</text>

      <!-- Busy Mini Dot -->
      <circle class="cmp-busy-dot" cx="19" cy="15.4" r="1.35" fill="currentColor" />

      <!-- Click Joy Sparkle -->
      <g class="cmp-sparks">
        <path d="M6.2 4.2l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" fill="currentColor" />
        <path d="M32.2 3.2l.6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6z" fill="currentColor" />
      </g>
    </svg>
  `;

  const MOOD_LABELS = {
    PAUSED: "Dijeda (Layar Penuh)",
    SPEAKING: "Sedang Berbicara",
    LISTENING: "Mendengarkan",
    BUSY: "Memproses Tugas",
    OVERHEATED: "Beban Tinggi (Panas)",
    LOW_BATTERY: "Baterai Lemah",
    MUSIC: "Menikmati Musik",
    SLEEPY: "Mengantuk (Idle)",
    CURIOUS: "Mengamati Kursor",
    IDLE: "Siaga",
  };

  function initAikuMiniCompanion(bridge) {
    const slotBtn = document.getElementById("idle-companion-slot");
    const previewEl = document.getElementById("sw-companion-preview");
    const toggleChk = document.getElementById("sw-companion-toggle");
    const moodBadgeEl = document.getElementById("sw-companion-mood");
    const islandEl = document.getElementById("island");
    if (!slotBtn) return null;

    slotBtn.innerHTML = COMPANION_SVG_MARKUP;
    if (previewEl) {
      previewEl.innerHTML = COMPANION_SVG_MARKUP;
    }

    let enabled = localStorage.getItem(COMPANION_STORAGE_KEY) !== "0";
    let currentState = "IDLE";
    let currentReason = "Siaga";
    let blinkTimer = null;
    let blinkResetTimer = null;
    let reactTimer = null;
    let pollTimer = null;
    let lastPointerTrackMs = 0;
    let cursorNear = false;

    function clearBlinkTimers() {
      if (blinkTimer) {
        clearTimeout(blinkTimer);
        blinkTimer = null;
      }
      if (blinkResetTimer) {
        clearTimeout(blinkResetTimer);
        blinkResetTimer = null;
      }
      slotBtn.classList.remove("is-blinking");
      previewEl?.classList.remove("is-blinking");
    }

    function scheduleNextBlink() {
      clearBlinkTimers();
      if (!enabled || document.hidden || currentState === "PAUSED" || currentState === "SLEEPY") {
        return;
      }
      const nextDelayMs = 3000 + Math.floor(Math.random() * 4000); // Acak 3–7 detik
      blinkTimer = setTimeout(() => {
        blinkTimer = null;
        if (!enabled || document.hidden || currentState === "PAUSED" || currentState === "SLEEPY") {
          return;
        }
        slotBtn.classList.add("is-blinking");
        previewEl?.classList.add("is-blinking");
        blinkResetTimer = setTimeout(() => {
          blinkResetTimer = null;
          slotBtn.classList.remove("is-blinking");
          previewEl?.classList.remove("is-blinking");
          scheduleNextBlink();
        }, 135);
      }, nextDelayMs);
    }

    function applyVisualState(nextState, reason = "") {
      const normalized = MOOD_LABELS[nextState] ? nextState : "IDLE";
      const prev = currentState;
      currentState = normalized;
      currentReason = reason || MOOD_LABELS[normalized];

      slotBtn.dataset.mood = normalized;
      slotBtn.dataset.tip = `Mini Companion · ${currentReason} (Klik untuk menyapa)`;
      slotBtn.setAttribute("aria-label", `Mini Companion: ${currentReason}`);
      if (previewEl) {
        previewEl.dataset.mood = normalized;
      }
      if (moodBadgeEl) {
        moodBadgeEl.textContent = `${MOOD_LABELS[normalized]} — ${currentReason}`;
      }

      if (normalized === "PAUSED" || normalized === "SLEEPY") {
        clearBlinkTimers();
      } else if (prev === "PAUSED" || prev === "SLEEPY" || !blinkTimer) {
        scheduleNextBlink();
      }
    }

    function applyEnabled(next) {
      enabled = Boolean(next);
      localStorage.setItem(COMPANION_STORAGE_KEY, enabled ? "1" : "0");
      slotBtn.classList.toggle("hidden", !enabled);
      if (islandEl) islandEl.dataset.companionOn = enabled ? "1" : "0";
      if (toggleChk) toggleChk.checked = enabled;

      if (enabled) {
        scheduleNextBlink();
        startSlowPolling();
        void syncFromBackend();
      } else {
        clearBlinkTimers();
        stopSlowPolling();
      }
      bridge?.trackHitBox?.(260);
    }

    async function syncFromBackend() {
      if (!enabled || document.hidden || typeof bridge?.rpc !== "function") return;
      try {
        const snap = await bridge.rpc("companion.getState");
        if (snap && typeof snap.state === "string") {
          applyVisualState(snap.state, snap.reason || "");
        }
      } catch {
        // Abaikan jika sidecar sedang memulai ulang
      }
    }

    async function reportSignal(patch) {
      if (!enabled || typeof bridge?.rpc !== "function") return;
      try {
        const snap = await bridge.rpc("companion.updateSignal", patch);
        if (snap && typeof snap.state === "string") {
          applyVisualState(snap.state, snap.reason || "");
        }
      } catch {}
    }

    function startSlowPolling() {
      stopSlowPolling();
      if (!enabled) return;
      pollTimer = setInterval(() => {
        if (!document.hidden && enabled) {
          void syncFromBackend();
        }
      }, POLL_INTERVAL_MS);
    }

    function stopSlowPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    // Interaksi klik singkat -> ekspresi senang / kaget kecil tanpa membuka palette penuh
    function triggerClickReaction(e) {
      if (e) e.stopPropagation();
      if (!enabled) return;
      if (reactTimer) clearTimeout(reactTimer);
      slotBtn.classList.remove("is-reacting");
      void slotBtn.offsetWidth;
      slotBtn.classList.add("is-reacting");
      previewEl?.classList.add("is-reacting");
      reactTimer = setTimeout(() => {
        reactTimer = null;
        slotBtn.classList.remove("is-reacting");
        previewEl?.classList.remove("is-reacting");
      }, 1050);
    }

    slotBtn.addEventListener("click", triggerClickReaction);
    previewEl?.addEventListener("click", triggerClickReaction);

    // Pelacakan arah mata super ringan (hanya saat kursor di area kapsul, throttle 35ms)
    const idleView = document.getElementById("view-idle");
    if (idleView) {
      idleView.addEventListener("pointerenter", () => {
        if (!enabled) return;
        cursorNear = true;
        if (currentState === "IDLE") {
          applyVisualState("CURIOUS", "Mengikuti kursor");
        }
        void reportSignal({ cursorNearIsland: true });
      });

      idleView.addEventListener("pointermove", (ev) => {
        if (!enabled || currentState === "PAUSED" || currentState === "SLEEPY") return;
        const now = performance.now();
        if (now - lastPointerTrackMs < 35) return;
        lastPointerTrackMs = now;

        const rect = slotBtn.getBoundingClientRect();
        if (rect.width <= 0) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-1, Math.min(1, (ev.clientX - cx) / 110));
        const dy = Math.max(-1, Math.min(1, (ev.clientY - cy) / 48));
        slotBtn.style.setProperty("--eye-x", `${(dx * 2.2).toFixed(2)}px`);
        slotBtn.style.setProperty("--eye-y", `${(dy * 1.25).toFixed(2)}px`);
      });

      idleView.addEventListener("pointerleave", () => {
        cursorNear = false;
        slotBtn.style.setProperty("--eye-x", "0px");
        slotBtn.style.setProperty("--eye-y", "0px");
        if (enabled) {
          void reportSignal({ cursorNearIsland: false });
        }
      });
    }

    toggleChk?.addEventListener("change", () => {
      applyEnabled(Boolean(toggleChk.checked));
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearBlinkTimers();
      } else if (enabled) {
        scheduleNextBlink();
        void syncFromBackend();
      }
    });

    applyVisualState("IDLE", "Siaga");
    applyEnabled(enabled);

    return {
      isEnabled: () => enabled,
      setEnabled: applyEnabled,
      setLocalSignal: (patch) => {
        if (patch && typeof patch === "object") {
          if (patch.aiSpeaking) applyVisualState("SPEAKING", "aiku sedang berbicara / merespons");
          else if (patch.aiListening) applyVisualState("LISTENING", "aiku sedang mendengarkan");
          void reportSignal(patch);
        }
      },
      applySnapshot: (snap) => {
        if (snap && typeof snap.state === "string") {
          applyVisualState(snap.state, snap.reason || "");
        }
      },
      refresh: syncFromBackend,
      isCursorNear: () => cursorNear,
    };
  }

  window.initAikuMiniCompanion = initAikuMiniCompanion;
})();
