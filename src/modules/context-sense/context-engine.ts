import { z } from "zod";

export const AppContextCategorySchema = z.enum([
  "code",
  "browser",
  "document",
  "chat",
  "media",
  "general",
]);

export type AppContextCategory = z.infer<typeof AppContextCategorySchema>;

export const ClipboardKindSchema = z.enum([
  "json",
  "error_trace",
  "url",
  "table",
  "code",
  "todo_list",
  "foreign_text",
  "english_text",
  "long_text",
  "plain",
  "empty",
]);

export type ClipboardKind = z.infer<typeof ClipboardKindSchema>;

export const ContextActionIdSchema = z.enum([
  "explain_error",
  "explain_code",
  "format_json",
  "format_table",
  "open_ports",
  "open_diff",
  "summarize_clip",
  "translate_id",
  "translate_en",
  "format_pdf_clip",
  "extract_todo",
  "save_note",
  "open_url",
  "draft_reply",
  "open_inbox",
  "open_screen_rec",
  "open_timer",
  "open_home",
  "ask_ai_clip",
]);

export type ContextActionId = z.infer<typeof ContextActionIdSchema>;

export const ContextQuickActionSchema = z
  .object({
    id: ContextActionIdSchema,
    label: z.string().min(1).max(32),
    tip: z.string().min(1).max(120),
    tone: z.enum(["default", "accent", "ok"]).default("default"),
  })
  .strict();

export type ContextQuickAction = z.infer<typeof ContextQuickActionSchema>;

export const ActiveAppContextSchema = z
  .object({
    processName: z.string().max(120),
    windowTitle: z.string().max(300),
    displayName: z.string().max(80),
    category: AppContextCategorySchema,
    actions: z.array(ContextQuickActionSchema).max(4),
  })
  .strict();

export type ActiveAppContext = z.infer<typeof ActiveAppContextSchema>;

export const SmartClipboardContextSchema = z
  .object({
    seq: z.number().int().min(0),
    kind: ClipboardKindSchema,
    label: z.string().max(48),
    preview: z.string().max(160),
    charCount: z.number().int().min(0),
    text: z.string().max(4000),
    actions: z.array(ContextQuickActionSchema).max(3),
  })
  .strict();

export type SmartClipboardContext = z.infer<typeof SmartClipboardContextSchema>;

export const ContextSenseSnapshotSchema = z
  .object({
    activeApp: ActiveAppContextSchema,
    clipboard: SmartClipboardContextSchema,
    updatedAt: z.string(),
  })
  .strict();

export type ContextSenseSnapshot = z.infer<typeof ContextSenseSnapshotSchema>;

interface AppRule {
  pattern: RegExp;
  displayName: string;
  category: AppContextCategory;
}

const APP_RULES: readonly AppRule[] = [
  { pattern: /^(code|code - insiders|cursor|windsurf|antigravity)$/i, displayName: "VS Code", category: "code" },
  { pattern: /^(idea64|webstorm64|pycharm64|rider64|clion64|goland64|devenv)$/i, displayName: "IDE", category: "code" },
  { pattern: /^(windowsterminal|powershell|pwsh|cmd|mintty|wezterm-gui|alacritty)$/i, displayName: "Terminal", category: "code" },
  { pattern: /^chrome$/i, displayName: "Chrome", category: "browser" },
  { pattern: /^msedge$/i, displayName: "Edge", category: "browser" },
  { pattern: /^firefox$/i, displayName: "Firefox", category: "browser" },
  { pattern: /^brave$/i, displayName: "Brave", category: "browser" },
  { pattern: /^(opera|arc|vivaldi)$/i, displayName: "Browser", category: "browser" },
  { pattern: /^winword$/i, displayName: "Word", category: "document" },
  { pattern: /^excel$/i, displayName: "Excel", category: "document" },
  { pattern: /^powerpnt$/i, displayName: "PowerPoint", category: "document" },
  { pattern: /^(acrobat|acrord32|sumatrapdf|foxitpdfreader)$/i, displayName: "PDF Reader", category: "document" },
  { pattern: /^(notion|obsidian|onenote)$/i, displayName: "Docs", category: "document" },
  { pattern: /^whatsapp$/i, displayName: "WhatsApp", category: "chat" },
  { pattern: /^discord$/i, displayName: "Discord", category: "chat" },
  { pattern: /^telegram$/i, displayName: "Telegram", category: "chat" },
  { pattern: /^(slack|ms-teams|teams)$/i, displayName: "Chat", category: "chat" },
  { pattern: /^spotify$/i, displayName: "Spotify", category: "media" },
  { pattern: /^(capcut|afterfx|adobe premiere pro|blender|effectcraft|obs64|vlc)$/i, displayName: "Studio", category: "media" },
];

