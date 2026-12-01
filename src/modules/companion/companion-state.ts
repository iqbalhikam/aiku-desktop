import { z } from "zod";

export const COMPANION_MOODS = [
  "PAUSED",
  "SPEAKING",
  "LISTENING",
  "BUSY",
  "OVERHEATED",
  "LOW_BATTERY",
  "MUSIC",
  "SLEEPY",
  "CURIOUS",
  "IDLE",
] as const;

export const CompanionMoodSchema = z.enum(COMPANION_MOODS);
export type CompanionMood = z.infer<typeof CompanionMoodSchema>;

export const CompanionSignalsSchema = z
  .object({
    isFullscreen: z.boolean().default(false),
    aiSpeaking: z.boolean().default(false),
    aiListening: z.boolean().default(false),
    busyCount: z.number().int().min(0).default(0),
    cpuPercent: z.number().min(0).max(100).default(0),
    memoryPercent: z.number().min(0).max(100).default(0),
    batteryPercent: z.number().min(0).max(100).default(100),
    isCharging: z.boolean().default(true),
    mediaPlaying: z.boolean().default(false),
    userIdleMs: z.number().min(0).default(0),
    cursorNearIsland: z.boolean().default(false),
  })
  .strict();

export type CompanionSignals = z.infer<typeof CompanionSignalsSchema>;

export const CompanionSignalPatchSchema = CompanionSignalsSchema.partial().strict();
export type CompanionSignalPatch = z.infer<typeof CompanionSignalPatchSchema>;

export const CompanionStateSnapshotSchema = z
  .object({
    state: CompanionMoodSchema,
    priority: z.number().int().min(1).max(9),
    reason: z.string(),
    updatedAtMs: z.number().int().nonnegative(),
    metrics: z
      .object({
        cpuPercent: z.number().min(0).max(100),
        memoryPercent: z.number().min(0).max(100),
        batteryPercent: z.number().min(0).max(100),
        isCharging: z.boolean(),
        userIdleMs: z.number().min(0),
        isFullscreen: z.boolean(),
        mediaPlaying: z.boolean(),
      })
      .strict(),
  })
  .strict();

export type CompanionStateSnapshot = z.infer<typeof CompanionStateSnapshotSchema>;

export const OVERHEAT_THRESHOLD_PERCENT = 85;
export const LOW_BATTERY_THRESHOLD_PERCENT = 20;
export const SLEEPY_IDLE_THRESHOLD_MS = 3 * 60 * 1000; // 3 menit

/**
 * Pure priority-based state evaluator untuk Reactive Mini Companion.
 * Prioritas 1 (tertinggi) selalu menimpa prioritas lebih rendah:
 * 1. PAUSED (fullscreen)
 * 2. SPEAKING / LISTENING (AI voice/LLM)
 * 3. BUSY (recording / DocForge PDF / file operation)
 * 4. OVERHEATED (CPU > 85% atau RAM > 85%)
 * 5. LOW_BATTERY (Baterai < 20% dan tidak di-charge)
 * 6. MUSIC (Media playing via GSMTC)
 * 7. SLEEPY (User idle > 3 menit via GetLastInputInfo)
 * 8. CURIOUS (Kursor hover di dekat/atas kapsul)
 * 9. IDLE (Default)
 */
