import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import AdmZip from "adm-zip";
import { degrees, PDFArray, PDFDocument, PDFName, PDFRawStream, rgb, StandardFonts } from "pdf-lib";

const requireCjs = createRequire(import.meta.url);

export type DocForgeAction =
  | "merge"
  | "split"
  | "compress"
  | "rotate"
  | "watermark"
  | "page_numbers"
  | "remove_pages"
  | "jpg_to_pdf"
  | "word_to_pdf"
  | "ppt_to_pdf"
  | "excel_to_pdf"
  | "html_to_pdf"
  | "pdf_to_jpg"
  | "pdf_to_word"
  | "pdf_to_ppt"
  | "pdf_to_excel"
  | "pdf_to_pdfa";

export interface DocForgeInputFile {
  name: string;
  base64: string;
}

export interface DocForgeRequest {
  action: DocForgeAction;
  files: DocForgeInputFile[];
  rangeSpec?: string;
  angle?: 90 | 180 | 270;
  watermarkText?: string;
  pageOrientation?: "auto" | "portrait" | "landscape";
  htmlContent?: string;
}

export interface DocForgeResult {
  fileBase64: string;
  fileName: string;
  mimeType: string;
  summary: string;
  pageCount?: number;
  originalBytes?: number;
  outputBytes: number;
}

function stripDataUrl(raw: string): Buffer {
  const cleaned = raw.replace(/^data:[^;]+;base64,/i, "").trim();
  return Buffer.from(cleaned, "base64");
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizePdfWinAnsi(text: string): string {
  // Standard Helvetica / WinAnsi encoding only supports Latin-1 range cleanly
  return String(text || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF\n\t]/g, " ");
}

function baseStem(fileName: string, fallback = "dokumen"): string {
  const clean = path.basename(fileName || fallback).replace(/\.[^.]+$/, "").trim();
  return clean.replace(/[^a-zA-Z0-9._ -]/g, "_") || fallback;
}

export function parsePageRangeSpec(spec: string, maxPages: number): number[] {
  const indices: number[] = [];
  const seen = new Set<number>();
  const parts = String(spec || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(maxPages, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(maxPages, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else if (/^\d+$/.test(part)) {
      const p = Math.max(1, Math.min(maxPages, Number(part)));
      if (!seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    }
  }
  return indices;
}

function runProcessSafe(
  bin: string,
  args: string[],
  timeoutMs = 30_000
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      resolve({ ok, stdout: stdout.trim(), stderr: stderr.trim() });
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      finish(false);
    }, timeoutMs);

    child.stdout?.on("data", (d: Buffer) => {
      stdout += d.toString("utf8");
    });
    child.stderr?.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      stderr = err.message;
      finish(false);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      finish(code === 0);
    });
  });
}

function resolveChromiumHeadlessBinary(): string | null {
  if (process.platform !== "win32") return null;
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ];
  for (const p of candidates) {
    if (fsSync.existsSync(p)) return p;
  }
  return null;
}

async function renderTextLinesToPdfBuffer(
  pages: Array<{ title?: string; lines: string[] }>,
  landscape = false
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageW = landscape ? 842 : 595;
  const pageH = landscape ? 595 : 842;
  const marginX = 44;
  const marginTop = 48;
  const marginBottom = 44;
  const lineH = 15;
  const maxChars = landscape ? 115 : 82;

  const wrapLine = (text: string): string[] => {
    const clean = sanitizePdfWinAnsi(text);
    if (clean.length <= maxChars) return [clean];
    const out: string[] = [];
    let rest = clean;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(" ", maxChars);
      if (cut < Math.floor(maxChars * 0.45)) cut = maxChars;
      out.push(rest.slice(0, cut).trimEnd());
      rest = rest.slice(cut).trimStart();
    }
    if (rest) out.push(rest);
    return out;
  };

  for (const section of pages.length > 0 ? pages : [{ lines: ["(Dokumen kosong)"] }]) {
    let page = doc.addPage([pageW, pageH]);
    let y = pageH - marginTop;

    if (section.title) {
      page.drawText(sanitizePdfWinAnsi(section.title).slice(0, 95), {
        x: marginX,
        y,
        size: 14,
        font: fontBold,
        color: rgb(0.1, 0.1, 0.14),
      });
      y -= 24;
    }

    for (const rawLine of section.lines) {
      for (const line of wrapLine(rawLine)) {
        if (y < marginBottom) {
          page = doc.addPage([pageW, pageH]);
          y = pageH - marginTop;
        }
        if (line.trim().length > 0) {
          page.drawText(line, {
            x: marginX,
            y,
            size: 10.5,
            font,
            color: rgb(0.12, 0.12, 0.15),
          });
        }
        y -= lineH;
      }
    }
  }

  return Buffer.from(await doc.save());
}

let headlessBrowserTimedOut = false;

function hasInstalledOfficeBinary(kind: "word" | "ppt" | "excel"): boolean {
  if (process.platform !== "win32") return false;
  const exe = kind === "word" ? "WINWORD.EXE" : kind === "ppt" ? "POWERPNT.EXE" : "EXCEL.EXE";
  const roots = [
    "C:\\Program Files\\Microsoft Office\\root\\Office16",
    "C:\\Program Files (x86)\\Microsoft Office\\root\\Office16",
    "C:\\Program Files\\Microsoft Office\\Office16",
    "C:\\Program Files (x86)\\Microsoft Office\\Office16",
  ];
  return roots.some((dir) => fsSync.existsSync(path.join(dir, exe)));
}