const CATEGORY_ACTIONS: Record<AppContextCategory, ContextQuickAction[]> = {
  code: [
    { id: "explain_error", label: "Jelaskan Error", tip: "Analisis error atau stack trace dari clipboard via AI", tone: "accent" },
    { id: "open_ports", label: "Dev Ports", tip: "Lihat dan hentikan port lokal yang sedang aktif", tone: "default" },
    { id: "open_diff", label: "Diff Checker", tip: "Bandingkan dua potongan kode secara instan", tone: "default" },
  ],
  browser: [
    { id: "summarize_clip", label: "Ringkas Teks", tip: "Buat ringkasan TL;DR dari teks yang disalin", tone: "accent" },
    { id: "translate_id", label: "Terjemahkan", tip: "Terjemahkan teks clipboard secara real-time", tone: "default" },
    { id: "save_note", label: "Simpan Catatan", tip: "Simpan teks clipboard ke Scratchpad lokal", tone: "default" },
  ],
  document: [
    { id: "format_pdf_clip", label: "Rapikan PDF", tip: "Gabungkan baris patah hasil copy dari PDF", tone: "accent" },
    { id: "extract_todo", label: "Ekstrak To-Do", tip: "Ubah teks clipboard menjadi daftar tugas", tone: "default" },
    { id: "translate_id", label: "Terjemahkan", tip: "Terjemahkan paragraf dokumen di clipboard", tone: "default" },
  ],
  chat: [
    { id: "draft_reply", label: "Draft Balasan", tip: "Buat draf balasan sopan & natural dari pesan di clipboard", tone: "accent" },
    { id: "open_inbox", label: "Inbox WA", tip: "Buka Inbox Notifikasi & WhatsApp", tone: "default" },
    { id: "translate_en", label: "Ke English", tip: "Terjemahkan pesan clipboard ke Bahasa Inggris", tone: "default" },
  ],
  media: [
    { id: "open_screen_rec", label: "Rekam Layar", tip: "Buka Screen Recorder 60 FPS Studio", tone: "accent" },
    { id: "open_timer", label: "Timer Fokus", tip: "Mulai sesi fokus Pomodoro", tone: "default" },
    { id: "open_home", label: "Kontrol Media", tip: "Buka kontrol pemutar media & volume", tone: "default" },
  ],
  general: [
    { id: "summarize_clip", label: "Ringkas Clip", tip: "Ringkas teks terakhir di clipboard", tone: "default" },
    { id: "translate_id", label: "Terjemahkan", tip: "Buka penerjemah cepat", tone: "default" },
    { id: "open_timer", label: "Fokus", tip: "Buka Timer Pomodoro", tone: "default" },
  ],
};

export function isIgnoredSelfProcess(processName: string): boolean {
  const clean = processName.trim().toLowerCase().replace(/\.exe$/i, "");
  return (
    clean === "aiku-desktop" ||
    clean === "aiku" ||
    clean === "aiku-snip-engine" ||
    clean === "searchhost" ||
    clean === "shellexperiencehost" ||
    clean === "startmenuexperiencehost"
  );
}

export function classifyActiveApp(processName: string, windowTitle: string): ActiveAppContext {
  const rawProc = processName.trim().replace(/\.exe$/i, "");
  const cleanTitle = windowTitle.trim().slice(0, 300);

  if (!rawProc) {
    return {
      processName: "",
      windowTitle: cleanTitle,
      displayName: "Desktop",
      category: "general",
      actions: CATEGORY_ACTIONS.general,
    };
  }

  for (const rule of APP_RULES) {
    if (rule.pattern.test(rawProc)) {
      let displayName = rule.displayName;
      if (rawProc.toLowerCase() === "cursor") displayName = "Cursor";
      else if (rawProc.toLowerCase() === "antigravity") displayName = "Antigravity";
      else if (rawProc.toLowerCase() === "capcut") displayName = "CapCut";
      else if (rawProc.toLowerCase() === "blender") displayName = "Blender";
      else if (rawProc.toLowerCase() === "effectcraft") displayName = "EffectCraft";
      return {
        processName: rawProc,
        windowTitle: cleanTitle,
        displayName,
        category: rule.category,
        actions: CATEGORY_ACTIONS[rule.category],
      };
    }
  }

  // Title-based fallback for web apps or PWAs
  const lowerTitle = cleanTitle.toLowerCase();
  if (/\b(visual studio code|github|stackoverflow|localhost:)\b/.test(lowerTitle)) {
    return {
      processName: rawProc,
      windowTitle: cleanTitle,
      displayName: rawProc.slice(0, 24),
      category: "code",
      actions: CATEGORY_ACTIONS.code,
    };
  }
  if (/\bwhatsapp\b/.test(lowerTitle)) {
    return {
      processName: rawProc,
      windowTitle: cleanTitle,
      displayName: "WhatsApp",
      category: "chat",
      actions: CATEGORY_ACTIONS.chat,
    };
  }

  const prettyProc = rawProc.charAt(0).toUpperCase() + rawProc.slice(1, 24);
  return {
    processName: rawProc,
    windowTitle: cleanTitle,
    displayName: prettyProc,
    category: "general",
    actions: CATEGORY_ACTIONS.general,
  };
}

