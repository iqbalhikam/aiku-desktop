#!/usr/bin/env node
/**
 * aiKu Frontend Modular HTML Assembler
 * Compiles desktop/ui/index.template.html + desktop/ui/partials/*.html -> desktop/ui/index.html
 * Zero external dependencies, deterministic, and compatible with Tauri v2 frontendDist.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const uiDir = path.join(rootDir, "desktop", "ui");
const partialsDir = path.join(uiDir, "partials");
const templatePath = path.join(uiDir, "index.template.html");
const outputPath = path.join(uiDir, "index.html");

const PARTIAL_PATTERN = /^([ \t]*)<!--\s*@partial:([a-zA-Z0-9_-]+)\s*-->[ \t]*$/gm;

export function buildUiHtml() {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template not found: ${templatePath}`);
  }

  const template = fs.readFileSync(templatePath, "utf8");
  const included = [];

  const compiled = template.replace(PARTIAL_PATTERN, (_match, _indent, name) => {
    const partialFile = path.join(partialsDir, `${name}.html`);
    if (!fs.existsSync(partialFile)) {
      throw new Error(`Missing UI partial "${name}": expected ${partialFile}`);
    }
    included.push(name);
    return fs.readFileSync(partialFile, "utf8").replace(/\r?\n$/, "");
  });

  if (/<!--\s*@partial:/.test(compiled)) {
    throw new Error("Unresolved @partial marker detected in compiled index.html");
  }

  const headerComment =
    "<!-- GENERATED FILE: Edit desktop/ui/index.template.html & desktop/ui/partials/*.html, then run `npm run build:ui` -->\n";
  const finalHtml = compiled.startsWith("<!doctype")
    ? compiled.replace("<!doctype html>", `<!doctype html>\n${headerComment.trimEnd()}`)
    : `${headerComment}${compiled}`;

  fs.writeFileSync(outputPath, finalHtml, "utf8");
  return { outputPath, partialsCount: included.length, partials: included };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = buildUiHtml();
  console.log(
    `[build-ui] Assembled desktop/ui/index.html from ${result.partialsCount} partials (${result.partials.join(", ")})`
  );
}