async function renderHtmlToPdfBuffer(
  htmlContent: string,
  fallbackSections: Array<{ title?: string; lines: string[] }>,
  landscape = false
): Promise<Buffer> {
  const browserBin = headlessBrowserTimedOut ? null : resolveChromiumHeadlessBinary();
  if (browserBin) {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aiku-docforge-html-"));
    const htmlPath = path.join(tmpDir, "input.html");
    const pdfPath = path.join(tmpDir, "output.pdf");
    const profileDir = path.join(tmpDir, "profile");
    try {
      await fs.writeFile(htmlPath, htmlContent, "utf8");
      const fileUrl = `file:///${htmlPath.replace(/\\/g, "/")}`;
      const started = Date.now();
      const res = await runProcessSafe(
        browserBin,
        [
          "--headless=new",
          "--no-sandbox",
          "--disable-gpu",
          "--disable-crash-reporter",
          "--no-first-run",
          "--no-default-browser-check",
          "--disable-extensions",
          "--no-pdf-header-footer",
          `--user-data-dir=${profileDir}`,
          `--print-to-pdf=${pdfPath}`,
          fileUrl,
        ],
        5_500
      );
      if (res.ok && fsSync.existsSync(pdfPath)) {
        const bytes = await fs.readFile(pdfPath);
        if (bytes.length > 256) return bytes;
      } else if (Date.now() - started >= 5_000) {
        headlessBrowserTimedOut = true;
      }
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
  return renderTextLinesToPdfBuffer(fallbackSections, landscape);
}

async function tryWindowsOfficeComToPdf(
  inputPath: string,
  outputPdfPath: string,
  kind: "word" | "ppt" | "excel"
): Promise<boolean> {
  if (!hasInstalledOfficeBinary(kind)) return false;
  const escIn = inputPath.replace(/'/g, "''");
  const escOut = outputPdfPath.replace(/'/g, "''");

  const psScript =
    kind === "word"
      ? `
$ErrorActionPreference='Stop'
$app = New-Object -ComObject Word.Application
$app.Visible = $false
try {
  $doc = $app.Documents.Open('${escIn}', $false, $true)
  $doc.ExportAsFixedFormat('${escOut}', 17)
  $doc.Close($false)
} finally { $app.Quit() }
`
      : kind === "ppt"
        ? `
$ErrorActionPreference='Stop'
$app = New-Object -ComObject PowerPoint.Application
try {
  $pres = $app.Presentations.Open('${escIn}', $true, $false, $false)
  $pres.SaveAs('${escOut}', 32)
  $pres.Close()
} finally { $app.Quit() }
`
        : `
$ErrorActionPreference='Stop'
$app = New-Object -ComObject Excel.Application
$app.Visible = $false
$app.DisplayAlerts = $false
try {
  $wb = $app.Workbooks.Open('${escIn}', $null, $true)
  $wb.ExportAsFixedFormat(0, '${escOut}')
  $wb.Close($false)
} finally { $app.Quit() }
`;

  const res = await runProcessSafe(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", psScript],
    20_000
  );
  return res.ok && fsSync.existsSync(outputPdfPath) && fsSync.statSync(outputPdfPath).size > 256;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

function extractParagraphsFromDocxBuffer(buf: Buffer): string[] {
  try {
    const zip = new AdmZip(buf);
    const entry = zip.getEntry("word/document.xml");
    if (!entry) return [];
    const xml = entry.getData().toString("utf8");
    const paragraphs: string[] = [];
    const pMatches = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
    for (const pXml of pMatches) {
      const texts: string[] = [];
      const tRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
      let m: RegExpExecArray | null = null;
      while ((m = tRegex.exec(pXml)) !== null) {
        texts.push(decodeXmlEntities(m[1] ?? ""));
      }
      const line = texts.join("").trim();
      if (line) paragraphs.push(line);
    }
    return paragraphs;
  } catch {
    return [];
  }
}

function extractSlidesFromPptxBuffer(buf: Buffer): Array<{ title: string; lines: string[] }> {
  try {
    const zip = new AdmZip(buf);
    const slideEntries = zip
      .getEntries()
      .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.entryName))
      .sort((a, b) => {
        const na = Number(a.entryName.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.entryName.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });

    return slideEntries.map((entry, idx) => {
      const xml = entry.getData().toString("utf8");
      const lines: string[] = [];
      const pMatches = xml.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) ?? [];
      for (const pXml of pMatches) {
        const texts: string[] = [];
        const tRegex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
        let m: RegExpExecArray | null = null;
        while ((m = tRegex.exec(pXml)) !== null) {
          texts.push(decodeXmlEntities(m[1] ?? ""));
        }
        const joined = texts.join("").trim();
        if (joined) lines.push(joined);
      }
      const title = lines[0] ?? `Slide ${idx + 1}`;
      return { title, lines: lines.slice(1) };
    });
  } catch {
    return [];
  }
}

function extractSheetsFromXlsxOrCsv(buf: Buffer, fileName: string): Array<{ name: string; rows: string[][] }> {
  if (/\.csv$/i.test(fileName)) {
    const text = buf.toString("utf8");
    const rows = text
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "").trim()));
    return [{ name: baseStem(fileName, "Sheet1"), rows }];
  }

  try {
    const zip = new AdmZip(buf);
    const sharedStrings: string[] = [];
    const ssEntry = zip.getEntry("xl/sharedStrings.xml");
    if (ssEntry) {
      const ssXml = ssEntry.getData().toString("utf8");
      const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) ?? [];
      for (const si of siMatches) {
        const parts: string[] = [];
        const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
        let m: RegExpExecArray | null = null;
        while ((m = tRegex.exec(si)) !== null) {
          parts.push(decodeXmlEntities(m[1] ?? ""));
        }
        sharedStrings.push(parts.join(""));
      }
    }

    const sheetEntries = zip
      .getEntries()
      .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.entryName))
      .sort((a, b) => a.entryName.localeCompare(b.entryName));

    return sheetEntries.map((entry, idx) => {
      const xml = entry.getData().toString("utf8");
      const rows: string[][] = [];
      const rowMatches = xml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? [];
      for (const rowXml of rowMatches.slice(0, 400)) {
        const cols: string[] = [];
        const cRegex = /<c([^>]*)>([\s\S]*?)<\/c>/g;
        let m: RegExpExecArray | null = null;
        while ((m = cRegex.exec(rowXml)) !== null) {
          const attrs = m[1] ?? "";
          const inner = m[2] ?? "";
          const isShared = /t="s"/.test(attrs);
          const inlineMatch = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
          const valMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          let val = "";
          if (inlineMatch?.[1]) {
            val = decodeXmlEntities(inlineMatch[1]);
          } else if (valMatch?.[1]) {
            const rawV = decodeXmlEntities(valMatch[1]);
            val = isShared ? (sharedStrings[Number(rawV)] ?? rawV) : rawV;
          }
          cols.push(val);
        }
        if (cols.some((c) => c.trim().length > 0)) {
          rows.push(cols);
        }
      }
      return { name: `Sheet ${idx + 1}`, rows };
    });
  } catch {
    return [];
  }
}

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  let out = "";
  for (let i = 0; i < padded.length; i += 2) {
    const code = parseInt(padded.slice(i, i + 2), 16);
    if (Number.isFinite(code) && code >= 9) out += String.fromCharCode(code);
  }
  return out;
}

