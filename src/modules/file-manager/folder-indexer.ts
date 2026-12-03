import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";

export const INDEXABLE_EXTENSIONS = new Set<string>([
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".csv",
  ".json",
]);

const IGNORED_DIRS = new Set<string>([
  "node_modules",
  ".git",
  "target",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".cache",
  "__pycache__",
  ".venv",
  "venv",
  "_ai_karantina",
  "models",
  "logs",
  ".vs",
  ".idea",
  "coverage",
  "$RECYCLE.BIN",
  "System Volume Information",
]);

const MAX_FILES_PER_INDEX = 1200;
const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_DOC_CHARS = 60_000;
const CHUNK_SIZE_CHARS = 520;
const CHUNK_OVERLAP_CHARS = 80;
const MAX_CHUNKS_PER_DOC = 40;
const MAX_SCAN_DEPTH = 6;

export interface IndexedChunk {
  index: number;
  text: string;
  terms: string[];
}

export interface IndexedDocRecord {
  filePath: string;
  fileName: string;
  folder: string;
  ext: string;
  sizeBytes: number;
  mtimeMs: number;
  chunks: IndexedChunk[];
}

interface PersistedIndexFile {
  version: 1;
  folders: string[];
  updatedAt: string;
  files: Record<string, IndexedDocRecord>;
}

export interface FolderIndexStatus {
  folders: string[];
  totalFiles: number;
  totalChunks: number;
  indexing: boolean;
  lastIndexedAt: string | null;
}

export interface SemanticSearchMatch {
  filePath: string;
  fileName: string;
  folder: string;
  ext: string;
  sizeBytes: number;
  modifiedAt: string;
  score: number;
  relevancePercent: number;
  snippet: string;
  matchedTerms: string[];
  chunkIndex: number;
}

export interface SemanticSearchResponse {
  query: string;
  expandedConcepts: string[];
  totalIndexedFiles: number;
  durationMs: number;
  results: SemanticSearchMatch[];
}

const STOP_WORDS = new Set<string>([
  "yang", "dan", "di", "ke", "dari", "pada", "untuk", "dengan", "atau", "ini", "itu",
  "adalah", "akan", "tidak", "juga", "sudah", "belum", "bisa", "dapat", "dalam", "oleh",
  "sebagai", "karena", "tentang", "cari", "carikan", "file", "dokumen", "isi", "folder",
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "have",
  "has", "had", "not", "but", "you", "your", "about", "into", "find", "search", "document",
]);

/**
 * Grup konsep bilingual (Indonesia <-> Inggris) untuk pencarian berbasis makna
 * sepenuhnya lokal & instan (offline, tanpa beban RAM model embedding).
 */
const SEMANTIC_CONCEPT_GROUPS: readonly (readonly string[])[] = [
  ["skripsi", "thesis", "tugas", "akhir", "penelitian", "research", "paper", "jurnal", "journal", "bab", "chapter"],
  ["metodologi", "metode", "methodology", "method", "kuesioner", "questionnaire", "sampel", "sample", "populasi", "wawancara", "interview", "eksperimen", "experiment", "kualitatif", "kuantitatif"],
  ["kesimpulan", "conclusion", "saran", "recommendation", "hasil", "result", "temuan", "finding", "pembahasan", "discussion", "ringkasan", "summary", "abstrak", "abstract"],
  ["pendahuluan", "introduction", "latar", "belakang", "background", "rumusan", "masalah", "problem", "tujuan", "objective", "hipotesis", "hypothesis"],
  ["keuangan", "finance", "financial", "anggaran", "budget", "biaya", "cost", "expense", "invoice", "faktur", "tagihan", "bill", "pendapatan", "revenue", "laba", "profit", "pajak", "tax", "laporan", "report"],
  ["jadwal", "schedule", "rapat", "meeting", "agenda", "notulen", "minutes", "deadline", "tenggat", "kalender", "calendar", "timeline", "milestone"],
  ["kontrak", "contract", "perjanjian", "agreement", "mou", "legal", "hukum", "pasal", "clause", "kebijakan", "policy", "sop", "aturan", "regulation"],
  ["kode", "code", "program", "arsitektur", "architecture", "api", "endpoint", "database", "sql", "server", "deploy", "bug", "error", "debug", "algoritma", "algorithm"],
  ["desain", "design", "ui", "ux", "wireframe", "mockup", "prototype", "warna", "color", "tipografi", "layout", "komponen", "component"],
  ["presentasi", "presentation", "slide", "deck", "pitch", "proposal", "strategi", "strategy", "rencana", "plan", "roadmap", "bisnis", "business", "marketing", "pemasaran"],
  ["data", "dataset", "statistik", "statistics", "analisis", "analysis", "grafik", "chart", "tabel", "table", "akurasi", "accuracy", "evaluasi", "evaluation", "model", "machine", "learning"],
  ["kuliah", "lecture", "materi", "catatan", "notes", "ujian", "exam", "uts", "uas", "nilai", "grade", "mahasiswa", "student", "dosen", "lecturer"],
  ["kesehatan", "health", "medis", "medical", "obat", "medicine", "dokter", "doctor", "rumah", "sakit", "hospital", "pasien", "patient"],
];

