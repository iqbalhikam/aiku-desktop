import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildEncoderVideoArgs,
  getNativeScreenRecordStatus,
  getScreenRecordCapabilities,
  listSavedRecordings,
  resolveSafeRecordingFile,
  runSavedRecordingAction,
  sanitizeCaptureRegion,
} from "../src/modules/ledge-system/power-tools.js";

describe("Screen Recorder Studio Pro Engine", () => {
  const tempDirs: string[] = [];

  function makeTempRecordingsDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aiku-sr-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const d = tempDirs.pop();
      if (d && fs.existsSync(d)) {
        fs.rmSync(d, { recursive: true, force: true });
      }
    }
  });

  it("sanitizes custom capture regions to even H.264 dimensions and safe bounds", () => {
    const r1 = sanitizeCaptureRegion({ x: -25, y: -10, width: 855, height: 481 });
    expect(r1).toEqual({ x: 0, y: 0, width: 854, height: 480 });

    const r2 = sanitizeCaptureRegion({ x: 100, y: 50, width: 12, height: 19 });
    expect(r2.width).toBe(64);
    expect(r2.height).toBe(64);
  });

  it("builds low-latency GPU hardware encoder arguments for AMF, NVENC, QSV, and CPU fallback", () => {
    const amf = buildEncoderVideoArgs("h264_amf", "scale=-2:1080:flags=fast_bilinear", 6_000_000);
    expect(amf).toContain("h264_amf");
    expect(amf).toContain("lowlatency");
    expect(amf.join(" ")).toContain("format=nv12");

    const nvenc = buildEncoderVideoArgs("h264_nvenc", "scale=-2:1080:flags=fast_bilinear", 8_000_000);
    expect(nvenc).toContain("h264_nvenc");
    expect(nvenc).toContain("ull");
    expect(nvenc.join(" ")).toContain("format=yuv420p");

    const cpu = buildEncoderVideoArgs("libx264", "scale=-2:720:flags=fast_bilinear", 3_000_000);
    expect(cpu).toContain("libx264");
    expect(cpu).toContain("ultrafast");
    expect(cpu).toContain("zerolatency");
  });

  it("enforces strict path confinement and extension whitelist on recording library files", () => {
    const dir = makeTempRecordingsDir();
    const okPath = resolveSafeRecordingFile("aiku-rec-2026-11-29.mp4", dir);
    expect(path.dirname(okPath)).toBe(path.resolve(dir));

    expect(() => resolveSafeRecordingFile("../secret.mp4", dir)).toThrow();
    expect(() => resolveSafeRecordingFile("sub/clip.mp4", dir)).toThrow();
    expect(() => resolveSafeRecordingFile(".staging.mp4", dir)).toThrow();
    expect(() => resolveSafeRecordingFile("payload.exe", dir)).toThrow();
  });

  it("lists saved recordings sorted newest-first, ignores staging/empty files, and deletes safely", async () => {
    const dir = makeTempRecordingsDir();
    fs.mkdirSync(path.join(dir, ".staging"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".staging", "part_001.mkv"), Buffer.alloc(1024));
    fs.writeFileSync(path.join(dir, "empty.mp4"), Buffer.alloc(0));

    const older = path.join(dir, "clip-old.mp4");
    const newer = path.join(dir, "clip-new.gif");
    fs.writeFileSync(older, Buffer.alloc(2048, 1));
    fs.writeFileSync(newer, Buffer.alloc(4096, 2));

    const now = Date.now();
    fs.utimesSync(older, (now - 10_000) / 1000, (now - 10_000) / 1000);
    fs.utimesSync(newer, now / 1000, now / 1000);

    const list = await listSavedRecordings(dir);
    expect(list.map((x) => x.fileName)).toEqual(["clip-new.gif", "clip-old.mp4"]);
    expect(list[0]?.format).toBe("GIF");

    const gifNoop = await runSavedRecordingAction({ fileName: "clip-new.gif", action: "to_gif" }, dir);
    expect(gifNoop.ok).toBe(true);
    expect(gifNoop.gifFileName).toBe("clip-new.gif");

    const delRes = await runSavedRecordingAction({ fileName: "clip-old.mp4", action: "delete" }, dir);
    expect(delRes.ok).toBe(true);
    expect(fs.existsSync(older)).toBe(false);
  });

  it("returns clean idle recording status and probes host encoder capabilities", async () => {
    const idle = await getNativeScreenRecordStatus();
    expect(idle.active).toBe(false);
    expect(idle.recording).toBe(false);
    expect(idle.paused).toBe(false);

    const caps = await getScreenRecordCapabilities();
    expect(typeof caps.ffmpegAvailable).toBe("boolean");
    expect(typeof caps.bestEncoder.id).toBe("string");
  });
});