function looksLikeErrorTrace(text: string): boolean {
  const lines = text.split(/\r?\n/);
  const hasErrorHeader =
    /\b(TypeError|ReferenceError|SyntaxError|RangeError|Error|Exception|Traceback \(most recent call last\)|UnhandledPromiseRejection|ENOENT|ECONNREFUSED|ERR_[A-Z0-9_]+|panic:|error\[E\d+\]|TS\d{4}:)\b/.test(
      text
    );
  const hasStackFrame = lines.some((l) =>
    /^\s*(at\s+.+:\d+:\d+|File ".+", line \d+|\s*-->\s+.+:\d+:\d+)/.test(l)
  );
  return hasErrorHeader && (hasStackFrame || lines.length >= 2 || text.length >= 40);
}

function looksLikeCodeSnippet(text: string): boolean {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2 && text.length < 30) return false;
  let score = 0;
  if (/\b(const|let|var|function|async|await|import|export|return|class|interface|type|def|fn|pub|struct|SELECT|CREATE TABLE)\b/.test(text)) {
    score += 2;
  }
  if (/[{};]/.test(text) && /(=>|===|!==|:=|->|::)/.test(text)) score += 2;
  if (/\b\w+\([^)]*\)\s*\{/.test(text)) score += 2;
  if (lines.some((l) => /^\s{2,}/.test(l))) score += 1;
  return score >= 3;
}

function looksLikeTodoList(text: string): boolean {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;
  const bulletCount = lines.filter((l) => /^([-*•]|\d+[.)]|\[[ xX]\])\s+\S+/.test(l)).length;
  return bulletCount >= 2 && bulletCount / lines.length >= 0.5;
}

function parseTableRows(text: string): string[][] | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  // 1. Markdown pipe table
  const pipeLines = lines.filter((l) => l.includes("|"));
  if (pipeLines.length >= 2 && pipeLines.length / lines.length >= 0.8) {
    const dataLines = pipeLines.filter((l) => !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));
    if (dataLines.length >= 2) {
      const rows = dataLines.map((l) =>
        l
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim())
      );
      if (rows[0] && rows[0].length >= 2 && rows.every((r) => r.length >= 2)) {
        return rows;
      }
    }
  }

  // 2. TSV (Excel / Google Sheets copy)
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length >= 2 && rawLines.every((l) => l.includes("\t"))) {
    const rows = rawLines.map((l) => l.split("\t").map((c) => c.trim()));
    const colCount = rows[0]?.length ?? 0;
    if (colCount >= 2 && rows.every((r) => Math.abs(r.length - colCount) <= 1)) {
      return rows;
    }
  }

  // 3. CSV / Semicolon-delimited table
  for (const delim of [",", ";"]) {
    if (lines.every((l) => l.includes(delim))) {
      const rows = lines.map((l) => l.split(delim).map((c) => c.trim().replace(/^"|"$/g, "")));
      const colCount = rows[0]?.length ?? 0;
      const avgCellLen =
        rows.reduce((sum, r) => sum + r.reduce((s, c) => s + c.length, 0), 0) /
        Math.max(1, rows.reduce((sum, r) => sum + r.length, 0));
      if (colCount >= 2 && colCount <= 20 && avgCellLen <= 48 && rows.every((r) => r.length === colCount)) {
        return rows;
      }
    }
  }

  return null;
}

function looksLikeTable(text: string): boolean {
  return parseTableRows(text) !== null;
}