function extractTextOperatorsFromStream(streamText: string): string {
  const lines: string[] = [];
  let currentLine = "";

  // Match PDF text tokens: (literal) Tj, <hex> Tj, [(...) -10 <hex>] TJ, and line breaks Td/TD/T*/ET
  const tokenRegex =
    /(\((?:\\.|[^\\)])*\)\s*Tj|<[0-9A-Fa-f\s]+>\s*Tj|\[[\s\S]*?\]\s*TJ|\bT\*|\bET\b|-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+T[dD])/g;
  let m: RegExpExecArray | null = null;

  while ((m = tokenRegex.exec(streamText)) !== null) {
    const tok = m[1] ?? "";
    if (tok === "T*" || tok === "ET" || /\bT[dD]$/.test(tok)) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
        currentLine = "";
      }
      continue;
    }
    if (tok.endsWith("Tj")) {
      if (tok.startsWith("(")) {
        const inner = tok.slice(1, tok.lastIndexOf(")"));
        currentLine += decodePdfLiteralString(inner);
      } else if (tok.startsWith("<")) {
        const inner = tok.slice(1, tok.lastIndexOf(">"));
        currentLine += decodePdfHexString(inner);
      }
    } else if (tok.endsWith("TJ")) {
      const innerArr = tok.slice(1, tok.lastIndexOf("]"));
      const subRegex = /\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>/g;
      let sm: RegExpExecArray | null = null;
      while ((sm = subRegex.exec(innerArr)) !== null) {
        const s = sm[0];
        if (s.startsWith("(")) {
          currentLine += decodePdfLiteralString(s.slice(1, -1));
        } else if (s.startsWith("<")) {
          currentLine += decodePdfHexString(s.slice(1, -1));
        }
      }
    }
  }
  if (currentLine.trim()) lines.push(currentLine.trim());
  return lines.join("\n").trim();
}

async function extractTextViaPdfLibStreams(pdfBuffer: Buffer): Promise<string[]> {
  const doc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
  const pagesOut: string[] = [];

  for (const page of doc.getPages()) {
    const contents = page.node.get(PDFName.of("Contents"));
    const streamRefs = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    let combined = "";

    for (const ref of streamRefs) {
      const obj = doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream)) continue;
      let rawBytes = Buffer.from(obj.contents);
      const filterObj = obj.dict.get(PDFName.of("Filter"));
      const filterStr = filterObj ? filterObj.toString() : "";
      if (filterStr.includes("FlateDecode")) {
        try {
          rawBytes = zlib.inflateSync(rawBytes);
        } catch {}
      }
      combined += `\n${rawBytes.toString("latin1")}`;
    }

    const extracted = extractTextOperatorsFromStream(combined);
    pagesOut.push(extracted || `(Halaman ${pagesOut.length + 1})`);
  }

  return pagesOut;
}

