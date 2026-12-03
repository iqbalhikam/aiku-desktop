/* ============================================================================
   aiku Ledge — Live Activity Simple Controls Registry (ES Module)
   Dynamic Island Idle Hover Capsule live activity bar with in-place updates.
   ============================================================================ */

import { escapeHtml } from "./constants.js";

const liveActivityMap = new Map();
let liveSecondaryOffset = 0;
let lastLiveStructureSig = "";
let liveHitBoxNotify = null;

export function renderIdleLiveControlsBar() {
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
      <span class="ilc-title truncate">${escapeHtml(it.title || "")}</span>
      <span class="ilc-meta mono${it.meta ? "" : " hidden"}">${escapeHtml(it.meta || "")}</span>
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
      b.innerHTML = `${act.iconHtml || ""}${act.label ? `<span>${escapeHtml(act.label)}</span>` : ""}`;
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

export const liveControls = {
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

// Expose globally for existing scripts (app.js, power-tools-ui.js, companion-ui.js)
window.aikuLiveControls = liveControls;
