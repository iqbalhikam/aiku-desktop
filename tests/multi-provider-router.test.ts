import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AppConfigSchema, LlmConfigSchema } from "../src/config/schema.js";
import type { LlmInferenceClient } from "../src/core/llm/llama-engine.js";
import {
  MultiProviderAiOrchestrator,
  PROVIDER_CATALOG,
  detectProviderFromApiKey,
  maskApiKey,
  normalizeProviderPool,
} from "../src/core/llm/multi-provider-router.js";
import { AiKuRpcWorker } from "../src/rpc/worker.js";

function createMockLocalEngine(reply = "Jawaban dari model GGUF lokal."): LlmInferenceClient & {
  chatCalls: number;
  isLargeCapableModel: () => boolean;
} {
  const mock = {
    chatCalls: 0,
    isLargeCapableModel: () => false,
    async suggestCategory() {
      return {
        category: "Dokumen",
        suggestedFileName: "dokumen-rapi.pdf",
        confidence: 0.92,
        reason: "Mock local organizer",
      };
    },
    async parseSearchQuery() {
      return { keywords: ["dokumen"] };
    },
    async chat(params: { onToken?: (chunk: string) => void }) {
      mock.chatCalls += 1;
      params.onToken?.(reply);
      return reply;
    },
  };
  return mock;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Multi-Provider & Multi-Key AI Orchestrator", () => {
  it("mendukung seluruh 18 provider di katalog dan menjaga kompatibilitas geminiApiKey lama", () => {
    expect(PROVIDER_CATALOG.length).toBeGreaterThanOrEqual(18);

    const legacyCfg = LlmConfigSchema.parse({
      geminiApiKey: "AIzaSyLegacyGeminiKey1234567890",
      aiMode: "hybrid",
    });
    const pool = normalizeProviderPool(legacyCfg);
    expect(pool).toHaveLength(1);
    expect(pool[0]?.id).toBe("legacy_gemini_default");
    expect(pool[0]?.provider).toBe("gemini");

    const masked = maskApiKey("AIzaSyLegacyGeminiKey1234567890");
    expect(masked).not.toContain("LegacyGeminiKey");
    expect(masked).toContain("AIza");
  });

  it("mendeteksi provider secara otomatis dari berbagai prefix API Key populer", () => {
    expect(detectProviderFromApiKey("AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz12345").provider).toBe("gemini");
    expect(detectProviderFromApiKey("gsk_abcdefghijklmnopqrstuvwxyz123456").provider).toBe("groq");
    expect(detectProviderFromApiKey("sk-or-v1-99887766554433221100abcdef").provider).toBe("openrouter");
    expect(detectProviderFromApiKey("sk-ant-api03-abcdefghijklmnopqrstuvwxyz").provider).toBe("anthropic");
    expect(detectProviderFromApiKey("xai-abcdefghijklmnopqrstuvwxyz123456").provider).toBe("xai");
    expect(detectProviderFromApiKey("pplx-abcdefghijklmnopqrstuvwxyz123456").provider).toBe("perplexity");
    expect(detectProviderFromApiKey("sk-0123456789abcdef0123456789abcdef").provider).toBe("deepseek");
    expect(detectProviderFromApiKey("sk-proj-abcdefghijklmnopqrstuvwxyz123456").provider).toBe("openai");
  });

  it("melakukan failover otomatis (P1 -> P2) saat key utama terkena HTTP 429 dan menandai cooldown", async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes("api.groq.com")) {
        return jsonResponse({ error: { message: "Rate limit exceeded" } }, 429);
      }
      if (url.includes("api.anthropic.com")) {
        return jsonResponse({
          content: [{ type: "text", text: "Berhasil dijawab oleh Claude cadangan!" }],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const cfg = LlmConfigSchema.parse({
      aiMode: "cloud",
      routingStrategy: "priority",
      providers: [
        {
          id: "k_groq_1",
          provider: "groq",
          label: "Groq Utama",
          apiKey: "gsk_primary_key_123456789",
          model: "llama-3.3-70b-versatile",
          priority: 1,
          roleTag: "fast",
        },
        {
          id: "k_claude_2",
          provider: "anthropic",
          label: "Claude Backup",
          apiKey: "sk-ant-backup-key-123456789",
          model: "claude-3-5-haiku-latest",
          priority: 5,
          roleTag: "coding",
        },
      ],
    });

    const localEngine = createMockLocalEngine();
    const router = new MultiProviderAiOrchestrator({
      llmConfig: cfg,
      localEngine,
      fetchImpl: mockFetch,
    });

    const reply = await router.chat({
      message: "Jelaskan arsitektur event loop Node.js secara singkat",
      history: [],
      sandboxContextSummary: "Test sandbox",
    });

    expect(reply).toContain("Claude cadangan");
    expect(calledUrls).toHaveLength(2);
    expect(localEngine.chatCalls).toBe(0);

    const meta = router.getLastChatMeta();
    expect(meta?.provider).toBe("anthropic");
    expect(meta?.failoverCount).toBe(1);

    const summaries = router.listMaskedProviderSummaries();
    const groqSummary = summaries.find((s) => s.id === "k_groq_1");
    const claudeSummary = summaries.find((s) => s.id === "k_claude_2");
    expect(groqSummary?.inCooldown).toBe(true);
    expect(groqSummary?.failCount).toBe(1);
    expect(claudeSummary?.healthy).toBe(true);
    expect(claudeSummary?.successCount).toBe(1);
  });

  it("membagi beban secara merata dengan strategi round_robin lintas banyak API key", async () => {
    const hitAuthHeaders: string[] = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization") ?? "";
      hitAuthHeaders.push(auth);
      return jsonResponse({
        choices: [{ message: { content: `Balasan dari ${auth.slice(-6)}` } }],
      });
    };

    const cfg = LlmConfigSchema.parse({
      aiMode: "cloud",
      routingStrategy: "round_robin",
      providers: [
        {
          id: "rr_1",
          provider: "groq",
          label: "Groq #1",
          apiKey: "gsk_key_alpha_0001",
          model: "llama-3.1-8b-instant",
          priority: 10,
        },
        {
          id: "rr_2",
          provider: "openai",
          label: "OpenAI #2",
          apiKey: "sk-proj-key-beta-0002",
          model: "gpt-4o-mini",
          priority: 10,
        },
        {
          id: "rr_3",
          provider: "openrouter",
          label: "OpenRouter #3",
          apiKey: "sk-or-v1-key-gamma-0003",
          model: "openrouter/auto",
          priority: 10,
        },
      ],
    });

    const router = new MultiProviderAiOrchestrator({
      llmConfig: cfg,
      localEngine: createMockLocalEngine(),
      fetchImpl: mockFetch,
    });

    await router.chat({ message: "Pertanyaan 1", history: [], sandboxContextSummary: "" });
    await router.chat({ message: "Pertanyaan 2", history: [], sandboxContextSummary: "" });
    await router.chat({ message: "Pertanyaan 3", history: [], sandboxContextSummary: "" });

    expect(hitAuthHeaders).toEqual([
      "Bearer gsk_key_alpha_0001",
      "Bearer sk-proj-key-beta-0002",
      "Bearer sk-or-v1-key-gamma-0003",
    ]);
  });

  it("memilih provider spesialis secara cerdas pada strategi smart_task", () => {
    const cfg = LlmConfigSchema.parse({
      aiMode: "cloud",
      routingStrategy: "smart_task",
      providers: [
        {
          id: "st_fast",
          provider: "groq",
          label: "Groq Cepat",
          apiKey: "gsk_fast_12345678",
          model: "llama-3.1-8b-instant",
          priority: 5,
          roleTag: "fast",
        },
        {
          id: "st_code",
          provider: "deepseek",
          label: "DeepSeek Coder",
          apiKey: "sk-0123456789abcdef0123456789abcdef",
          model: "deepseek-chat",
          priority: 10,
          roleTag: "coding",
        },
        {
          id: "st_web",
          provider: "perplexity",
          label: "Perplexity Web",
          apiKey: "pplx-web-1234567890",
          model: "sonar",
          priority: 15,
          roleTag: "research",
        },
      ],
    });

    const router = new MultiProviderAiOrchestrator({
      llmConfig: cfg,
      localEngine: createMockLocalEngine(),
    });

    const codingQueue = router.buildCandidateQueue({
      prompt: "Tolong refactor fungsi TypeScript async/await yang bug ini",
    });
    expect(codingQueue[0]?.id).toBe("st_code");

    const webQueue = router.buildCandidateQueue({
      prompt: "Berapa kurs dollar hari ini dan berita terbaru teknologi 2026?",
    });
    expect(webQueue[0]?.id).toBe("st_web");
  });

  it("menggabungkan beberapa provider secara paralel pada mode ensemble dan fallback ke lokal pada mode hybrid", async () => {
    let callCount = 0;
    const mockEnsembleFetch: typeof fetch = async (input) => {
      callCount += 1;
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com")) {
        return jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text:
                      callCount >= 3
                        ? "Sintesis Konsensus: Gunakan indeks komposit pada kolom (user_id, created_at)."
                        : "Analisis Gemini: Indeks komposit mempercepat query urutan waktu.",
                  },
                ],
              },
            },
          ],
        });
      }
      return jsonResponse({
        choices: [{ message: { content: "Analisis Groq: Hindari OFFSET besar, gunakan keyset pagination." } }],
      });
    };

    const ensembleCfg = LlmConfigSchema.parse({
      aiMode: "cloud",
      routingStrategy: "ensemble",
      providers: [
        {
          id: "ens_gemini",
          provider: "gemini",
          label: "Gemini",
          apiKey: "AIzaSyEnsembleGemini123456789",
          model: "gemini-2.5-flash",
          priority: 1,
        },
        {
          id: "ens_groq",
          provider: "groq",
          label: "Groq",
          apiKey: "gsk_ensemble_groq_123456789",
          model: "llama-3.3-70b-versatile",
          priority: 2,
        },
      ],
    });

    const router = new MultiProviderAiOrchestrator({
      llmConfig: ensembleCfg,
      localEngine: createMockLocalEngine(),
      fetchImpl: mockEnsembleFetch,
    });

    const consensus = await router.chat({
      message: "Bagaimana cara optimasi query PostgreSQL yang lambat?",
      history: [],
      sandboxContextSummary: "",
    });
    expect(consensus).toContain("Sintesis Konsensus");
    expect(router.getLastChatMeta()?.engineKind).toBe("ensemble");

    // Uji Hybrid Fallback ke GGUF Lokal saat seluruh cloud gagal (mis. internet putus)
    const localMock = createMockLocalEngine("Fallback GGUF Lokal berhasil menjawab!");
    const hybridRouter = new MultiProviderAiOrchestrator({
      llmConfig: LlmConfigSchema.parse({
        ...ensembleCfg,
        aiMode: "hybrid",
        routingStrategy: "priority",
      }),
      localEngine: localMock,
      fetchImpl: async () => {
        throw new Error("ENOTFOUND offline network");
      },
    });

    const fallbackReply = await hybridRouter.chat({
      message: "Jelaskan perbedaan TCP dan UDP secara mendalam",
      history: [],
      sandboxContextSummary: "",
    });
    expect(fallbackReply).toBe("Fallback GGUF Lokal berhasil menjawab!");
    expect(localMock.chatCalls).toBe(1);
    expect(hybridRouter.getLastChatMeta()?.engineKind).toBe("local");
  });

  it("mendukung streaming SSE OpenAI-compatible beserta reasoning_content <think>", async () => {
    const ssePayload = [
      'data: {"choices":[{"delta":{"reasoning_content":"Langkah 1: hitung 18% dari 2.450.000."}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"Hasilnya adalah **441.000**."}}]}\n\n',
      "data: [DONE]\n\n",
    ].join("");

    const mockSseFetch: typeof fetch = async () =>
      new Response(ssePayload, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });

    const cfg = LlmConfigSchema.parse({
      aiMode: "cloud",
      routingStrategy: "priority",
      providers: [
        {
          id: "ds_1",
          provider: "deepseek",
          label: "DeepSeek R1",
          apiKey: "sk-0123456789abcdef0123456789abcdef",
          model: "deepseek-reasoner",
          priority: 1,
        },
      ],
    });

    const streamedChunks: string[] = [];
    const router = new MultiProviderAiOrchestrator({
      llmConfig: cfg,
      localEngine: createMockLocalEngine(),
      fetchImpl: mockSseFetch,
    });

    const finalReply = await router.chat({
      message: "Berapa 18% dari 2.450.000?",
      history: [],
      sandboxContextSummary: "",
      enableThinking: true,
      onToken: (chunk) => streamedChunks.push(chunk),
    });

    expect(streamedChunks.join("")).toContain("<think>");
    expect(streamedChunks.join("")).toContain("</think>");
    expect(finalReply).toContain("441.000");
  });

  it("menerima payload draft lengkap pada RPC testAiProvider, upsertAiProvider, dan bulkImportAiKeys", async () => {
    const baseTmpRoot = path.resolve(process.cwd(), ".test-tmp");
    await fs.mkdir(baseTmpRoot, { recursive: true });
    const tmpDir = await fs.mkdtemp(path.join(baseTmpRoot, "aiku-rpc-test-"));
    try {
      const cfgPath = path.join(tmpDir, "aiku.config.json");
      const appCfg = AppConfigSchema.parse({
        allowedDirectories: [tmpDir],
        historyLogPath: path.join(tmpDir, "history.jsonl"),
        llm: {
          modelsDir: path.join(tmpDir, "models"),
          aiMode: "offline",
        },
      });
      await fs.writeFile(cfgPath, JSON.stringify(appCfg, null, 2), "utf8");

      const worker = new AiKuRpcWorker(appCfg, cfgPath);

      // Pastikan payload draft UI lengkap (termasuk label, roleTag, priority) lolos skema strict tanpa unrecognized_keys
      const draftRes = await worker.handleRequest(
        JSON.stringify({
          id: 1,
          method: "upsertAiProvider",
          params: {
            provider: "groq",
            label: "Groq Akun 1",
            apiKey: "gsk_test_valid_schema_1234567890",
            model: "llama-3.3-70b-versatile",
            roleTag: "fast",
            priority: 10,
            enabled: true,
          },
        })
      );
      expect(draftRes.ok).toBe(true);

      // Pastikan testAiProvider menerima seluruh field draft UI (label, roleTag, priority) tanpa error Zod unrecognized_keys
      const testSchemaRes = await worker.handleRequest(
        JSON.stringify({
          id: 2,
          method: "testAiProvider",
          params: {
            provider: "ollama",
            label: "Ollama Lokal",
            apiKey: "",
            model: "qwen2.5:7b",
            roleTag: "all",
            priority: 10,
            baseUrl: "http://127.0.0.1:65534/v1",
          },
        })
      );
      expect(testSchemaRes.ok).toBe(true);

      const bulkRes = await worker.handleRequest(
        JSON.stringify({
          id: 3,
          method: "bulkImportAiKeys",
          params: {
            rawText: "AIzaSyBulkTestGeminiKey123456\nOpenRouter Backup | sk-or-v1-bulktest987654321",
          },
        })
      );
      expect(bulkRes.ok).toBe(true);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