async function extractPdfPagesText(pdfBuffer: Buffer): Promise<string[]> {
  type PdfParseFn = (
    buf: Buffer,
    opts?: {
      pagerender?: (pageData: {
        getTextContent: () => Promise<{ items: Array<{ str?: string; transform?: number[] }> }>;
      }) => Promise<string>;
    }
  ) => Promise<{ text: string }>;
  const pdfParse = requireCjs("pdf-parse/lib/pdf-parse.js") as PdfParseFn;

  try {
    const pagesText: string[] = [];
    await pdfParse(pdfBuffer, {
      pagerender: async (pageData) => {
        const content = await pageData.getTextContent();
        let lastY: number | null = null;
        let pageStr = "";
        for (const item of content.items) {
          const str = item.str ?? "";
          const y = Array.isArray(item.transform) ? Math.round(item.transform[5] ?? 0) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
            pageStr += "\n";
          } else if (pageStr && !pageStr.endsWith(" ") && !pageStr.endsWith("\n")) {
            pageStr += " ";
          }
          pageStr += str;
          if (y !== null) lastY = y;
        }
        pagesText.push(pageStr.trim());
        return pageStr;
      },
    });
    if (pagesText.some((p) => p.length > 0)) return pagesText;
  } catch {
    // Fallback deterministik langsung ke content stream pdf-lib + zlib
  }

  return extractTextViaPdfLibStreams(pdfBuffer);
}