const CONCEPT_LOOKUP = new Map<string, Set<string>>();
for (const group of SEMANTIC_CONCEPT_GROUPS) {
  for (const word of group) {
    let set = CONCEPT_LOOKUP.get(word);
    if (!set) {
      set = new Set<string>();
      CONCEPT_LOOKUP.set(word, set);
    }
    for (const peer of group) {
      if (peer !== word) set.add(peer);
    }
  }
}

export function stemToken(raw: string): string {
  let w = raw.toLowerCase().trim();
  if (w.length <= 3) return w;

  // Indonesian common suffixes
  w = w.replace(/(kannya|annya|inya|nya|kan|lah|kah|pun)$/, "");
  // Indonesian common prefixes (only strip if root remains >= 3 chars)
  if (w.length >= 6) {
    w = w.replace(/^(meng|meny|mem|men|me|peng|peny|pem|pen|ber|ter|per|di)/, "");
  }
  // English common suffixes
  if (w.length >= 5) {
    w = w.replace(/(ation|ition|ment|ness|able|ible|ing|ied|ies|ed|es|ly)$/, "");
  }
  return w.length >= 2 ? w : raw.toLowerCase();
}

export function tokenizeText(text: string): string[] {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s_-]/g, " ")
    .split(/[\s_-]+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return rawTokens;
}

export function expandSemanticTerms(queryTokens: string[]): string[] {
  const expanded = new Set<string>();
  for (const tok of queryTokens) {
    const stem = stemToken(tok);
    for (const key of [tok, stem]) {
      const peers = CONCEPT_LOOKUP.get(key);
      if (peers) {
        for (const p of peers) {
          if (!queryTokens.includes(p)) expanded.add(p);
        }
      }
    }
  }
  return Array.from(expanded).slice(0, 24);
}

function chunkText(raw: string): IndexedChunk[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) return [];

  const capped = normalized.slice(0, MAX_DOC_CHARS);
  const chunks: IndexedChunk[] = [];
  let offset = 0;
  let idx = 0;

  while (offset < capped.length && idx < MAX_CHUNKS_PER_DOC) {
    let end = Math.min(capped.length, offset + CHUNK_SIZE_CHARS);
    if (end < capped.length) {
      const lastSpace = capped.lastIndexOf(" ", end);
      if (lastSpace > offset + CHUNK_SIZE_CHARS * 0.6) {
        end = lastSpace;
      }
    }
    const slice = capped.slice(offset, end).trim();
    if (slice.length >= 10) {
      const tokens = tokenizeText(slice);
      const uniqueTerms = Array.from(
        new Set(tokens.flatMap((t) => {
          const s = stemToken(t);
          return s !== t ? [t, s] : [t];
        }))
      );
      chunks.push({ index: idx, text: slice, terms: uniqueTerms });
      idx += 1;
    }
    if (end >= capped.length) break;
    offset = Math.max(offset + 1, end - CHUNK_OVERLAP_CHARS);
  }

  return chunks;
}

