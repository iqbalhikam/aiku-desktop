import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  appendWgcRecordingChunk,
  buildDxgiSourceFilterExpr,
  buildEncoderVideoArgs,
  buildObsFilterComplexArgs,
  buildObsOverlayExpr,
  captureNativeScreenSnapshot,
  computeObsZoomViewport,
  encodeStudioScenesBase64,
  finishWgcRecordingFile,
  getNativeScreenRecordStatus,
  getScreenRecordCapabilities,
  listSavedRecordings,
  pauseNativeScreenRecord,
  resolveSafeRecordingFile,
  resumeNativeScreenRecord,
  runSavedRecordingAction,
  sanitizeCaptureRegion,
  selectStudioScene,
  setStudioPreviewWindow,
  startNativeScreenRecord,
  startWgcRecordingFile,
  stopNativeScreenRecord,
  toggleNativeScreenRecordZoom,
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
    expect(typeof caps.ddagrabAvailable).toBe("boolean");
    expect(typeof caps.nativeEngineAvailable).toBe("boolean");
    expect(typeof caps.systemAudioAvailable).toBe("boolean");
    expect(typeof caps.bestEncoder.id).toBe("string");
    expect(Array.isArray(caps.videoDevices)).toBe(true);
    expect(Array.isArray(caps.displays)).toBe(true);
    if (process.platform === "win32") {
      expect(caps.nativeEngineAvailable).toBe(true);
    }
  });

  it("supports PNG snips in library listing and rejects GIF conversion on still PNG files", async () => {
    const dir = makeTempRecordingsDir();
    const snipPath = resolveSafeRecordingFile("aiku-snip-2026-12-01.png", dir);
    fs.writeFileSync(snipPath, Buffer.alloc(1536, 7));

    const list = await listSavedRecordings(dir);
    expect(list[0]?.fileName).toBe("aiku-snip-2026-12-01.png");
    expect(list[0]?.format).toBe("PNG");

    await expect(
      runSavedRecordingAction({ fileName: "aiku-snip-2026-12-01.png", action: "to_gif" }, dir)
    ).rejects.toThrow(/PNG/i);
  });

  it("records smooth 60 FPS MP4 with Pause/Resume and captures rectangular Snip PNG on Windows", async () => {
    if (process.platform !== "win32") return;

    const dir = makeTempRecordingsDir();
    const snap = await captureNativeScreenSnapshot(
      {
        targetMode: "region",
        region: { x: 40, y: 40, width: 320, height: 240 },
        drawMouse: false,
      },
      dir
    );
    expect(snap.ok).toBe(true);
    expect(snap.sizeBytes).toBeGreaterThan(512);
    expect(fs.existsSync(snap.filePath)).toBe(true);

    const started = await startNativeScreenRecord(
      {
        fps: 60,
        height: 0,
        bitrate: 12_000_000,
        audioMode: "both",
        targetMode: "region",
        zoomMode: "hotkey",
        zoomScale: 2.0,
        zoomSpeed: "balanced",
        region: { x: 0, y: 0, width: 640, height: 360 },
        drawMouse: true,
        format: "mp4",
      },
      dir
    );
    expect(started.recording).toBe(true);
    expect(started.captureBackend).toBe("wgc-mf");
    expect(started.isHardware).toBe(true);

    await new Promise((r) => setTimeout(r, 350));
    const zoomedIn = await toggleNativeScreenRecordZoom({ active: true });
    expect(zoomedIn.ok).toBe(true);
    expect(zoomedIn.zoomActive).toBe(true);
    expect(zoomedIn.zoomScale).toBe(2.0);

    await new Promise((r) => setTimeout(r, 450));
    const zoomedOut = await toggleNativeScreenRecordZoom({ active: false });
    expect(zoomedOut.zoomActive).toBe(false);

    const paused = await pauseNativeScreenRecord();
    expect(paused.paused).toBe(true);

    await new Promise((r) => setTimeout(r, 250));
    const resumed = await resumeNativeScreenRecord();
    expect(resumed.recording).toBe(true);
    expect(resumed.paused).toBe(false);

    await new Promise((r) => setTimeout(r, 500));
    const stopped = await stopNativeScreenRecord();
    expect(stopped.saved).toBe(true);
    expect(stopped.sizeBytes).toBeGreaterThan(4096);
    expect(fs.existsSync(stopped.filePath)).toBe(true);
  }, 20_000);

  it("computes OBS Zoom-to-Mouse safezone deadzone and edge clamping cleanly", () => {
    const center = computeObsZoomViewport({
      srcWidth: 1920,
      srcHeight: 1080,
      cursorX: 960,
      cursorY: 540,
      zoomScale: 2.0,
    });
    expect(center.viewWidth).toBe(960);
    expect(center.viewHeight).toBe(540);
    expect(center.viewLeft).toBe(480);
    expect(center.viewTop).toBe(270);

    // Small cursor motion inside 13% deadzone keeps camera steady (zero shake)
    const steady = computeObsZoomViewport({
      srcWidth: 1920,
      srcHeight: 1080,
      cursorX: 990,
      cursorY: 555,
      zoomScale: 2.0,
      prevCamX: 960,
      prevCamY: 540,
      deadzoneRatio: 0.13,
    });
    expect(steady.camX).toBe(960);
    expect(steady.camY).toBe(540);

    // Cursor at extreme bottom-right corner clamps viewport cleanly inside screen bounds
    const corner = computeObsZoomViewport({
      srcWidth: 1920,
      srcHeight: 1080,
      cursorX: 1918,
      cursorY: 1078,
      zoomScale: 2.0,
    });
    expect(corner.viewLeft).toBe(960);
    expect(corner.viewTop).toBe(540);
  });

  it("builds DXGI Desktop Duplication (ddagrab) filter chain for full display and custom region", () => {
    const fullExpr = buildDxgiSourceFilterExpr({ displayIndex: 0, fps: 60, drawMouse: true });
    expect(fullExpr).toContain("ddagrab=output_idx=0:framerate=60:draw_mouse=1");
    expect(fullExpr).toContain("hwdownload,format=bgra");

    const regExpr = buildDxgiSourceFilterExpr({
      displayIndex: 1,
      fps: 30,
      drawMouse: false,
      region: { x: 100, y: 80, width: 1280, height: 720 },
    });
    expect(regExpr).toContain("output_idx=1");
    expect(regExpr).toContain("offset_x=100:offset_y=80:video_size=1280x720");

    const dxgiGraph = buildObsFilterComplexArgs({
      encoderId: "h264_nvenc",
      vfBase: "scale=-2:1080:flags=fast_bilinear",
      dxgiSourceExpr: fullExpr,
      hasWebcam: true,
      webcamInputIndex: 0,
      webcamPosition: "br",
      webcamScale: 0.22,
      micInputIndex: 1,
      micGain: 1.0,
      voiceClarity: true,
      desktopInputIndex: null,
      desktopGain: 1.0,
    });
    expect(dxgiGraph.filterComplex).toContain("ddagrab=output_idx=0");
    expect(dxgiGraph.filterComplex).toContain("[0:v]scale=");
    expect(dxgiGraph.filterComplex).toContain("[1:a]");
  });

  it("streams WGC GPU chunks directly to disk and finalizes MP4 atomically", async () => {
    const dir = makeTempRecordingsDir();
    const started = await startWgcRecordingFile(
      {
        format: "mp4",
        mimeType: "video/mp4;codecs=avc1",
        fps: 60,
      },
      dir
    );
    expect(started.sessionId).toMatch(/^wgc_/);

    const payload = Buffer.alloc(1024, 0x42).toString("base64");
    const appRes = await appendWgcRecordingChunk({
      sessionId: started.sessionId,
      chunkBase64: payload,
    });
    expect(appRes.bytesWritten).toBe(1024);

    const done = await finishWgcRecordingFile({
      sessionId: started.sessionId,
      durationMs: 2500,
    });
    expect(done.saved).toBe(true);
    expect(done.sizeBytes).toBe(1024);
    expect(done.fileName.endsWith(".mp4")).toBe(true);
  });

  it("builds OBS Studio multi-source filter_complex with Webcam PiP overlay, Watermark, CQP, and Dual-Track Audio Mixer", () => {
    expect(buildObsOverlayExpr("tl", 20)).toBe("20:20");
    expect(buildObsOverlayExpr("tr", 20)).toBe("W-w-20:20");
    expect(buildObsOverlayExpr("bl", 20)).toBe("20:H-h-20");
    expect(buildObsOverlayExpr("br", 20)).toBe("W-w-20:H-h-20");

    const nvencCqp = buildEncoderVideoArgs("h264_nvenc", "scale=-2:1080:flags=fast_bilinear", 6_000_000, "cqp", 20);
    expect(nvencCqp).toContain("-cq");
    expect(nvencCqp).toContain("20");

    const amfCqp = buildEncoderVideoArgs("h264_amf", "scale=-2:1080:flags=fast_bilinear", 6_000_000, "cqp", 21);
    expect(amfCqp).toContain("cqp");
    expect(amfCqp).toContain("21");

    const cpuCrf = buildEncoderVideoArgs("libx264", "scale=-2:720:flags=fast_bilinear", 3_000_000, "cqp", 24);
    expect(cpuCrf).toContain("-crf");
    expect(cpuCrf).toContain("24");

    const obsGraph = buildObsFilterComplexArgs({
      encoderId: "h264_amf",
      vfBase: "scale=-2:1080:flags=fast_bilinear",
      hasWebcam: true,
      webcamInputIndex: 1,
      webcamPosition: "br",
      webcamScale: 0.22,
      micInputIndex: 2,
      micGain: 1.25,
      voiceClarity: true,
      desktopInputIndex: 3,
      desktopGain: 0.8,
      watermarkText: "@aiku Studio",
    });

    expect(obsGraph.mapVideo).toBe("[vout]");
    expect(obsGraph.mapAudio).toBe("[aout]");
    expect(obsGraph.filterComplex).toContain("[1:v]scale=");
    expect(obsGraph.filterComplex).toContain("overlay=W-w-24:H-h-24");
    expect(obsGraph.filterComplex).toContain("drawtext=text='@aiku Studio'");
    expect(obsGraph.filterComplex).toContain("format=nv12");
    expect(obsGraph.filterComplex).toContain("volume=1.25");
    expect(obsGraph.filterComplex).toContain("volume=0.80");
    expect(obsGraph.filterComplex).toContain("amix=inputs=2");
  });

  it("serializes Multi-Scene Studio specs and switches scenes & preview capture visibility live mid-recording", async () => {
    const scenes = [
      {
        id: "scene-full",
        name: "Layar Penuh",
        targetMode: "desktop" as const,
        displayIndex: 0,
        zoomMode: "off" as const,
      },
      {
        id: "scene-box",
        name: "Area Kotak",
        targetMode: "region" as const,
        x: 60,
        y: 60,
        width: 640,
        height: 360,
        zoomMode: "off" as const,
      },
      {
        id: "scene-zoom",
        name: "Fokus Zoom",
        targetMode: "desktop" as const,
        displayIndex: 0,
        zoomMode: "auto" as const,
        zoomScale: 2.2,
        zoomSpeed: "balanced" as const,
      },
    ];

    const b64 = encodeStudioScenesBase64(scenes);
    const decoded = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as Array<{ id: string; width: number }>;
    expect(decoded.map((s) => s.id)).toEqual(["scene-full", "scene-box", "scene-zoom"]);
    expect(decoded[1]?.width).toBe(640);

    const idlePv = await setStudioPreviewWindow({
      showInRecord: true,
      activeSceneId: "scene-full",
      scenes,
    });
    expect(idlePv.ok).toBe(true);
    expect(idlePv.showInRecord).toBe(true);
    expect(idlePv.previewOpen).toBe(false);

    if (process.platform !== "win32") return;

    const dir = makeTempRecordingsDir();
    const started = await startNativeScreenRecord(
      {
        fps: 60,
        height: 720,
        bitrate: 10_000_000,
        audioMode: "none",
        targetMode: "desktop",
        activeSceneId: "scene-full",
        openPreview: false,
        showPreviewInRecord: false,
        scenes,
        format: "mp4",
      },
      dir
    );
    expect(started.recording).toBe(true);
    expect(started.activeSceneId).toBe("scene-full");
    expect(started.showPreviewInRecord).toBe(false);

    await new Promise((r) => setTimeout(r, 300));
    const sw1 = await selectStudioScene({ sceneId: "scene-box", scenes });
    expect(sw1.ok).toBe(true);
    expect(sw1.activeSceneId).toBe("scene-box");

    await new Promise((r) => setTimeout(r, 350));
    const sw2 = await selectStudioScene({ sceneId: "scene-zoom", scenes });
    expect(sw2.activeSceneId).toBe("scene-zoom");

    const visToggle = await setStudioPreviewWindow({ showInRecord: true });
    expect(visToggle.showInRecord).toBe(true);

    await new Promise((r) => setTimeout(r, 350));
    const st = await getNativeScreenRecordStatus();
    expect(st.active).toBe(true);
    expect(st.activeSceneId).toBe("scene-zoom");
    expect(st.showPreviewInRecord).toBe(true);

    const stopped = await stopNativeScreenRecord();
    expect(stopped.saved).toBe(true);
    expect(stopped.sizeBytes).toBeGreaterThan(4096);
    expect(fs.existsSync(stopped.filePath)).toBe(true);
  }, 25_000);
});
