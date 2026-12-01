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

        <!-- Wink: mata kanan menutup (;) -->
        <path class="cmp-wink-arc" d="M21.6 10.2c1.1-2 4.1-2 5.2 0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />

        <!-- Love: mata hati (<3 <3) -->
        <g class="cmp-hearts">
          <path d="M13.8 12.6l-2.6-2.6a1.55 1.55 0 0 1 2.6-1.7 1.55 1.55 0 0 1 2.6 1.7z" fill="#fb7185" />
          <path d="M24.2 12.6l-2.6-2.6a1.55 1.55 0 0 1 2.6-1.7 1.55 1.55 0 0 1 2.6 1.7z" fill="#fb7185" />
        </g>

        <!-- Dizzy: mata silang (x x) -->
        <g class="cmp-dizzy-eyes">
          <path d="M11.8 6.8l3.6 3.6M15.4 6.8l-3.6 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          <path d="M22.2 6.8l3.6 3.6M25.8 6.8l-3.6 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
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
        // ~22% peluang kedip ganda agar terasa lebih natural
        const doubleBlink = Math.random() < 0.22;
        blinkResetTimer = setTimeout(() => {
          blinkResetTimer = null;
          slotBtn.classList.remove("is-blinking");
          previewEl?.classList.remove("is-blinking");
          if (!doubleBlink) {
            scheduleNextBlink();
            return;
          }
          blinkResetTimer = setTimeout(() => {
            slotBtn.classList.add("is-blinking");
            previewEl?.classList.add("is-blinking");
            blinkResetTimer = setTimeout(() => {
              blinkResetTimer = null;
              slotBtn.classList.remove("is-blinking");
              previewEl?.classList.remove("is-blinking");
              scheduleNextBlink();
            }, 120);
          }, 150);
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

      // Matikan broadcast kursor global di daemon Rust saat companion dimatikan (0 overhead)
      const tauriInvoke = window.__TAURI__?.core?.invoke;
      if (typeof tauriInvoke === "function") {
        void tauriInvoke("set_companion_tracking", { enabled }).catch(() => {});
      }

      if (enabled) {
        scheduleNextBlink();
        startSlowPolling();
        scheduleIdleGlance();
        void syncFromBackend();
      } else {
        clearBlinkTimers();
        stopSlowPolling();
        clearIdleGlance();
        setEyes(0, 0);
        if (cursorNear) {
          cursorNear = false;
          eachFace((el) => el.classList.remove("is-near"));
        }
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

    // ------------------------------------------------------------------
    // Reaksi ekspresif (klik, hover, kaget, pusing) — semua murni class CSS
    // ------------------------------------------------------------------
    const REACTION_CLASSES = ["is-reacting", "is-winking", "is-love", "is-dizzy", "is-startled"];
    const CLICK_REACTIONS = ["is-reacting", "is-winking", "is-love"];
    let clickReactionIdx = 0;
    let recentClicks = [];

    function eachFace(fn) {
      fn(slotBtn);
      if (previewEl) fn(previewEl);
    }

    function isDormant() {
      return !enabled || document.hidden || currentState === "PAUSED";
    }

    function playReaction(cls, durationMs) {
      if (!enabled) return;
      if (reactTimer) clearTimeout(reactTimer);
      eachFace((el) => {
        el.classList.remove(...REACTION_CLASSES);
        void el.offsetWidth;
        el.classList.add(cls);
      });
      reactTimer = setTimeout(() => {
        reactTimer = null;
        eachFace((el) => el.classList.remove(...REACTION_CLASSES));
      }, durationMs);
    }

    // Klik: bergiliran senang ^^ / kedip ;) / cinta <3 — klik cepat beruntun bikin pusing @_@
    function triggerClickReaction(e) {
      if (e) e.stopPropagation();
      if (!enabled) return;
      const now = performance.now();
      recentClicks = recentClicks.filter((t) => now - t < 1500);
      recentClicks.push(now);
      if (recentClicks.length >= 4) {
        recentClicks = [];
        playReaction("is-dizzy", 1600);
        return;
      }
      const cls = CLICK_REACTIONS[clickReactionIdx % CLICK_REACTIONS.length];
      clickReactionIdx += 1;
      playReaction(cls, cls === "is-love" ? 1300 : 1050);
    }

    slotBtn.addEventListener("click", triggerClickReaction);
    previewEl?.addEventListener("click", triggerClickReaction);

    // Hover langsung di atas companion = "dielus" (mata menyipit senang)
    slotBtn.addEventListener("pointerenter", () => {
      if (!isDormant()) slotBtn.classList.add("is-petted");
    });
    slotBtn.addEventListener("pointerleave", () => slotBtn.classList.remove("is-petted"));

    // ------------------------------------------------------------------
    // Pelacakan kursor SELURUH LAYAR.
    // Daemon Rust membaca GetCursorPos dan mengirim event "global-cursor" (maks ~30 Hz,
    // hanya saat kursor bergerak), jadi mata companion mengikuti kursor di mana pun —
    // tidak cuma saat kursor berada di area Dynamic Island.
    // ------------------------------------------------------------------
    const NEAR_PX = 220;
    const WAKE_PX = 120;
    const SHAKE_MIN_SPEED = 1.2; // px/ms
    const SHAKE_REVERSALS = 5;
    let lastCursor = null;
    let lastVxSign = 0;
    let shakeCount = 0;
    let lastReversalMs = 0;
    let lastStartleMs = 0;
    let idleGlanceTimer = null;
    let glanceBackTimer = null;

    function setEyes(dx, dy) {
      const x = `${dx.toFixed(2)}px`;
      const y = `${dy.toFixed(2)}px`;
      eachFace((el) => {
        el.style.setProperty("--eye-x", x);
        el.style.setProperty("--eye-y", y);
      });
    }

    function companionCenter() {
      const rect = slotBtn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }

    function lookAt(x, y, center) {
      const vx = x - center.x;
      const vy = y - center.y;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.5) {
        setEyes(0, 0);
        return dist;
      }
      // Makin jauh kursor, makin penuh lirikan matanya (jenuh di ~160px)
      const reach = Math.min(1, dist / 160);
      setEyes((vx / dist) * reach * 2.4, (vy / dist) * reach * 1.5);
      return dist;
    }

    function setNear(next) {
      if (next === cursorNear) return;
      cursorNear = next;
      eachFace((el) => el.classList.toggle("is-near", next));
      if (next && currentState === "IDLE") {
        applyVisualState("CURIOUS", "Mengikuti kursor");
      } else if (!next && currentState === "CURIOUS") {
        applyVisualState("IDLE", "Siaga");
      }
      void reportSignal({ cursorNearIsland: next });
    }

    function clearIdleGlance() {
      if (idleGlanceTimer) clearTimeout(idleGlanceTimer);
      if (glanceBackTimer) clearTimeout(glanceBackTimer);
      idleGlanceTimer = null;
      glanceBackTimer = null;
    }

    // Saat kursor diam lama, companion sesekali melirik ke sekeliling (terasa "hidup")
    function scheduleIdleGlance(delayMs = 7000 + Math.random() * 4000) {
      clearIdleGlance();
      idleGlanceTimer = setTimeout(() => {
        idleGlanceTimer = null;
        if (isDormant() || currentState === "SLEEPY") return;
        const gx = (Math.random() * 2 - 1) * 2.2;
        const gy = (Math.random() * 2 - 1) * 1.2;
        setEyes(gx, gy);
        glanceBackTimer = setTimeout(() => {
          glanceBackTimer = null;
          if (lastCursor) {
            const c = companionCenter();
            if (c) lookAt(lastCursor.x, lastCursor.y, c);
          } else {
            setEyes(0, 0);
          }
          scheduleIdleGlance(5000 + Math.random() * 4000);
        }, 900);
      }, delayMs);
    }

    function detectShake(x, now) {
      if (!lastCursor) return false;
      const dt = Math.max(1, now - lastCursor.t);
      const vx = (x - lastCursor.x) / dt;
      if (now - lastReversalMs > 650) shakeCount = 0;
      if (Math.abs(vx) >= SHAKE_MIN_SPEED) {
        const sign = Math.sign(vx);
        if (lastVxSign !== 0 && sign !== lastVxSign) {
          shakeCount += 1;
          lastReversalMs = now;
        }
        lastVxSign = sign;
      }
      if (shakeCount >= SHAKE_REVERSALS) {
        shakeCount = 0;
        return true;
      }
      return false;
    }

    function handleCursor(x, y) {
      if (isDormant() || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const center = companionCenter();
      if (!center) return; // kapsul tidak dalam mode idle / companion tak terlihat
      const now = performance.now();

      // Goyang-goyang kursor cepat -> companion pusing @_@
      if (detectShake(x, now) && !reactTimer) {
        playReaction("is-dizzy", 1400);
      }
      lastCursor = { x, y, t: now };

      if (currentState === "SLEEPY") {
        // Kursor mendekat saat tidur -> terbangun kaget, lalu backend memutuskan mood baru
        const d = Math.hypot(x - center.x, y - center.y);
        if (d < WAKE_PX && now - lastStartleMs > 4000) {
          lastStartleMs = now;
          playReaction("is-startled", 700);
          applyVisualState("CURIOUS", "Terbangun oleh kursor");
          void reportSignal({ cursorNearIsland: true });
        }
        return;
      }

      const dist = lookAt(x, y, center);
      setNear(dist < NEAR_PX);
      scheduleIdleGlance();
    }

    function handleGlobalClick(x, y) {
      if (isDormant() || currentState === "SLEEPY") return;
      const center = companionCenter();
      if (!center) return;
      lookAt(x, y, center);
      const now = performance.now();
      // Melirik + mata membesar sekilas ke arah klik (maks 1x per 1.2 detik, tak menimpa reaksi lain)
      if (!reactTimer && now - lastStartleMs > 1200) {
        lastStartleMs = now;
        playReaction("is-startled", 380);
      }
    }

    const tauriListen = window.__TAURI__?.event?.listen;
    if (typeof tauriListen === "function") {
      void tauriListen("global-cursor", (ev) => {
        const p = ev?.payload;
        if (p) handleCursor(Number(p.x), Number(p.y));
      });
      void tauriListen("global-cursor-click", (ev) => {
        const p = ev?.payload;
        if (p) handleGlobalClick(Number(p.x), Number(p.y));
      });
    } else {
      // Fallback mode browser (tanpa host Tauri): pakai pointer DOM biasa
      document.addEventListener("pointermove", (ev) => {
        const now = performance.now();
        if (now - lastPointerTrackMs < 33) return;
        lastPointerTrackMs = now;
        handleCursor(ev.clientX, ev.clientY);
      });
      document.addEventListener("pointerdown", (ev) => handleGlobalClick(ev.clientX, ev.clientY));
    }

    toggleChk?.addEventListener("change", () => {
      applyEnabled(Boolean(toggleChk.checked));
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearBlinkTimers();
        clearIdleGlance();
      } else if (enabled) {
        scheduleNextBlink();
        scheduleIdleGlance();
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
