import { describe, expect, it } from "vitest";
import {
  classifyClipboardContent,
  formatJsonClipboard,
  formatTableClipboard,
} from "../src/modules/context-sense/context-engine.js";

describe("Smart Clipboard Pipeline — Instant Type Detection & Formatters", () => {
  it("detects valid JSON and offers Format JSON + Save Note actions", () => {
    const raw = '{"app":"aiku","version":1.14,"features":["updater","indexer"]}';
    const ctx = classifyClipboardContent(raw, 12);

    expect(ctx.kind).toBe("json");
    expect(ctx.seq).toBe(12);
    expect(ctx.actions.map((a) => a.id)).toContain("format_json");
    expect(ctx.actions.map((a) => a.id)).toContain("save_note");

    const formatted = formatJsonClipboard(raw);
    expect(formatted.valid).toBe(true);
    expect(formatted.formatted).toContain('\n  "app": "aiku"');
  });

  it("detects stack traces and offers Jelaskan Error + Save Note", () => {
    const trace = [
      "TypeError: Cannot read properties of undefined (reading 'chunks')",
      "    at FolderContentIndexer.search (src/modules/file-manager/folder-indexer.ts:312:18)",
      "    at AiKuRpcWorker.handleRequest (src/rpc/worker.ts:1440:22)",
    ].join("\n");

    const ctx = classifyClipboardContent(trace, 13);
    expect(ctx.kind).toBe("error_trace");
    expect(ctx.actions.map((a) => a.id)).toContain("explain_error");
  });

  it("detects URLs and offers Buka Link + Simpan", () => {
    const ctx = classifyClipboardContent("https://github.com/iqbalhikam/aiku-desktop/releases", 14);
    expect(ctx.kind).toBe("url");
    expect(ctx.actions.map((a) => a.id)).toContain("open_url");
    expect(ctx.actions.map((a) => a.id)).toContain("save_note");
  });

  it("detects CSV/TSV tables and formats them into clean Markdown tables", () => {
    const tsv = "Nama\tDivisi\tSkor\nRaka\tEngineering\t95\nSinta\tDesign\t92";
    const ctx = classifyClipboardContent(tsv, 15);

    expect(ctx.kind).toBe("table");
    expect(ctx.label).toContain("3×3");
    expect(ctx.actions.map((a) => a.id)).toContain("format_table");
    expect(ctx.actions.map((a) => a.id)).toContain("save_note");

    const formatted = formatTableClipboard(tsv);
    expect(formatted.valid).toBe(true);
    expect(formatted.rows).toBe(3);
    expect(formatted.cols).toBe(3);
    expect(formatted.formatted).toContain("| Nama");
    expect(formatted.formatted).toContain("| ---");
  });

  it("detects foreign non-Latin and English prose and offers Terjemahkan ID", () => {
    const japanese = "本日は晴天なり。新しいデスクトップアシスタントのテストを行っています。";
    const jpCtx = classifyClipboardContent(japanese, 16);
    expect(jpCtx.kind).toBe("foreign_text");
    expect(jpCtx.actions.map((a) => a.id)).toContain("translate_id");

    const english =
      "The background folder indexer extracts passages from documents so that users can search by meaning.";
    const enCtx = classifyClipboardContent(english, 17);
    expect(enCtx.kind).toBe("english_text");
    expect(enCtx.actions.map((a) => a.id)).toContain("translate_id");
  });

  it("detects multi-line checklists and offers Simpan To-Do", () => {
    const todo = "- Finalisasi bab 4 skripsi\n- Cek build NSIS installer\n- Kirim revisi ke dosen";
    const ctx = classifyClipboardContent(todo, 18);
    expect(ctx.kind).toBe("todo_list");
    expect(ctx.actions.map((a) => a.id)).toContain("extract_todo");
  });
});
