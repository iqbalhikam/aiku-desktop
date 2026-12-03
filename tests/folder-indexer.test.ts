import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { afterEach, describe, expect, it } from "vitest";
import { FolderContentIndexer } from "../src/modules/file-manager/folder-indexer.js";

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createSampleDocx(targetPath: string, paragraphs: string[]): void {
  const zip = new AdmZip();
  const bodyXml = paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("");
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}</w:body></w:document>`;
  zip.addFile("word/document.xml", Buffer.from(docXml, "utf8"));
  zip.writeZip(targetPath);
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
});

describe("Indexed Folder Search — Background Content & Semantic Indexer", () => {
  it("indexes TXT, MD, and DOCX files and finds documents by semantic meaning", async () => {
    const dataDir = await makeTempDir("aiku-idx-data-");
    const docsDir = await makeTempDir("aiku-idx-docs-");

    // Filename deliberately generic so search MUST match document contents & semantic concepts
    createSampleDocx(path.join(docsDir, "draft_final_v2.docx"), [
      "Bab 3 Rancangan Penelitian Kuantitatif",
      "Pengumpulan data dilakukan melalui kuesioner kepada 120 responden sampel mahasiswa.",
    ]);
    await fs.writeFile(
      path.join(docsDir, "catatan_q4.md"),
      "# Rencana Anggaran Q4\nTotal biaya operasional dan tagihan server cloud bulan ini sebesar Rp 4.500.000.",
      "utf8"
    );
    await fs.writeFile(
      path.join(docsDir, "notes.txt"),
      "Jadwal rapat mingguan tim engineering setiap hari Senin pukul 10:00 WIB.",
      "utf8"
    );

    const indexer = new FolderContentIndexer(dataDir, [docsDir]);
    const status = await indexer.rebuild(true);

    expect(status.totalFiles).toBe(3);
    expect(status.totalChunks).toBeGreaterThanOrEqual(3);

    // Semantic query: "metodologi" -> expands to "kuesioner", "sampel", "kuantitatif" inside draft_final_v2.docx
    const thesisRes = await indexer.search("metodologi penelitian");
    expect(thesisRes.results.length).toBeGreaterThan(0);
    expect(thesisRes.results[0]?.fileName).toBe("draft_final_v2.docx");
    expect(thesisRes.results[0]?.snippet.toLowerCase()).toContain("kuesioner");

    // Semantic query: "finance invoice" -> matches "anggaran", "biaya", "tagihan" in catatan_q4.md
    const financeRes = await indexer.search("finance invoice");
    expect(financeRes.results.length).toBeGreaterThan(0);
    expect(financeRes.results[0]?.fileName).toBe("catatan_q4.md");

    // Extension filter works cleanly
    const txtOnly = await indexer.search("meeting schedule", { ext: ".txt" });
    expect(txtOnly.results.length).toBe(1);
    expect(txtOnly.results[0]?.fileName).toBe("notes.txt");
  });

  it("supports adding and removing watched folders dynamically", async () => {
    const dataDir = await makeTempDir("aiku-idx-data2-");
    const folderA = await makeTempDir("aiku-idx-a-");
    const folderB = await makeTempDir("aiku-idx-b-");

    await fs.writeFile(path.join(folderA, "a.txt"), "Kesimpulan utama eksperimen arsitektur lokal.", "utf8");
    await fs.writeFile(path.join(folderB, "b.txt"), "Kontrak perjanjian kerja sama vendor.", "utf8");

    const indexer = new FolderContentIndexer(dataDir, [folderA]);
    await indexer.rebuild(false);
    expect((await indexer.getStatus()).totalFiles).toBe(1);

    const afterAdd = await indexer.addFolder(folderB);
    expect(afterAdd.folders.length).toBe(2);
    expect(afterAdd.totalFiles).toBe(2);

    const afterRemove = await indexer.removeFolder(folderB);
    expect(afterRemove.folders.length).toBe(1);
    expect(afterRemove.totalFiles).toBe(1);
  });
});
