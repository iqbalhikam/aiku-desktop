import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcCs = path.join(rootDir, "src", "native", "aiku-snip-engine.cs");
const outDir = path.join(rootDir, "dist", "native");
const outExe = path.join(outDir, "aiku-snip-engine.exe");

if (process.platform !== "win32") {
  console.log("[build-snip-engine] Non-Windows platform detected, skipping native Win32/WGC build.");
  process.exit(0);
}

if (!fs.existsSync(srcCs)) {
  console.error(`[build-snip-engine] Source file missing: ${srcCs}`);
  process.exit(1);
}

const fwDir = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319";
const cscPath = path.join(fwDir, "csc.exe");
if (!fs.existsSync(cscPath)) {
  console.warn("[build-snip-engine] Windows Framework64 csc.exe not found, skipping prebuild.");
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });

const winMdDir = "C:\\Windows\\System32\\WinMetadata";
const refs = [
  "System.dll",
  "System.Core.dll",
  "System.Drawing.dll",
  "System.Windows.Forms.dll",
  "System.Runtime.Serialization.dll",
  "System.Xml.dll",
  path.join(fwDir, "System.Runtime.dll"),
  path.join(fwDir, "System.Runtime.WindowsRuntime.dll"),
  path.join(fwDir, "System.Runtime.InteropServices.WindowsRuntime.dll"),
  path.join(winMdDir, "Windows.Foundation.winmd"),
  path.join(winMdDir, "Windows.Graphics.winmd"),
];

for (const r of refs) {
  if (r.includes("\\") && !fs.existsSync(r)) {
    console.warn(`[build-snip-engine] Optional WinRT reference missing (${r}), skipping prebuild.`);
    process.exit(0);
  }
}

const args = [
  "/nologo",
  "/unsafe",
  "/optimize+",
  "/platform:x64",
  "/target:exe",
  ...refs.map((r) => `/r:${r}`),
  `/out:${outExe}`,
  srcCs,
];

const res = spawnSync(cscPath, args, { encoding: "utf8", windowsHide: true });
if (res.status !== 0) {
  console.error("[build-snip-engine] Compilation failed:\n" + (res.stdout || "") + "\n" + (res.stderr || ""));
  process.exit(res.status || 1);
}

console.log(`[build-snip-engine] Built native WGC/MF engine -> ${outExe}`);
