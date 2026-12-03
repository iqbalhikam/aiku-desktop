import { sendWinBridgeCommand } from "../ledge-system/win-telemetry.js";
import {
  type ActiveAppContext,
  classifyActiveApp,
  classifyClipboardContent,
  type ContextSenseSnapshot,
  isIgnoredSelfProcess,
  type SmartClipboardContext,
} from "./context-engine.js";

interface RawWinContextPayload {
  proc?: string;
  title?: string;
  clipSeq?: number;
  clipChanged?: boolean;
  clipText?: string | null;
}

export class ContextSenseService {
  private lastExternalApp: ActiveAppContext = classifyActiveApp("", "");
  private lastClipboard: SmartClipboardContext = classifyClipboardContent("", 0);
  private lastUpdatedAt = new Date().toISOString();

  public async poll(forceClipboard = false): Promise<ContextSenseSnapshot> {
    if (process.platform !== "win32") {
      return this.getSnapshot();
    }

    const raw = await sendWinBridgeCommand(forceClipboard ? "CONTEXT:FORCE" : "CONTEXT", 2500);
    if (!raw) {
      return this.getSnapshot();
    }

    try {
      const parsed = JSON.parse(raw) as RawWinContextPayload;
      const proc = typeof parsed.proc === "string" ? parsed.proc : "";
      const title = typeof parsed.title === "string" ? parsed.title : "";

      // Jangan timpa konteks aplikasi terakhir jika fokus sedang pindah ke jendela aiku sendiri
      if (proc && !isIgnoredSelfProcess(proc)) {
        this.lastExternalApp = classifyActiveApp(proc, title);
      }

      const seq = typeof parsed.clipSeq === "number" && Number.isFinite(parsed.clipSeq) ? parsed.clipSeq : this.lastClipboard.seq;
      if (parsed.clipChanged && typeof parsed.clipText === "string") {
        this.lastClipboard = classifyClipboardContent(parsed.clipText, seq);
      }
      this.lastUpdatedAt = new Date().toISOString();
    } catch {
      // Pertahankan snapshot terakhir bila respons JSON tidak lengkap
    }

    return this.getSnapshot();
  }

  public getSnapshot(): ContextSenseSnapshot {
    return {
      activeApp: this.lastExternalApp,
      clipboard: this.lastClipboard,
      updatedAt: this.lastUpdatedAt,
    };
  }
}