async function extractFullDocumentText(filePath: string, ext: string): Promise<string> {
  if (ext === ".txt" || ext === ".md" || ext === ".csv" || ext === ".json") {
    const buf = await fs.readFile(filePath);
    return buf.subarray(0, MAX_DOC_CHARS * 2).toString("utf8");
  }

  if (ext === ".docx") {
    const zip = new AdmZip(filePath);
    const entry = zip.getEntry("word/document.xml");
    if (!entry) return "";
    const xml = entry.getData().toString("utf8");
    return xml
      .replace(/<w:p[^>]*>/g, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_DOC_CHARS);
  }

  if (ext === ".pdf") {
    const buf = await fs.readFile(filePath);
    const pdfParseModule = (await import("pdf-parse")) as unknown as {
      default?: (dataBuffer: Buffer, options?: { max?: number }) => Promise<{ text: string }>;
    };
    const pdfParse = pdfParseModule.default;
    if (typeof pdfParse !== "function") return "";
    // Parse maksimal 25 halaman pertama agar indexing tetap ringan di background
    const parsed = await pdfParse(buf, { max: 25 });
    return (parsed.text || "").slice(0, MAX_DOC_CHARS);
  }

  return "";
}

function buildHighlightedSnippet(chunkTextStr: string, matchTerms: string[]): string {
  const clean = chunkTextStr.replace(/\s+/g, " ").trim();
  if (clean.length <= 220) return clean;

  const lower = clean.toLowerCase();
  let bestPos = 0;
  for (const term of matchTerms) {
    const pos = lower.indexOf(term.toLowerCase());
    if (pos >= 0) {
      bestPos = pos;
      break;
    }
  }

  const start = Math.max(0, bestPos - 70);
  const end = Math.min(clean.length, start + 220);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export class FolderContentIndexer {
  private readonly indexPath: string;
  private folders: string[] = [];
  private files: Record<string, IndexedDocRecord> = {};
  private lastIndexedAt: string | null = null;
  private indexing = false;
  private loaded = false;

  constructor(dataDir: string, defaultFolders: string[] = []) {
    this.indexPath = path.join(dataDir, "folder-content-index.json");
    this.folders = this.normalizeFolders(defaultFolders);
  }

  private normalizeFolders(list: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of list) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const resolved = path.resolve(trimmed);
      const key = process.platform === "win32" ? resolved.toLowerCase() : resolved;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(resolved);
      }
    }
    return out;
  }

  public async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await fs.readFile(this.indexPath, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedIndexFile>;
      if (parsed && parsed.version === 1) {
        if (Array.isArray(parsed.folders) && parsed.folders.length > 0) {
          this.folders = this.normalizeFolders(parsed.folders);
        }
        if (parsed.files && typeof parsed.files === "object") {
          this.files = parsed.files;
        }
        if (typeof parsed.updatedAt === "string") {
          this.lastIndexedAt = parsed.updatedAt;
        }
      }
    } catch {
      // Belum ada index tersimpan; gunakan default folders (misal Documents jika ada)
      if (this.folders.length === 0) {
        const docsDir = path.join(os.homedir(), "Documents");
        try {
          const st = await fs.stat(docsDir);
          if (st.isDirectory()) {
            this.folders = [docsDir];
          }
        } catch {}
      }
    }
  }

  private async persist(): Promise<void> {
    const dir = path.dirname(this.indexPath);
    await fs.mkdir(dir, { recursive: true });
    const payload: PersistedIndexFile = {
      version: 1,
      folders: this.folders,
      updatedAt: this.lastIndexedAt ?? new Date().toISOString(),
      files: this.files,
    };
    const tmpPath = `${this.indexPath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(payload), "utf8");
    await fs.rename(tmpPath, this.indexPath);
  }

  public async getStatus(): Promise<FolderIndexStatus> {
    await this.ensureLoaded();
    let totalChunks = 0;
    const fileEntries = Object.values(this.files);
    for (const rec of fileEntries) {
      totalChunks += rec.chunks.length;
    }
    return {
      folders: [...this.folders],
      totalFiles: fileEntries.length,
      totalChunks,
      indexing: this.indexing,
      lastIndexedAt: this.lastIndexedAt,
    };
  }

  public async addFolder(folderPath: string): Promise<FolderIndexStatus> {
    await this.ensureLoaded();
    const resolved = path.resolve(folderPath.trim());
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      throw new Error(`Path bukan folder valid: ${resolved}`);
    }
    this.folders = this.normalizeFolders([...this.folders, resolved]);
    await this.persist();
    await this.rebuild(false);
    return this.getStatus();
  }

  public async removeFolder(folderPath: string): Promise<FolderIndexStatus> {
    await this.ensureLoaded();
    const resolved = path.resolve(folderPath.trim());
    const targetKey = process.platform === "win32" ? resolved.toLowerCase() : resolved;
    this.folders = this.folders.filter((f) => {
      const k = process.platform === "win32" ? f.toLowerCase() : f;
      return k !== targetKey;
    });
    for (const [fp, rec] of Object.entries(this.files)) {
      const recFolderKey = process.platform === "win32" ? rec.folder.toLowerCase() : rec.folder;
      if (recFolderKey === targetKey) {
        delete this.files[fp];
      }
    }
    await this.persist();
    return this.getStatus();
  }

  private async collectCandidateFiles(rootDir: string): Promise<string[]> {
    const found: string[] = [];
    const queue: Array<{ dir: string; depth: number }> = [{ dir: rootDir, depth: 0 }];

    while (queue.length > 0 && found.length < MAX_FILES_PER_INDEX) {
      const current = queue.shift();
      if (!current) break;

      let entries;
      try {
        entries = await fs.readdir(current.dir, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (found.length >= MAX_FILES_PER_INDEX) break;
        const full = path.join(current.dir, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < MAX_SCAN_DEPTH && !IGNORED_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
            queue.push({ dir: full, depth: current.depth + 1 });
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (INDEXABLE_EXTENSIONS.has(ext)) {
            found.push(full);
          }
        }
      }
    }
    return found;
  }

  public async rebuild(force = false): Promise<FolderIndexStatus> {
    await this.ensureLoaded();
    if (this.indexing) {
      return this.getStatus();
    }

    this.indexing = true;
    try {
      const activePaths = new Set<string>();
      const nextFiles: Record<string, IndexedDocRecord> = force ? {} : { ...this.files };

      for (const folder of this.folders) {
        let stat;
        try {
          stat = await fs.stat(folder);
          if (!stat.isDirectory()) continue;
        } catch {
          continue;
        }

        const candidates = await this.collectCandidateFiles(folder);
        for (const filePath of candidates) {
          activePaths.add(filePath);
          try {
            const fStat = await fs.stat(filePath);
            if (!fStat.isFile() || fStat.size === 0 || fStat.size > MAX_FILE_SIZE_BYTES) {
              continue;
            }
            const existing = nextFiles[filePath];
            if (
              !force &&
              existing &&
              existing.mtimeMs === fStat.mtimeMs &&
              existing.sizeBytes === fStat.size
            ) {
              continue;
            }

            const ext = path.extname(filePath).toLowerCase();
            const rawText = await extractFullDocumentText(filePath, ext);
            const chunks = chunkText(rawText);
            if (chunks.length > 0) {
              nextFiles[filePath] = {
                filePath,
                fileName: path.basename(filePath),
                folder,
                ext,
                sizeBytes: fStat.size,
                mtimeMs: fStat.mtimeMs,
                chunks,
              };
            }
          } catch {
            // Lewati file terenkripsi/terkunci/korup tanpa menghentikan indexer
          }
          // Yield ke event loop agar Dynamic Island tetap mulus
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      }

      // Bersihkan entri file yang sudah dihapus atau tidak lagi berada di folder terdaftar
      for (const existingPath of Object.keys(nextFiles)) {
        if (!activePaths.has(existingPath)) {
          delete nextFiles[existingPath];
        }
      }

      this.files = nextFiles;
      this.lastIndexedAt = new Date().toISOString();
      await this.persist();
    } finally {
      this.indexing = false;
    }

    return this.getStatus();
  }

  public async search(
    query: string,
    options: { limit?: number; ext?: string; folder?: string } = {}
  ): Promise<SemanticSearchResponse> {
    const startMs = Date.now();
    await this.ensureLoaded();

    const cleanQuery = query.trim();
    const limit = Math.max(1, Math.min(30, options.limit ?? 10));
    const allDocs = Object.values(this.files);

    if (!cleanQuery) {
      return {
        query: "",
        expandedConcepts: [],
        totalIndexedFiles: allDocs.length,
        durationMs: Date.now() - startMs,
        results: [],
      };
    }

    const queryTokens = tokenizeText(cleanQuery);
    const queryStems = Array.from(new Set(queryTokens.map(stemToken)));
    const expandedConcepts = expandSemanticTerms(queryTokens);
    const expandedStems = Array.from(new Set(expandedConcepts.map(stemToken)));
    const lowerQuery = cleanQuery.toLowerCase();

    const filterExt = options.ext ? (options.ext.startsWith(".") ? options.ext.toLowerCase() : `.${options.ext.toLowerCase()}`) : null;
    const filterFolder = options.folder ? path.resolve(options.folder).toLowerCase() : null;

    const scored: Array<{ doc: IndexedDocRecord; chunk: IndexedChunk; score: number; matched: string[] }> = [];

    for (const doc of allDocs) {
      if (filterExt && doc.ext !== filterExt) continue;
      if (filterFolder && doc.folder.toLowerCase() !== filterFolder) continue;

      const lowerFileName = doc.fileName.toLowerCase();
      let fileNameBonus = 0;
      const fileMatchedTerms = new Set<string>();

      if (lowerFileName.includes(lowerQuery)) {
        fileNameBonus += 4.0;
        fileMatchedTerms.add(cleanQuery);
      } else {
        for (const qt of queryTokens) {
          if (lowerFileName.includes(qt)) {
            fileNameBonus += 1.6;
            fileMatchedTerms.add(qt);
          }
        }
        for (const exp of expandedConcepts) {
          if (lowerFileName.includes(exp)) {
            fileNameBonus += 0.8;
            fileMatchedTerms.add(exp);
          }
        }
      }

      let bestChunk: IndexedChunk | null = null;
      let bestChunkScore = 0;
      let bestChunkMatched: string[] = [];

      for (const chunk of doc.chunks) {
        const termSet = new Set(chunk.terms);
        const lowerChunk = chunk.text.toLowerCase();
        let score = 0;
        const matched = new Set<string>(fileMatchedTerms);

        // 1. Exact phrase match bonus
        if (lowerQuery.length >= 4 && lowerChunk.includes(lowerQuery)) {
          score += 5.0;
          matched.add(cleanQuery);
        }

        // 2. Direct token & stem matches
        let directHits = 0;
        for (const qt of queryTokens) {
          if (termSet.has(qt) || lowerChunk.includes(qt)) {
            score += 3.0;
            directHits += 1;
            matched.add(qt);
          }
        }
        for (const qs of queryStems) {
          if (!queryTokens.includes(qs) && termSet.has(qs)) {
            score += 2.0;
            directHits += 1;
            matched.add(qs);
          }
        }

        // 3. Semantic concept expansion matches (bilingual meaning match!)
        let semanticHits = 0;
        for (const exp of expandedConcepts) {
          if (termSet.has(exp) || lowerChunk.includes(exp)) {
            score += 1.45;
            semanticHits += 1;
            matched.add(exp);
          }
        }
        for (const es of expandedStems) {
          if (!expandedConcepts.includes(es) && termSet.has(es)) {
            score += 1.0;
            semanticHits += 1;
            matched.add(es);
          }
        }

        // Multi-term coverage boost
        if (queryTokens.length >= 2 && directHits >= 2) {
          score *= 1.25;
        } else if (directHits === 0 && semanticHits >= 2) {
          score *= 1.15;
        }

        const totalScore = score + fileNameBonus;
        if (totalScore > bestChunkScore) {
          bestChunkScore = totalScore;
          bestChunk = chunk;
          bestChunkMatched = Array.from(matched).slice(0, 6);
        }
      }

      if (bestChunk && bestChunkScore >= 1.2) {
        scored.push({
          doc,
          chunk: bestChunk,
          score: bestChunkScore,
          matched: bestChunkMatched,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const maxScore = scored[0]?.score ?? 1;

    const results: SemanticSearchMatch[] = scored.slice(0, limit).map((item) => ({
      filePath: item.doc.filePath,
      fileName: item.doc.fileName,
      folder: item.doc.folder,
      ext: item.doc.ext,
      sizeBytes: item.doc.sizeBytes,
      modifiedAt: new Date(item.doc.mtimeMs).toISOString(),
      score: Number(item.score.toFixed(2)),
      relevancePercent: Math.min(99, Math.max(15, Math.round((item.score / Math.max(maxScore, 4)) * 98))),
      snippet: buildHighlightedSnippet(item.chunk.text, item.matched),
      matchedTerms: item.matched,
      chunkIndex: item.chunk.index,
    }));

    return {
      query: cleanQuery,
      expandedConcepts: expandedConcepts.slice(0, 8),
      totalIndexedFiles: allDocs.length,
      durationMs: Date.now() - startMs,
      results,
    };
  }
}
