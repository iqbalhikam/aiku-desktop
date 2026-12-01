import { describe, expect, it, vi } from "vitest";
import {
  CompanionSignalPatchSchema,
  CompanionSignalsSchema,
  CompanionStateMachine,
  CompanionStateSnapshotSchema,
  LOW_BATTERY_THRESHOLD_PERCENT,
  OVERHEAT_THRESHOLD_PERCENT,
  resolveCompanionState,
  SLEEPY_IDLE_THRESHOLD_MS,
} from "../src/modules/companion/companion-state.js";

describe("Reactive Mini Companion — Priority State Machine", () => {
  it("falls back to IDLE when no higher-priority signals are active", () => {
    const res = resolveCompanionState(CompanionSignalsSchema.parse({}));
    expect(res.state).toBe("IDLE");
    expect(res.priority).toBe(9);
  });

  it("enforces PAUSED as highest priority when fullscreen is active, overriding every other state", () => {
    const res = resolveCompanionState(
      CompanionSignalsSchema.parse({
        isFullscreen: true,
        aiSpeaking: true,
        aiListening: true,
        busyCount: 3,
        cpuPercent: 98,
        memoryPercent: 96,
        batteryPercent: 5,
        isCharging: false,
        mediaPlaying: true,
        userIdleMs: SLEEPY_IDLE_THRESHOLD_MS + 60_000,
        cursorNearIsland: true,
      })
    );
    expect(res.state).toBe("PAUSED");
    expect(res.priority).toBe(1);
  });

  it("resolves exact priority cascade from SPEAKING down to CURIOUS and IDLE", () => {
    // 2a. SPEAKING overrides LISTENING & lower
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          aiSpeaking: true,
          aiListening: true,
          busyCount: 2,
          cpuPercent: 95,
          batteryPercent: 10,
          isCharging: false,
          mediaPlaying: true,
          userIdleMs: 500_000,
          cursorNearIsland: true,
        })
      ).state
    ).toBe("SPEAKING");

    // 2b. LISTENING overrides BUSY & lower
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          aiListening: true,
          busyCount: 2,
          cpuPercent: 95,
        })
      ).state
    ).toBe("LISTENING");

    // 3. BUSY overrides OVERHEATED & lower
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          busyCount: 1,
          cpuPercent: 95,
          batteryPercent: 10,
          isCharging: false,
        })
      ).state
    ).toBe("BUSY");

    // 4. OVERHEATED triggers when CPU > 85 or RAM > 85, and overrides LOW_BATTERY
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          cpuPercent: OVERHEAT_THRESHOLD_PERCENT + 1,
          batteryPercent: 10,
          isCharging: false,
          mediaPlaying: true,
        })
      ).state
    ).toBe("OVERHEATED");

    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          cpuPercent: 40,
          memoryPercent: OVERHEAT_THRESHOLD_PERCENT + 2,
          mediaPlaying: true,
        })
      ).state
    ).toBe("OVERHEATED");

    // Boundary check: 85% does NOT trigger OVERHEATED
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          cpuPercent: OVERHEAT_THRESHOLD_PERCENT,
          memoryPercent: OVERHEAT_THRESHOLD_PERCENT,
        })
      ).state
    ).toBe("IDLE");

    // 5. LOW_BATTERY triggers only when battery < 20 and NOT charging, overriding MUSIC
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          batteryPercent: LOW_BATTERY_THRESHOLD_PERCENT - 1,
          isCharging: false,
          mediaPlaying: true,
          userIdleMs: 500_000,
        })
      ).state
    ).toBe("LOW_BATTERY");

    // Charging suppresses LOW_BATTERY and falls through to MUSIC
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          batteryPercent: 12,
          isCharging: true,
          mediaPlaying: true,
        })
      ).state
    ).toBe("MUSIC");

    // 6. MUSIC overrides SLEEPY & CURIOUS
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          mediaPlaying: true,
          userIdleMs: SLEEPY_IDLE_THRESHOLD_MS + 10_000,
          cursorNearIsland: true,
        })
      ).state
    ).toBe("MUSIC");

    // 7. SLEEPY triggers when idle > 3 min, overriding CURIOUS
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          userIdleMs: SLEEPY_IDLE_THRESHOLD_MS + 1,
          cursorNearIsland: true,
        })
      ).state
    ).toBe("SLEEPY");

    // 8. CURIOUS triggers when cursor hovers near capsule
    expect(
      resolveCompanionState(
        CompanionSignalsSchema.parse({
          cursorNearIsland: true,
        })
      ).state
    ).toBe("CURIOUS");
  });

  it("emits stateChanged only on actual transitions and supports busy task ref-counting & fallback to IDLE", () => {
    const machine = new CompanionStateMachine();
    const listener = vi.fn();
    machine.onStateChanged(listener);

    expect(machine.getSnapshot().state).toBe("IDLE");

    // Update that keeps state IDLE should NOT emit
    machine.updateSignals({ cpuPercent: 25, memoryPercent: 40 });
    expect(listener).not.toHaveBeenCalled();

    // Begin 2 concurrent busy tasks -> BUSY (1 emission)
    machine.beginBusyTask();
    machine.beginBusyTask();
    expect(machine.getSnapshot().state).toBe("BUSY");
    expect(listener).toHaveBeenCalledTimes(1);

    // Fullscreen overrides BUSY -> PAUSED (2nd emission)
    machine.updateSignals({ isFullscreen: true });
    expect(machine.getSnapshot().state).toBe("PAUSED");
    expect(listener).toHaveBeenCalledTimes(2);

    // Exiting fullscreen returns to BUSY (3rd emission)
    machine.updateSignals({ isFullscreen: false });
    expect(machine.getSnapshot().state).toBe("BUSY");
    expect(listener).toHaveBeenCalledTimes(3);

    // Ending first task still stays BUSY (no emission)
    machine.endBusyTask();
    expect(machine.getSnapshot().state).toBe("BUSY");
    expect(listener).toHaveBeenCalledTimes(3);

    // Ending last task falls back cleanly to IDLE (4th emission)
    const finalSnap = machine.endBusyTask();
    expect(finalSnap.state).toBe("IDLE");
    expect(listener).toHaveBeenCalledTimes(4);
    expect(CompanionStateSnapshotSchema.safeParse(finalSnap).success).toBe(true);
  });

  it("rejects invalid signal payloads via zod schema validation", () => {
    expect(CompanionSignalPatchSchema.safeParse({ cpuPercent: 150 }).success).toBe(false);
    expect(CompanionSignalPatchSchema.safeParse({ unknownField: true }).success).toBe(false);
    expect(CompanionSignalPatchSchema.safeParse({ cursorNearIsland: true }).success).toBe(true);
  });
});