function looksLikeForeignScript(text: string): boolean {
  // Deteksi aksara non-Latin (Jepang, Korea, Mandarin, Arab, Sirilik, Thai, Yunani)
  const nonLatinMatches = text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0600-\u06ff\u0400-\u04ff\u0e00-\u0e7f\u0370-\u03ff]/g);
  return (nonLatinMatches?.length ?? 0) >= 4;
}

export function formatTableClipboard(rawText: string): {
  valid: boolean;
  formatted: string;
  rows: number;
  cols: number;
  error?: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { valid: false, formatted: rawText, rows: 0, cols: 0, error: "Clipboard kosong." };
  }
  const parsed = parseTableRows(trimmed);
  if (!parsed || parsed.length < 2) {
    return { valid: false, formatted: rawText, rows: 0, cols: 0, error: "Bukan format tabel CSV/TSV/Markdown." };
  }
  const colCount = Math.max(...parsed.map((r) => r.length));
  const normalized = parsed.map((r) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push("");
    return padded.map((cell) => cell.replace(/\|/g, "\\|"));
  });
  const widths = Array.from({ length: colCount }, (_, colIdx) =>
    Math.max(3, ...normalized.map((r) => (r[colIdx] ?? "").length))
  );
  const formatRow = (row: string[]) =>
    `| ${row.map((cell, i) => cell.padEnd(widths[i] ?? 3, " ")).join(" | ")} |`;
  const header = formatRow(normalized[0] ?? []);
  const sep = `| ${widths.map((w) => "-".repeat(w)).join(" | ")} |`;
  const body = normalized.slice(1).map(formatRow);
  return {
    valid: true,
    formatted: [header, sep, ...body].join("\n"),
    rows: normalized.length,
    cols: colCount,
  };
}

function looksLikeEnglishProse(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]{2,}/g) ?? [];
  if (words.length < 6) return false;
  const enStop = new Set([
    "the", "and", "that", "with", "for", "from", "this", "have", "will", "your",
    "are", "was", "were", "been", "into", "about", "which", "when", "what", "how",
    "should", "would", "could", "there", "their", "because", "between", "through",
  ]);
  const idStop = new Set([
    "yang", "dan", "dengan", "untuk", "dari", "ini", "itu", "adalah", "tidak", "akan",
    "pada", "dalam", "atau", "juga", "bisa", "sudah", "belum", "kalau", "karena", "saya",
  ]);
  let enHits = 0;
  let idHits = 0;
  for (const w of words) {
    if (enStop.has(w)) enHits += 1;
    if (idStop.has(w)) idHits += 1;
  }
  return enHits >= 2 && enHits > idHits * 2;
}

export function formatJsonClipboard(rawText: string): { valid: boolean; formatted: string; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { valid: false, formatted: rawText, error: "Clipboard kosong." };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed !== "object" || parsed === null) {
      return { valid: false, formatted: rawText, error: "Bukan objek atau array JSON." };
    }
    return { valid: true, formatted: JSON.stringify(parsed, null, 2) };
  } catch (err: unknown) {
    return {
      valid: false,
      formatted: rawText,
      error: err instanceof Error ? err.message : "JSON tidak valid.",
    };
  }
}

