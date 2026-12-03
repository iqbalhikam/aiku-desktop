/* ============================================================================
   aiku Ledge — Smart Clipboard Pipeline & Capsule 1-Click Pills (ES Module)
   Detects JSON, Stack Trace, URL, Foreign Text, Table, To-Do, Code & Long Text
   via ContextSenseService and renders instant 1-click action pills in the
   Dynamic Island idle capsule.
   ============================================================================ */

const SVG_CLIP_MINI =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';

const KIND_BADGE = {
  json: "JSON",
  error_trace: "Stack Trace",
  url: "URL",
  table: "Tabel",
  code: "Kode",
  todo_list: "To-Do",
  foreign_text: "Bahasa Asing",
  english_text: "English",
  long_text: "Teks",
  plain: "Clipboard",
};

const AUTO_DISMISS_MS = 45_000;

async function writeToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch {
    return false;
  }
}

export function initSmartClipboardPipeline({
  bridge,
  switchTab,
  recordClip,
  appendNote,
  addTodoItems,
}) {
  let lastSeq = -1;
  let lastTextHash = "";
  let dismissTimer = null;
  let polling = false;
  let enabled = localStorage.getItem("aiku_smart_clipboard_v1") !== "0";

  function clearCapsulePill() {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    window.aikuLiveControls?.remove("smart-clipboard");
  }

  function sendToAiChat(promptText) {
    bridge.setIslandState?.("palette");
    switchTab?.("ai");
    const input = document.getElementById("palette-input");
    const form = document.getElementById("palette-form");
    if (input) {
      input.value = promptText;
      input.focus();
      if (form) {
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    }
  }

  function openInTranslate(text, targetLang = "id") {
    bridge.setIslandState?.("palette");
    switchTab?.("translate");
    const langSel = document.getElementById("tr-lang");
    if (langSel && (targetLang === "id" || targetLang === "en")) {
      langSel.value = targetLang;
      langSel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const trInput = document.getElementById("tr-input");
    if (trInput) {
      trInput.value = text.slice(0, 3000);
      trInput.dispatchEvent(new Event("input", { bubbles: true }));
      trInput.focus();
    }
  }

  async function runSmartAction(actionId, clip) {
    const text = String(clip?.text || "");
    if (!text) return;

    switch (actionId) {
      case "format_json": {
        try {
          const res = await bridge.rpc("formatJsonClipboard", { text });
          if (res?.valid && res.formatted) {
            lastTextHash = `${res.formatted.length}:${res.formatted.slice(0, 80)}`;
            await writeToClipboard(res.formatted);
            recordClip?.(res.formatted);
            bridge.showToast("JSON berhasil dirapikan & disalin ulang.", "ok");
            clearCapsulePill();
          } else {
            bridge.showToast(res?.error || "Format JSON tidak valid.", "error");
          }
        } catch (err) {
          bridge.showToast(`Gagal merapikan JSON: ${err?.message || err}`, "error");
        }
        return;
      }

      case "format_table": {
        try {
          const res = await bridge.rpc("formatTableClipboard", { text });
          if (res?.valid && res.formatted) {
            lastTextHash = `${res.formatted.length}:${res.formatted.slice(0, 80)}`;
            await writeToClipboard(res.formatted);
            recordClip?.(res.formatted);
            bridge.showToast(`Tabel ${res.rows}×${res.cols} dirapikan ke Markdown & disalin.`, "ok");
            clearCapsulePill();
          } else {
            bridge.showToast(res?.error || "Format tabel tidak dikenali.", "error");
          }
        } catch (err) {
          bridge.showToast(`Gagal merapikan tabel: ${err?.message || err}`, "error");
        }
        return;
      }

      case "translate_id": {
        openInTranslate(text, "id");
        clearCapsulePill();
        return;
      }

      case "translate_en": {
        openInTranslate(text, "en");
        clearCapsulePill();
        return;
      }

      case "save_note": {
        const badge = KIND_BADGE[clip.kind] || "Clipboard";
        const ok = appendNote?.(text, badge);
        if (ok) {
          bridge.showToast("Tersimpan ke Catatan (Scratchpad).", "ok");
          clearCapsulePill();
        }
        return;
      }

      case "extract_todo": {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 12);
        const count = addTodoItems?.(lines) || 0;
        if (count > 0) {
          bridge.showToast(`${count} tugas ditambahkan ke To-Do hari ini.`, "ok");
          clearCapsulePill();
        }
        return;
      }

      case "open_url": {
        try {
          await bridge.rpc("openExternalUrl", { url: text });
        } catch {
          window.open(text, "_blank", "noopener,noreferrer");
        }
        clearCapsulePill();
        return;
      }

      case "explain_error": {
        sendToAiChat(`Analisis error/stack trace berikut dan berikan solusi perbaikannya secara ringkas:\n\n\`\`\`\n${text.slice(0, 2000)}\n\`\`\``);
        clearCapsulePill();
        return;
      }

      case "explain_code": {
        sendToAiChat(`Jelaskan fungsi kode berikut dan soroti potensi bug bila ada:\n\n\`\`\`\n${text.slice(0, 2000)}\n\`\`\``);
        clearCapsulePill();
        return;
      }

      case "summarize_clip": {
        sendToAiChat(`Ringkas poin-poin penting (TL;DR) dari teks berikut dalam Bahasa Indonesia:\n\n${text.slice(0, 2500)}`);
        clearCapsulePill();
        return;
      }

      case "format_pdf_clip": {
        const cleaned = text.replace(/([a-z0-9,])\r?\n([a-z])/gi, "$1 $2").replace(/\s{2,}/g, " ").trim();
        lastTextHash = `${cleaned.length}:${cleaned.slice(0, 80)}`;
        await writeToClipboard(cleaned);
        bridge.showToast("Baris patah hasil PDF dirapikan & disalin ulang.", "ok");
        clearCapsulePill();
        return;
      }

      case "ask_ai_clip":
      default: {
        sendToAiChat(`Bantu analisis isi clipboard berikut (${clip.label || clip.kind}):\n\n${text.slice(0, 2000)}`);
        clearCapsulePill();
      }
    }
  }

  function showSmartClipboardCapsule(clip) {
    if (!enabled || !clip || clip.kind === "empty" || !clip.text) return;

    const badge = KIND_BADGE[clip.kind] || "Clipboard";
    const shortPreview = (clip.preview || "").slice(0, 42);
    const pillActions = (clip.actions || []).slice(0, 3).map((act) => ({
      id: act.id,
      label: act.label,
      tone: act.tone === "accent" ? "accent" : act.tone === "ok" ? "ok" : "default",
      tip: act.tip,
      onClick: () => void runSmartAction(act.id, clip),
    }));

    pillActions.push({
      id: "dismiss",
      label: "×",
      tone: "default",
      iconOnly: true,
      tip: "Tutup saran clipboard",
      onClick: () => clearCapsulePill(),
    });

    window.aikuLiveControls?.upsert("smart-clipboard", {
      priority: 85,
      variant: clip.kind === "error_trace" ? "warn" : "accent",
      iconKey: `clip-${clip.kind}`,
      iconHtml: SVG_CLIP_MINI,
      title: `${badge}${shortPreview ? ` · ${shortPreview}` : ""}`,
      meta: clip.charCount > 0 ? `${clip.charCount} ch` : "",
      tip: `Smart Clipboard (${clip.label}) — Klik untuk buka Clipboard Manager`,
      onOpen: () => {
        bridge.setIslandState?.("palette");
        switchTab?.("clipboard");
      },
      actions: pillActions,
    });

    if (dismissTimer) clearTimeout(dismissTimer);
    dismissTimer = setTimeout(() => {
      clearCapsulePill();
    }, AUTO_DISMISS_MS);
  }

  async function pollSmartClipboard(force = false) {
    if (!enabled || polling) return;
    polling = true;
    try {
      const snap = await bridge.rpc("getContextSense", { forceClipboard: force });
      const clip = snap?.clipboard;
      if (!clip || clip.kind === "empty" || !clip.text) return;

      const textHash = `${clip.text.length}:${clip.text.slice(0, 80)}`;
      const isInitial = lastSeq === -1;
      const changed = clip.seq !== lastSeq && textHash !== lastTextHash;

      lastSeq = clip.seq;
      if (isInitial && !force) {
        // Jangan langsung mengganggu saat app pertama kali boot dengan clipboard lama
        lastTextHash = textHash;
        return;
      }

      if (changed) {
        lastTextHash = textHash;
        recordClip?.(clip.text);
        // Hanya tampilkan pill aksi otomatis untuk tipe bermakna (JSON, stack trace, URL, tabel, bahasa asing, to-do, kode, teks panjang)
        if (clip.kind !== "plain" || clip.charCount >= 24) {
          showSmartClipboardCapsule(clip);
        }
      }
    } catch {
      // Abaikan jika OS non-Windows atau bridge sementara sibuk
    } finally {
      polling = false;
    }
  }

  // Mulai polling ringan di background
  setTimeout(() => void pollSmartClipboard(false), 1800);
  setInterval(() => void pollSmartClipboard(false), 2600);

  return {
    pollNow: () => pollSmartClipboard(true),
    dismiss: clearCapsulePill,
    setEnabled(next) {
      enabled = Boolean(next);
      localStorage.setItem("aiku_smart_clipboard_v1", enabled ? "1" : "0");
      if (!enabled) clearCapsulePill();
    },
    isEnabled: () => enabled,
  };
}