export function buildDocxFromPages(pagesText: string[]): Buffer {
  const zip = new AdmZip();

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const bodyParts: string[] = [];
  pagesText.forEach((pageText, pIdx) => {
    const lines = pageText.split(/\r?\n/);
    for (const line of lines) {
      bodyParts.push(
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
      );
    }
    if (pIdx < pagesText.length - 1) {
      bodyParts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join("\n    ")}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

  zip.addFile("[Content_Types].xml", Buffer.from(contentTypes, "utf8"));
  zip.addFile("_rels/.rels", Buffer.from(rootRels, "utf8"));
  zip.addFile("word/document.xml", Buffer.from(documentXml, "utf8"));
  return zip.toBuffer();
}

export function buildPptxFromPages(pagesText: string[]): Buffer {
  const zip = new AdmZip();
  const count = Math.max(1, pagesText.length);

  const slideOverrides: string[] = [];
  const presRels: string[] = [];
  const sldIdLst: string[] = [];

  for (let i = 1; i <= count; i++) {
    slideOverrides.push(
      `  <Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    );
    presRels.push(
      `  <Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i}.xml"/>`
    );
    sldIdLst.push(`    <p:sldId id="${255 + i}" r:id="rId${i}"/>`);

    const raw = (pagesText[i - 1] ?? "").trim();
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const title = lines[0] ?? `Halaman ${i}`;
    const bodyLines = lines.slice(1, 24);
    const bodyParas = (bodyLines.length > 0 ? bodyLines : [raw || `(Halaman ${i})`])
      .map(
        (l) =>
          `<a:p><a:r><a:rPr lang="id-ID" sz="1400"/><a:t>${escapeXml(l.slice(0, 240))}</a:t></a:r></a:p>`
      )
      .join("");

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="274638"/><a:ext cx="11277600" cy="914400"/></a:xfrm></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="id-ID" sz="2400" b="1"/><a:t>${escapeXml(title.slice(0, 120))}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="1371600"/><a:ext cx="11277600" cy="5029200"/></a:xfrm></p:spPr>
        <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${bodyParas}</p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;

    zip.addFile(`ppt/slides/slide${i}.xml`, Buffer.from(slideXml, "utf8"));
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
${slideOverrides.join("\n")}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const presRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${presRels.join("\n")}
</Relationships>`;

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst>
${sldIdLst.join("\n")}
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;

  zip.addFile("[Content_Types].xml", Buffer.from(contentTypes, "utf8"));
  zip.addFile("_rels/.rels", Buffer.from(rootRels, "utf8"));
  zip.addFile("ppt/_rels/presentation.xml.rels", Buffer.from(presRelsXml, "utf8"));
  zip.addFile("ppt/presentation.xml", Buffer.from(presentationXml, "utf8"));
  return zip.toBuffer();
}

function excelColLetter(colIndex: number): string {
  let n = colIndex + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function buildXlsxFromPages(pagesText: string[]): Buffer {
  const zip = new AdmZip();
  const sheetsCount = Math.max(1, pagesText.length);
  const sheetOverrides: string[] = [];
  const wbSheets: string[] = [];
  const wbRels: string[] = [];

  for (let i = 1; i <= sheetsCount; i++) {
    sheetOverrides.push(
      `  <Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    );
    wbSheets.push(`    <sheet name="Halaman ${i}" sheetId="${i}" r:id="rId${i}"/>`);
    wbRels.push(
      `  <Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`
    );

    const lines = (pagesText[i - 1] ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const rowXmls: string[] = [];
    lines.forEach((line, rIdx) => {
      const cells = line.split(/\t|\s{2,}|\s*\|\s*/).filter((c) => c.length > 0);
      const cols = cells.length > 0 ? cells : [line];
      const cellXmls = cols
        .map((val, cIdx) => {
          const ref = `${excelColLetter(cIdx)}${rIdx + 1}`;
          if (/^-?\d+(?:\.\d+)?$/.test(val.trim())) {
            return `<c r="${ref}"><v>${val.trim()}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join("");
      rowXmls.push(`<row r="${rIdx + 1}">${cellXmls}</row>`);
    });

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXmls.join("")}</sheetData>
</worksheet>`;
    zip.addFile(`xl/worksheets/sheet${i}.xml`, Buffer.from(sheetXml, "utf8"));
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheetOverrides.join("\n")}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${wbRels.join("\n")}
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
${wbSheets.join("\n")}
  </sheets>
</workbook>`;

  zip.addFile("[Content_Types].xml", Buffer.from(contentTypes, "utf8"));
  zip.addFile("_rels/.rels", Buffer.from(rootRels, "utf8"));
  zip.addFile("xl/_rels/workbook.xml.rels", Buffer.from(wbRelsXml, "utf8"));
  zip.addFile("xl/workbook.xml", Buffer.from(workbookXml, "utf8"));
  return zip.toBuffer();
}

async function renderPdfToJpgWithWinRt(pdfBuffer: Buffer, stem: string): Promise<DocForgeResult> {
  if (process.platform !== "win32") {
    throw new Error("PDF ke JPG membutuhkan Windows WinRT PDF Renderer.");
  }
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aiku-pdf2jpg-"));
  const inPdf = path.join(tmpDir, "source.pdf");
  const outDir = path.join(tmpDir, "pages");
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(inPdf, pdfBuffer);

  const escPdf = inPdf.replace(/'/g, "''");
  const escOutDir = outDir.replace(/'/g, "''");

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]

function Await($WinRtTask, $ResultType) {
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
  })[0]
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}
function AwaitAction($WinRtAction) {
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
  })[0]
  $netTask = $asTask.Invoke($null, @($WinRtAction))
  $netTask.Wait(-1) | Out-Null
}

$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('${escPdf}')) ([Windows.Storage.StorageFile])
$pdf = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$count = [int]$pdf.PageCount
for ($i = 0; $i -lt $count; $i++) {
  $page = $pdf.GetPage([uint32]$i)
  $mem = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $opts.DestinationWidth = [uint32]([Math]::Min(2200, [Math]::Max(900, [int]($page.Size.Width * 2))))
  AwaitAction ($page.RenderToStreamAsync($mem, $opts))
  $mem.Seek(0)
  $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($mem)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $sb = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $outName = ('page-' + ($i + 1).ToString('D3') + '.jpg')
  $outPath = Join-Path '${escOutDir}' $outName
  $null = New-Item -ItemType File -Path $outPath -Force
  $outFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($outPath)) ([Windows.Storage.StorageFile])
  $outStream = Await ($outFile.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
  $enc = Await ([Windows.Graphics.Imaging.BitmapEncoder]::CreateAsync([Windows.Graphics.Imaging.BitmapEncoder]::JpegEncoderId, $outStream)) ([Windows.Graphics.Imaging.BitmapEncoder])
  $enc.SetSoftwareBitmap($sb)
  AwaitAction ($enc.FlushAsync())
  $outStream.Dispose()
  $mem.Dispose()
  $page.Dispose()
}
Write-Output $count
`;

  try {
    const res = await runProcessSafe(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", psScript],
      45_000
    );
    const files = (await fs.readdir(outDir))
      .filter((f) => f.endsWith(".jpg"))
      .sort();

    if (!res.ok || files.length === 0) {
      throw new Error(`Gagal merender halaman PDF ke JPG: ${res.stderr || "WinRT PDF tidak tersedia"}`);
    }

    if (files.length === 1 && files[0]) {
      const jpgBuf = await fs.readFile(path.join(outDir, files[0]));
      return {
        fileBase64: jpgBuf.toString("base64"),
        fileName: `${stem}-page-1.jpg`,
        mimeType: "image/jpeg",
        summary: `1 halaman berhasil dikonversi ke JPG`,
        pageCount: 1,
        originalBytes: pdfBuffer.length,
        outputBytes: jpgBuf.length,
      };
    }

    const zip = new AdmZip();
    for (const f of files) {
      const buf = await fs.readFile(path.join(outDir, f));
      zip.addFile(f, buf);
    }
    const zipBuf = zip.toBuffer();
    return {
      fileBase64: zipBuf.toString("base64"),
      fileName: `${stem}-pages-jpg.zip`,
      mimeType: "application/zip",
      summary: `${files.length} halaman berhasil dikonversi ke arsip JPG (.zip)`,
      pageCount: files.length,
      originalBytes: pdfBuffer.length,
      outputBytes: zipBuf.length,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runDocForgePdf(req: DocForgeRequest): Promise<DocForgeResult> {
  const first = req.files[0];

  switch (req.action) {
    // -------------------------------------------------------------------------
    // ORGANIZE & EDIT PDF
    // -------------------------------------------------------------------------
    case "merge": {
      if (req.files.length < 2) {
        throw new Error("Pilih minimal 2 file PDF untuk digabungkan.");
      }
      const merged = await PDFDocument.create();
      let origBytes = 0;
      for (const f of req.files.slice(0, 25)) {
        const buf = stripDataUrl(f.base64);
        origBytes += buf.length;
        const src = await PDFDocument.load(buf, { ignoreEncryption: true });
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const out = Buffer.from(await merged.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first?.name ?? "merged", "merged")}-gabung.pdf`,
        mimeType: "application/pdf",
        summary: `${req.files.length} PDF digabung (${merged.getPageCount()} halaman)`,
        pageCount: merged.getPageCount(),
        originalBytes: origBytes,
        outputBytes: out.length,
      };
    }

    case "split": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const total = src.getPageCount();
      const indices = parsePageRangeSpec(req.rangeSpec || "1", total);
      if (indices.length === 0) {
        throw new Error(`Rentang halaman tidak valid (dokumen memiliki ${total} halaman, contoh: 1-3, 5).`);
      }
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, indices);
      copied.forEach((p) => outDoc.addPage(p));
      const out = Buffer.from(await outDoc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-potong.pdf`,
        mimeType: "application/pdf",
        summary: `${outDoc.getPageCount()} dari ${total} halaman berhasil diekstrak`,
        pageCount: outDoc.getPageCount(),
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "remove_pages": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const total = src.getPageCount();
      const toRemove = new Set(parsePageRangeSpec(req.rangeSpec || "", total));
      if (toRemove.size === 0) {
        throw new Error("Isi nomor halaman yang ingin dihapus (contoh: 2, 4-5).");
      }
      const keepIndices = src.getPageIndices().filter((idx) => !toRemove.has(idx));
      if (keepIndices.length === 0) {
        throw new Error("Tidak bisa menghapus seluruh halaman dokumen.");
      }
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, keepIndices);
      copied.forEach((p) => outDoc.addPage(p));
      const out = Buffer.from(await outDoc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-trimmed.pdf`,
        mimeType: "application/pdf",
        summary: `${toRemove.size} halaman dihapus (tersisa ${keepIndices.length} halaman)`,
        pageCount: keepIndices.length,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "compress": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const compact = await PDFDocument.create();
      const copied = await compact.copyPages(src, src.getPageIndices());
      copied.forEach((p) => compact.addPage(p));
      compact.setTitle(baseStem(first.name));
      compact.setProducer("aiKu DocForge PDF");
      const out = Buffer.from(await compact.save({ useObjectStreams: true, addDefaultPage: false }));
      const diffPct = buf.length > 0 ? Math.round((1 - out.length / buf.length) * 100) : 0;
      const pctText = diffPct > 0 ? `hemat ${diffPct}%` : "struktur dioptimalkan";
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-kompres.pdf`,
        mimeType: "application/pdf",
        summary: `PDF dikompres (${pctText})`,
        pageCount: compact.getPageCount(),
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "rotate": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const total = doc.getPageCount();
      const angle = req.angle ?? 90;
      const targetIndices = req.rangeSpec?.trim()
        ? parsePageRangeSpec(req.rangeSpec, total)
        : doc.getPageIndices();
      const pages = doc.getPages();
      for (const idx of targetIndices) {
        const p = pages[idx];
        if (!p) continue;
        const cur = p.getRotation().angle;
        p.setRotation(degrees((cur + angle) % 360));
      }
      const out = Buffer.from(await doc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-putar${angle}.pdf`,
        mimeType: "application/pdf",
        summary: `${targetIndices.length} halaman diputar ${angle}°`,
        pageCount: total,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "watermark": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const text = sanitizePdfWinAnsi(req.watermarkText?.trim() || "RAHASIA").slice(0, 64);
      const buf = stripDataUrl(first.base64);
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      for (const p of doc.getPages()) {
        const { width, height } = p.getSize();
        const fontSize = Math.max(24, Math.min(58, Math.round(width / Math.max(8, text.length * 0.75))));
        const tw = font.widthOfTextAtSize(text, fontSize);
        p.drawText(text, {
          x: Math.max(24, (width - tw * 0.72) / 2),
          y: height * 0.36,
          size: fontSize,
          font,
          color: rgb(0.55, 0.55, 0.6),
          opacity: 0.24,
          rotate: degrees(38),
        });
      }
      const out = Buffer.from(await doc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-watermark.pdf`,
        mimeType: "application/pdf",
        summary: `Watermark "${text}" ditambahkan ke ${doc.getPageCount()} halaman`,
        pageCount: doc.getPageCount(),
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "page_numbers": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      const total = pages.length;
      pages.forEach((p, idx) => {
        const { width } = p.getSize();
        const label = `${idx + 1} / ${total}`;
        const tw = font.widthOfTextAtSize(label, 9.5);
        p.drawText(label, {
          x: (width - tw) / 2,
          y: 18,
          size: 9.5,
          font,
          color: rgb(0.32, 0.32, 0.38),
        });
      });
      const out = Buffer.from(await doc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}-bernomor.pdf`,
        mimeType: "application/pdf",
        summary: `Nomor halaman 1–${total} ditambahkan`,
        pageCount: total,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    // -------------------------------------------------------------------------
    // CONVERT TO PDF (JPG, WORD, POWERPOINT, EXCEL, HTML)
    // -------------------------------------------------------------------------
    case "jpg_to_pdf": {
      if (req.files.length === 0) {
        throw new Error("Pilih minimal 1 gambar JPG/PNG untuk dikonversi ke PDF.");
      }
      const doc = await PDFDocument.create();
      let origBytes = 0;
      const orient = req.pageOrientation ?? "auto";

      for (const f of req.files.slice(0, 40)) {
        const buf = stripDataUrl(f.base64);
        origBytes += buf.length;
        const isPng =
          f.base64.startsWith("data:image/png") ||
          /\.png$/i.test(f.name) ||
          (buf[0] === 0x89 && buf[1] === 0x50);
        const img = isPng ? await doc.embedPng(buf) : await doc.embedJpg(buf);
        const dims = img.scale(1);

        let pageW = dims.width;
        let pageH = dims.height;
        let margin = 0;
        if (orient === "portrait") {
          pageW = 595.28;
          pageH = 841.89;
          margin = 24;
        } else if (orient === "landscape") {
          pageW = 841.89;
          pageH = 595.28;
          margin = 24;
        }

        const page = doc.addPage([pageW, pageH]);
        const availW = pageW - margin * 2;
        const availH = pageH - margin * 2;
        const scale = Math.min(availW / dims.width, availH / dims.height, 1);
        const drawW = dims.width * scale;
        const drawH = dims.height * scale;
        page.drawImage(img, {
          x: (pageW - drawW) / 2,
          y: (pageH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }

      const out = Buffer.from(await doc.save({ useObjectStreams: true }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first?.name ?? "gambar")}.pdf`,
        mimeType: "application/pdf",
        summary: `${doc.getPageCount()} gambar berhasil dijadikan 1 PDF`,
        pageCount: doc.getPageCount(),
        originalBytes: origBytes,
        outputBytes: out.length,
      };
    }

    case "word_to_pdf": {
      if (!first) throw new Error("Pilih file Word (.docx / .doc) terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const ext = path.extname(first.name).toLowerCase() || ".docx";
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aiku-w2p-"));
      try {
        const inPath = path.join(tmpDir, `input${ext}`);
        const outPdf = path.join(tmpDir, "output.pdf");
        await fs.writeFile(inPath, buf);

        if (await tryWindowsOfficeComToPdf(inPath, outPdf, "word")) {
          const out = await fs.readFile(outPdf);
          return {
            fileBase64: out.toString("base64"),
            fileName: `${baseStem(first.name)}.pdf`,
            mimeType: "application/pdf",
            summary: `Word dikonversi ke PDF (Native Office Engine)`,
            originalBytes: buf.length,
            outputBytes: out.length,
          };
        }

        const paras = extractParagraphsFromDocxBuffer(buf);
        const safeParas = paras.length > 0 ? paras : [buf.toString("utf8").replace(/[^\x20-\x7E\n\r\t]/g, " ").trim() || "(Dokumen Word)"];
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:20mm}body{font-family:"Segoe UI",Arial,sans-serif;font-size:11.5pt;line-height:1.58;color:#111}p{margin:0 0 10px}</style></head><body>${safeParas
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join("")}</body></html>`;
        const out = await renderHtmlToPdfBuffer(html, [{ title: baseStem(first.name), lines: safeParas }], false);
        return {
          fileBase64: out.toString("base64"),
          fileName: `${baseStem(first.name)}.pdf`,
          mimeType: "application/pdf",
          summary: `Word (.docx) dikonversi ke PDF lokal (${safeParas.length} paragraf)`,
          originalBytes: buf.length,
          outputBytes: out.length,
        };
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    case "ppt_to_pdf": {
      if (!first) throw new Error("Pilih file PowerPoint (.pptx / .ppt) terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const ext = path.extname(first.name).toLowerCase() || ".pptx";
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aiku-p2p-"));
      try {
        const inPath = path.join(tmpDir, `input${ext}`);
        const outPdf = path.join(tmpDir, "output.pdf");
        await fs.writeFile(inPath, buf);

        if (await tryWindowsOfficeComToPdf(inPath, outPdf, "ppt")) {
          const out = await fs.readFile(outPdf);
          return {
            fileBase64: out.toString("base64"),
            fileName: `${baseStem(first.name)}.pdf`,
            mimeType: "application/pdf",
            summary: `PowerPoint dikonversi ke PDF (Native Office Engine)`,
            originalBytes: buf.length,
            outputBytes: out.length,
          };
        }

        const slides = extractSlidesFromPptxBuffer(buf);
        const safeSlides = slides.length > 0 ? slides : [{ title: baseStem(first.name), lines: ["(Slide presentasi)"] }];
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:13.333in 7.5in;margin:0}body{margin:0;font-family:"Segoe UI",Arial,sans-serif;color:#111}.slide{width:13.333in;height:7.5in;box-sizing:border-box;padding:56px 68px;page-break-after:always;display:flex;flex-direction:column;gap:14px;background:#fff}h1{margin:0 0 10px;font-size:30pt;color:#111;border-bottom:2px solid #e5e7eb;padding-bottom:10px}p{margin:0;font-size:16pt;line-height:1.5;color:#27272a}</style></head><body>${safeSlides
          .map(
            (s) =>
              `<section class="slide"><h1>${escapeHtml(s.title)}</h1>${s.lines
                .map((l) => `<p>${escapeHtml(l)}</p>`)
                .join("")}</section>`
          )
          .join("")}</body></html>`;
        const out = await renderHtmlToPdfBuffer(html, safeSlides, true);
        return {
          fileBase64: out.toString("base64"),
          fileName: `${baseStem(first.name)}.pdf`,
          mimeType: "application/pdf",
          summary: `PowerPoint dikonversi ke PDF (${safeSlides.length} slide)`,
          pageCount: safeSlides.length,
          originalBytes: buf.length,
          outputBytes: out.length,
        };
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    case "excel_to_pdf": {
      if (!first) throw new Error("Pilih file Excel (.xlsx / .xls / .csv) terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const ext = path.extname(first.name).toLowerCase() || ".xlsx";
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aiku-x2p-"));
      try {
        const inPath = path.join(tmpDir, `input${ext}`);
        const outPdf = path.join(tmpDir, "output.pdf");
        await fs.writeFile(inPath, buf);

        if (ext !== ".csv" && (await tryWindowsOfficeComToPdf(inPath, outPdf, "excel"))) {
          const out = await fs.readFile(outPdf);
          return {
            fileBase64: out.toString("base64"),
            fileName: `${baseStem(first.name)}.pdf`,
            mimeType: "application/pdf",
            summary: `Excel dikonversi ke PDF (Native Office Engine)`,
            originalBytes: buf.length,
            outputBytes: out.length,
          };
        }

        const sheets = extractSheetsFromXlsxOrCsv(buf, first.name);
        const safeSheets = sheets.length > 0 ? sheets : [{ name: "Sheet 1", rows: [["(Data spreadsheet kosong)"]] }];
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:14mm}body{font-family:"Segoe UI",Arial,sans-serif;font-size:9.5pt;color:#111}h2{margin:0 0 8px;font-size:13pt}table{width:100%;border-collapse:collapse;margin-bottom:18px;page-break-after:auto}th,td{border:1px solid #d4d4d8;padding:4px 7px;text-align:left}tr:first-child td{background:#f4f4f5;font-weight:600}</style></head><body>${safeSheets
          .map(
            (sh) =>
              `<h2>${escapeHtml(sh.name)}</h2><table>${sh.rows
                .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
                .join("")}</table>`
          )
          .join("")}</body></html>`;
        const fallbackSections = safeSheets.map((sh) => ({
          title: sh.name,
          lines: sh.rows.map((r) => r.join("  |  ")),
        }));
        const out = await renderHtmlToPdfBuffer(html, fallbackSections, true);
        return {
          fileBase64: out.toString("base64"),
          fileName: `${baseStem(first.name)}.pdf`,
          mimeType: "application/pdf",
          summary: `Spreadsheet dikonversi ke PDF (${safeSheets.length} sheet)`,
          originalBytes: buf.length,
          outputBytes: out.length,
        };
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    case "html_to_pdf": {
      const rawHtml =
        req.htmlContent?.trim() ||
        (first ? stripDataUrl(first.base64).toString("utf8") : "");
      if (!rawHtml) {
        throw new Error("Pilih file .html atau tempel kode HTML terlebih dahulu.");
      }
      const plainText = rawHtml
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const out = await renderHtmlToPdfBuffer(
        rawHtml,
        [{ title: baseStem(first?.name ?? "halaman-html"), lines: [plainText || "(Konten HTML)"] }],
        false
      );
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first?.name ?? "halaman-web")}.pdf`,
        mimeType: "application/pdf",
        summary: `HTML berhasil dikonversi ke PDF`,
        originalBytes: Buffer.byteLength(rawHtml, "utf8"),
        outputBytes: out.length,
      };
    }

    // -------------------------------------------------------------------------
    // CONVERT FROM PDF (JPG, WORD, POWERPOINT, EXCEL, PDF/A)
    // -------------------------------------------------------------------------
    case "pdf_to_jpg": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      return renderPdfToJpgWithWinRt(buf, baseStem(first.name));
    }

    case "pdf_to_word": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const pagesText = await extractPdfPagesText(buf);
      const out = buildDocxFromPages(pagesText);
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}.docx`,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        summary: `${pagesText.length} halaman PDF dikonversi ke Word (.docx)`,
        pageCount: pagesText.length,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "pdf_to_ppt": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const pagesText = await extractPdfPagesText(buf);
      const out = buildPptxFromPages(pagesText);
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}.pptx`,
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        summary: `${pagesText.length} halaman PDF dikonversi ke PowerPoint (.pptx)`,
        pageCount: pagesText.length,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "pdf_to_excel": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const pagesText = await extractPdfPagesText(buf);
      const out = buildXlsxFromPages(pagesText);
      return {
        fileBase64: out.toString("base64"),
        fileName: `${baseStem(first.name)}.xlsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        summary: `${pagesText.length} halaman PDF dikonversi ke Excel (.xlsx)`,
        pageCount: pagesText.length,
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }

    case "pdf_to_pdfa": {
      if (!first) throw new Error("Pilih 1 file PDF terlebih dahulu.");
      const buf = stripDataUrl(first.base64);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const archival = await PDFDocument.create();
      const copied = await archival.copyPages(src, src.getPageIndices());
      copied.forEach((p) => archival.addPage(p));

      const title = baseStem(first.name);
      const isoNow = new Date().toISOString();
      const docUuid = crypto.randomUUID();
      archival.setTitle(title);
      archival.setCreator("aiKu DocForge PDF");
      archival.setProducer("aiKu DocForge PDF (PDF/A-1b Archival)");
      archival.setCreationDate(new Date());
      archival.setModificationDate(new Date());

      const xmpPacket = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/">
      <pdfaid:part>1</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>
      <xmp:CreatorTool>aiKu DocForge PDF</xmp:CreatorTool>
      <xmp:CreateDate>${isoNow}</xmp:CreateDate>
      <xmpMM:DocumentID>uuid:${docUuid}</xmpMM:DocumentID>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

      const metadataStream = archival.context.stream(xmpPacket, {
        Type: "Metadata",
        Subtype: "XML",
      });
      const metadataRef = archival.context.register(metadataStream);
      archival.catalog.set(PDFName.of("Metadata"), metadataRef);

      const out = Buffer.from(await archival.save({ useObjectStreams: false }));
      return {
        fileBase64: out.toString("base64"),
        fileName: `${title}-PDFA.pdf`,
        mimeType: "application/pdf",
        summary: `PDF/A-1b arsip jangka panjang siap (${archival.getPageCount()} halaman)`,
        pageCount: archival.getPageCount(),
        originalBytes: buf.length,
        outputBytes: out.length,
      };
    }
  }
}