export function classifyClipboardContent(rawText: string, seq: number = 0): SmartClipboardContext {
  const trimmed = rawText.trim();
  const capped = trimmed.slice(0, 4000);
  const preview = capped.replace(/\s+/g, " ").slice(0, 120);
  const safeSeq = Math.max(0, Math.floor(seq));

  if (!capped) {
    return {
      seq: safeSeq,
      kind: "empty",
      label: "Clipboard Kosong",
      preview: "",
      charCount: 0,
      text: "",
      actions: [],
    };
  }

  // 1. Valid JSON object / array
  if ((capped.startsWith("{") && capped.endsWith("}")) || (capped.startsWith("[") && capped.endsWith("]"))) {
    const check = formatJsonClipboard(capped);
    if (check.valid) {
      return {
        seq: safeSeq,
        kind: "json",
        label: "JSON Terdeteksi",
        preview,
        charCount: capped.length,
        text: capped,
        actions: [
          { id: "format_json", label: "Format JSON", tip: "Rapikan indentasi JSON & salin ulang ke clipboard", tone: "ok" },
          { id: "save_note", label: "Simpan Note", tip: "Simpan JSON ke Scratchpad lokal", tone: "default" },
          { id: "ask_ai_clip", label: "Analisis AI", tip: "Minta AI menjelaskan struktur JSON ini", tone: "accent" },
        ],
      };
    }
  }

  // 2. Single URL
  if (/^https?:\/\/[^\s]+$/i.test(capped) && capped.length <= 2048) {
    return {
      seq: safeSeq,
      kind: "url",
      label: "Tautan URL",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "open_url", label: "Buka Link", tip: "Buka tautan di browser default", tone: "accent" },
        { id: "save_note", label: "Simpan", tip: "Simpan tautan ke Scratchpad lokal", tone: "default" },
      ],
    };
  }

  // 3. Error / Stack trace
  if (looksLikeErrorTrace(capped)) {
    return {
      seq: safeSeq,
      kind: "error_trace",
      label: "Error / Stack Trace",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "explain_error", label: "Jelaskan Error", tip: "Analisis akar masalah & solusi perbaikan via AI", tone: "accent" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan log error ke catatan", tone: "default" },
      ],
    };
  }

  // 4. Table (CSV / TSV / Markdown table)
  if (looksLikeTable(capped)) {
    const tbl = formatTableClipboard(capped);
    return {
      seq: safeSeq,
      kind: "table",
      label: tbl.valid ? `Tabel ${tbl.rows}×${tbl.cols}` : "Tabel Terdeteksi",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "format_table", label: "Rapikan Tabel", tip: "Format menjadi tabel Markdown rapi & salin ulang", tone: "ok" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan tabel rapi ke Scratchpad lokal", tone: "default" },
        { id: "ask_ai_clip", label: "Analisis AI", tip: "Minta AI menganalisis data tabel ini", tone: "accent" },
      ],
    };
  }

  // 5. Code snippet
  if (looksLikeCodeSnippet(capped)) {
    return {
      seq: safeSeq,
      kind: "code",
      label: "Cuplikan Kode",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "explain_code", label: "Jelaskan Kode", tip: "Minta AI mereview atau menjelaskan kode ini", tone: "accent" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan cuplikan kode ke Scratchpad", tone: "default" },
      ],
    };
  }

  // 6. Multi-line checklist / todo
  if (looksLikeTodoList(capped)) {
    return {
      seq: safeSeq,
      kind: "todo_list",
      label: "Daftar Tugas",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "extract_todo", label: "Simpan To-Do", tip: "Tambahkan langsung ke daftar To-Do lokal", tone: "ok" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan ke Scratchpad lokal", tone: "default" },
      ],
    };
  }

  // 7. Foreign non-Latin script (Japanese, Korean, Chinese, Arabic, Cyrillic, etc.)
  if (looksLikeForeignScript(capped)) {
    return {
      seq: safeSeq,
      kind: "foreign_text",
      label: "Teks Bahasa Asing",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "translate_id", label: "Terjemahkan ID", tip: "Terjemahkan teks asing ke Bahasa Indonesia secara instan", tone: "accent" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan ke Scratchpad lokal", tone: "default" },
      ],
    };
  }

  // 8. English prose
  if (looksLikeEnglishProse(capped)) {
    return {
      seq: safeSeq,
      kind: "english_text",
      label: "Teks Inggris",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "translate_id", label: "Terjemahkan ID", tip: "Terjemahkan ke Bahasa Indonesia secara instan", tone: "accent" },
        { id: "summarize_clip", label: "Ringkas", tip: "Buat ringkasan TL;DR", tone: "default" },
        { id: "save_note", label: "Simpan Note", tip: "Simpan ke Scratchpad lokal", tone: "default" },
      ],
    };
  }

  // 7. Long prose text
  if (capped.length >= 180) {
    return {
      seq: safeSeq,
      kind: "long_text",
      label: "Teks Panjang",
      preview,
      charCount: capped.length,
      text: capped,
      actions: [
        { id: "summarize_clip", label: "Ringkas TL;DR", tip: "Ringkas poin penting dengan AI", tone: "accent" },
        { id: "format_pdf_clip", label: "Rapikan PDF", tip: "Perbaiki baris patah hasil salin PDF", tone: "default" },
        { id: "save_note", label: "Catat", tip: "Simpan ke Scratchpad", tone: "default" },
      ],
    };
  }

  return {
    seq: safeSeq,
    kind: "plain",
    label: "Teks Clipboard",
    preview,
    charCount: capped.length,
    text: capped,
    actions: [
      { id: "translate_id", label: "Terjemahkan", tip: "Buka di tab Translate", tone: "default" },
      { id: "save_note", label: "Simpan", tip: "Simpan ke Scratchpad", tone: "default" },
    ],
  };
}