export function resolveCompanionState(rawSignals: CompanionSignals): {
  state: CompanionMood;
  priority: number;
  reason: string;
} {
  const s = CompanionSignalsSchema.parse(rawSignals);

  if (s.isFullscreen) {
    return { state: "PAUSED", priority: 1, reason: "Mode layar penuh aktif" };
  }
  if (s.aiSpeaking) {
    return { state: "SPEAKING", priority: 2, reason: "aiku sedang berbicara / merespons" };
  }
  if (s.aiListening) {
    return { state: "LISTENING", priority: 2, reason: "aiku sedang mendengarkan" };
  }
  if (s.busyCount > 0) {
    return { state: "BUSY", priority: 3, reason: "Memproses tugas aktif" };
  }
  if (s.cpuPercent > OVERHEAT_THRESHOLD_PERCENT || s.memoryPercent > OVERHEAT_THRESHOLD_PERCENT) {
    const hotMetric =
      s.cpuPercent >= s.memoryPercent
        ? `CPU ${Math.round(s.cpuPercent)}%`
        : `RAM ${Math.round(s.memoryPercent)}%`;
    return { state: "OVERHEATED", priority: 4, reason: `Beban tinggi (${hotMetric})` };
  }
  if (s.batteryPercent < LOW_BATTERY_THRESHOLD_PERCENT && !s.isCharging) {
    return {
      state: "LOW_BATTERY",
      priority: 5,
      reason: `Baterai lemah (${Math.round(s.batteryPercent)}%)`,
    };
  }
  if (s.mediaPlaying) {
    return { state: "MUSIC", priority: 6, reason: "Musik sedang diputar" };
  }
  if (s.userIdleMs > SLEEPY_IDLE_THRESHOLD_MS) {
    const mins = Math.max(3, Math.floor(s.userIdleMs / 60_000));
    return { state: "SLEEPY", priority: 7, reason: `Tidak aktif ${mins} menit` };
  }
  if (s.cursorNearIsland) {
    return { state: "CURIOUS", priority: 8, reason: "Mengikuti kursor" };
  }
  return { state: "IDLE", priority: 9, reason: "Siaga" };
}

export type CompanionStateListener = (snapshot: CompanionStateSnapshot) => void;

export class CompanionStateMachine {
  private signals: CompanionSignals;
  private snapshot: CompanionStateSnapshot;
  private readonly listeners = new Set<CompanionStateListener>();

  public constructor(initial?: CompanionSignalPatch) {
    this.signals = CompanionSignalsSchema.parse(initial ?? {});
    this.snapshot = this.buildSnapshot(Date.now());
  }

  private buildSnapshot(nowMs: number): CompanionStateSnapshot {
    const resolved = resolveCompanionState(this.signals);
    return CompanionStateSnapshotSchema.parse({
      state: resolved.state,
      priority: resolved.priority,
      reason: resolved.reason,
      updatedAtMs: nowMs,
      metrics: {
        cpuPercent: this.signals.cpuPercent,
        memoryPercent: this.signals.memoryPercent,
        batteryPercent: this.signals.batteryPercent,
        isCharging: this.signals.isCharging,
        userIdleMs: this.signals.userIdleMs,
        isFullscreen: this.signals.isFullscreen,
        mediaPlaying: this.signals.mediaPlaying,
      },
    });
  }

  public getSnapshot(): CompanionStateSnapshot {
    return this.snapshot;
  }

  public getSignals(): Readonly<CompanionSignals> {
    return this.signals;
  }

  public onStateChanged(listener: CompanionStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public updateSignals(patch: CompanionSignalPatch, nowMs = Date.now()): CompanionStateSnapshot {
    const validatedPatch = CompanionSignalPatchSchema.parse(patch);
    const prevState = this.snapshot.state;
    this.signals = CompanionSignalsSchema.parse({
      ...this.signals,
      ...validatedPatch,
    });
    const nextSnapshot = this.buildSnapshot(nowMs);
    this.snapshot = nextSnapshot;

    if (nextSnapshot.state !== prevState) {
      for (const listener of this.listeners) {
        try {
          listener(nextSnapshot);
        } catch {
          // Jangan sampai error listener memutus state machine
        }
      }
    }
    return nextSnapshot;
  }

  public beginBusyTask(nowMs = Date.now()): CompanionStateSnapshot {
    return this.updateSignals({ busyCount: this.signals.busyCount + 1 }, nowMs);
  }

  public endBusyTask(nowMs = Date.now()): CompanionStateSnapshot {
    return this.updateSignals({ busyCount: Math.max(0, this.signals.busyCount - 1) }, nowMs);
  }
}
