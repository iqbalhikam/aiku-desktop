import type {
  AiCustomApiFormat,
  AiProviderKeyEntry,
  AiProviderType,
  AiRoleTag,
  AiRoutingStrategy,
  LlmConfig,
} from "../../config/schema.js";
import { PASSIVE_DATA_SYSTEM_DIRECTIVE } from "../security/prompt-guard.js";
import {
  type AiFileSuggestion,
  AiFileSuggestionSchema,
  type SearchFilter,
  SearchFilterSchema,
} from "../security/schemas.js";
import { needsLiveWebInfo } from "../web/live-search.js";
import {
  type ChatHistoryTurn,
  type LlmInferenceClient,
  STATIC_CHAT_SYSTEM_PROMPT,
} from "./llama-engine.js";

export interface ProviderModelPreset {
  id: string;
  label: string;
  roleHint: AiRoleTag;
}

export interface ProviderCatalogMeta {
  provider: AiProviderType;
  name: string;
  shortName: string;
  apiFormat: AiCustomApiFormat;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  keyPrefixHint: string;
  supportsWebGrounding: boolean;
  defaultRole: AiRoleTag;
  models: readonly ProviderModelPreset[];
}

export const PROVIDER_CATALOG: readonly ProviderCatalogMeta[] = [
  {
    provider: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    apiFormat: "gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/models",
    requiresApiKey: true,
    keyPrefixHint: "AIza...",
    supportsWebGrounding: true,
    defaultRole: "research",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Cepat & Search)", roleHint: "all" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Penalaran Mendalam)", roleHint: "coding" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (Ringan)", roleHint: "fast" },
    ],
  },
  {
    provider: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    keyPrefixHint: "sk-proj-...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini (Cepat & Hemat)", roleHint: "fast" },
      { id: "gpt-4o", label: "GPT-4o (Flagship Serbabisa)", roleHint: "all" },
      { id: "gpt-4.1", label: "GPT-4.1 (Koding & Analisis)", roleHint: "coding" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini (Seimbang)", roleHint: "all" },
      { id: "o4-mini", label: "o4-mini (Reasoning)", roleHint: "coding" },
    ],
  },
  {
    provider: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    apiFormat: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    requiresApiKey: true,
    keyPrefixHint: "sk-ant-...",
    supportsWebGrounding: false,
    defaultRole: "coding",
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4 (Terbaik Koding)", roleHint: "coding" },
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet (Hybrid Thinking)", roleHint: "coding" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku (Instan)", roleHint: "fast" },
    ],
  },
  {
    provider: "groq",
    name: "Groq LPU",
    shortName: "Groq",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresApiKey: true,
    keyPrefixHint: "gsk_...",
    supportsWebGrounding: false,
    defaultRole: "fast",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Super Cepat)", roleHint: "all" },
      { id: "qwen-qwq-32b", label: "Qwen QwQ 32B (Reasoning)", roleHint: "coding" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant (~800 tok/s)", roleHint: "fast" },
      { id: "gemma2-9b-it", label: "Gemma 2 9B IT", roleHint: "fast" },
    ],
  },
  {
    provider: "openrouter",
    name: "OpenRouter (300+ Model)",
    shortName: "OpenRouter",
    apiFormat: "openai",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    keyPrefixHint: "sk-or-v1-...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "openrouter/auto", label: "OpenRouter Auto (Pilih Terbaik)", roleHint: "all" },
      { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (Free Tier)", roleHint: "coding" },
      { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 Reasoning (Free Tier)", roleHint: "coding" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Free Tier)", roleHint: "all" },
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (via OpenRouter)", roleHint: "fast" },
      { id: "anthropic/claude-3.7-sonnet", label: "Claude 3.7 Sonnet (via OpenRouter)", roleHint: "coding" },
    ],
  },
  {
    provider: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.deepseek.com",
    requiresApiKey: true,
    keyPrefixHint: "sk-...",
    supportsWebGrounding: false,
    defaultRole: "coding",
    models: [
      { id: "deepseek-chat", label: "DeepSeek V3 Chat (Cerdas & Ekonomis)", roleHint: "all" },
      { id: "deepseek-reasoner", label: "DeepSeek R1 Reasoner (Deep Think)", roleHint: "coding" },
    ],
  },
  {
    provider: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    requiresApiKey: true,
    keyPrefixHint: "API Key Mistral...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "mistral-small-latest", label: "Mistral Small (Cepat)", roleHint: "fast" },
      { id: "mistral-large-latest", label: "Mistral Large (Flagship)", roleHint: "all" },
      { id: "codestral-latest", label: "Codestral (Spesialis Kode)", roleHint: "coding" },
    ],
  },
  {
    provider: "xai",
    name: "xAI (Grok)",
    shortName: "Grok",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.x.ai/v1",
    requiresApiKey: true,
    keyPrefixHint: "xai-...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "grok-3-mini", label: "Grok 3 Mini (Cepat & Tajam)", roleHint: "fast" },
      { id: "grok-3", label: "Grok 3 (Flagship)", roleHint: "all" },
    ],
  },
  {
    provider: "perplexity",
    name: "Perplexity Sonar",
    shortName: "Perplexity",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.perplexity.ai",
    requiresApiKey: true,
    keyPrefixHint: "pplx-...",
    supportsWebGrounding: true,
    defaultRole: "research",
    models: [
      { id: "sonar", label: "Sonar Live Web Search", roleHint: "research" },
      { id: "sonar-pro", label: "Sonar Pro Deep Research", roleHint: "research" },
      { id: "sonar-reasoning", label: "Sonar Reasoning + Web", roleHint: "research" },
    ],
  },
  {
    provider: "cerebras",
    name: "Cerebras Wafer-Scale",
    shortName: "Cerebras",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.cerebras.ai/v1",
    requiresApiKey: true,
    keyPrefixHint: "csk-...",
    supportsWebGrounding: false,
    defaultRole: "fast",
    models: [
      { id: "llama-3.3-70b", label: "Llama 3.3 70B (~2000 tok/s)", roleHint: "fast" },
      { id: "qwen-3-32b", label: "Qwen 3 32B", roleHint: "coding" },
    ],
  },
  {
    provider: "together",
    name: "Together AI",
    shortName: "Together",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.together.xyz/v1",
    requiresApiKey: true,
    keyPrefixHint: "tgp_v1_...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "meta-llama/Llama-3.3-70B-Instruct-Turbo", label: "Llama 3.3 70B Turbo", roleHint: "all" },
      { id: "Qwen/Qwen2.5-72B-Instruct-Turbo", label: "Qwen 2.5 72B Turbo", roleHint: "coding" },
    ],
  },
  {
    provider: "fireworks",
    name: "Fireworks AI",
    shortName: "Fireworks",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.fireworks.ai/inference/v1",
    requiresApiKey: true,
    keyPrefixHint: "fw_...",
    supportsWebGrounding: false,
    defaultRole: "fast",
    models: [
      { id: "accounts/fireworks/models/llama-v3p3-70b-instruct", label: "Llama 3.3 70B", roleHint: "all" },
      { id: "accounts/fireworks/models/deepseek-v3", label: "DeepSeek V3", roleHint: "coding" },
    ],
  },
  {
    provider: "cohere",
    name: "Cohere",
    shortName: "Cohere",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.cohere.ai/compatibility/v1",
    requiresApiKey: true,
    keyPrefixHint: "API Key Cohere...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "command-a-03-2025", label: "Command A (Flagship)", roleHint: "all" },
      { id: "command-r7b-12-2024", label: "Command R7B (Cepat)", roleHint: "fast" },
    ],
  },
  {
    provider: "nvidia",
    name: "NVIDIA NIM",
    shortName: "NVIDIA",
    apiFormat: "openai",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    requiresApiKey: true,
    keyPrefixHint: "nvapi-...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B NIM", roleHint: "all" },
      { id: "deepseek-ai/deepseek-r1", label: "DeepSeek R1 NIM", roleHint: "coding" },
    ],
  },
  {
    provider: "github",
    name: "GitHub Models / Azure AI",
    shortName: "GitHub AI",
    apiFormat: "openai",
    defaultBaseUrl: "https://models.inference.ai.azure.com",
    requiresApiKey: true,
    keyPrefixHint: "github_pat_...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini (GitHub Models)", roleHint: "fast" },
      { id: "gpt-4o", label: "GPT-4o (GitHub Models)", roleHint: "all" },
      { id: "DeepSeek-R1", label: "DeepSeek R1 (GitHub Models)", roleHint: "coding" },
    ],
  },
  {
    provider: "ollama",
    name: "Ollama (Server Lokal)",
    shortName: "Ollama",
    apiFormat: "openai",
    defaultBaseUrl: "http://127.0.0.1:11434/v1",
    requiresApiKey: false,
    keyPrefixHint: "Opsional (kosongkan)",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "qwen3:4b", label: "qwen3:4b (Ollama Lokal)", roleHint: "all" },
      { id: "qwen2.5-coder:7b", label: "qwen2.5-coder:7b (Ollama)", roleHint: "coding" },
      { id: "llama3.2:3b", label: "llama3.2:3b (Ollama)", roleHint: "fast" },
      { id: "gemma3:4b", label: "gemma3:4b (Ollama)", roleHint: "all" },
    ],
  },
  {
    provider: "lmstudio",
    name: "LM Studio (Server Lokal)",
    shortName: "LM Studio",
    apiFormat: "openai",
    defaultBaseUrl: "http://127.0.0.1:1234/v1",
    requiresApiKey: false,
    keyPrefixHint: "Opsional (lm-studio)",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "local-model", label: "Model Aktif di LM Studio", roleHint: "all" },
    ],
  },
  {
    provider: "custom",
    name: "Custom Endpoint (Universal)",
    shortName: "Custom API",
    apiFormat: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresApiKey: false,
    keyPrefixHint: "API Key / Bearer Token...",
    supportsWebGrounding: false,
    defaultRole: "all",
    models: [
      { id: "gpt-4o-mini", label: "Custom Model ID", roleHint: "all" },
    ],
  },
];

const CATALOG_MAP = new Map<AiProviderType, ProviderCatalogMeta>(
  PROVIDER_CATALOG.map((item) => [item.provider, item])
);

export function getProviderMeta(provider: AiProviderType): ProviderCatalogMeta {
  return CATALOG_MAP.get(provider) ?? PROVIDER_CATALOG[0]!;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "Tanpa Kunci (Lokal)";
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 3)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

/**
 * Deteksi cerdas provider & model default berdasarkan prefix API key
 * untuk memudahkan Bulk Import banyak API key dari berbagai provider sekaligus!
 */
export function detectProviderFromApiKey(rawKey: string): {
  provider: AiProviderType;
  defaultModel: string;
  shortName: string;
} {
  const key = rawKey.trim();
  if (/^AIza[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "gemini", defaultModel: "gemini-2.5-flash", shortName: "Gemini" };
  }
  if (/^gsk_[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "groq", defaultModel: "llama-3.3-70b-versatile", shortName: "Groq" };
  }
  if (/^sk-or-v1-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "openrouter", defaultModel: "openrouter/auto", shortName: "OpenRouter" };
  }
  if (/^sk-ant-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return {
      provider: "anthropic",
      defaultModel: "claude-sonnet-4-20250514",
      shortName: "Claude",
    };
  }
  if (/^xai-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "xai", defaultModel: "grok-3-mini", shortName: "Grok" };
  }
  if (/^pplx-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "perplexity", defaultModel: "sonar", shortName: "Perplexity" };
  }
  if (/^csk-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "cerebras", defaultModel: "llama-3.3-70b", shortName: "Cerebras" };
  }
  if (/^fw_[0-9A-Za-z_-]{12,}$/.test(key)) {
    return {
      provider: "fireworks",
      defaultModel: "accounts/fireworks/models/llama-v3p3-70b-instruct",
      shortName: "Fireworks",
    };
  }
  if (/^nvapi-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return {
      provider: "nvidia",
      defaultModel: "meta/llama-3.3-70b-instruct",
      shortName: "NVIDIA",
    };
  }
  if (/^(?:github_pat_|ghp_)[0-9A-Za-z_]{16,}$/.test(key)) {
    return { provider: "github", defaultModel: "gpt-4o-mini", shortName: "GitHub AI" };
  }
  if (/^tgp_v1_[0-9A-Za-z_-]{16,}$/.test(key)) {
    return {
      provider: "together",
      defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
      shortName: "Together",
    };
  }
  if (/^sk-(?:proj-|svcacct-)[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "openai", defaultModel: "gpt-4o-mini", shortName: "OpenAI" };
  }
  if (/^sk-[0-9a-f]{28,40}$/i.test(key)) {
    return { provider: "deepseek", defaultModel: "deepseek-chat", shortName: "DeepSeek" };
  }
  if (/^sk-[0-9A-Za-z_-]{16,}$/.test(key)) {
    return { provider: "openai", defaultModel: "gpt-4o-mini", shortName: "OpenAI" };
  }
  return { provider: "openrouter", defaultModel: "openrouter/auto", shortName: "Cloud API" };
}

/**
 * Menggabungkan daftar `providers` baru dengan `geminiApiKey` warisan (jika ada)
 * sehingga konfigurasi lama 100% kompatibel tanpa kehilangan kunci.
 */
export function normalizeProviderPool(llmConfig: LlmConfig): AiProviderKeyEntry[] {
  const entries = [...(llmConfig.providers ?? [])];
  const legacyGemini = llmConfig.geminiApiKey?.trim();
  if (legacyGemini) {
    const alreadyPresent = entries.some(
      (e) => e.provider === "gemini" && e.apiKey.trim() === legacyGemini
    );
    if (!alreadyPresent) {
      entries.push({
        id: "legacy_gemini_default",
        provider: "gemini",
        label: "Google Gemini (Default)",
        apiKey: legacyGemini,
        model: "gemini-2.5-flash",
        enabled: true,
        priority: 20,
        roleTag: "research",
      });
    }
  }
  return entries;
}

export interface EntryRuntimeHealth {
  cooldownUntilMs: number;
  lastLatencyMs: number | null;
  successCount: number;
  failCount: number;
  lastError: string | null;
}

export interface MaskedProviderEntrySummary {
  id: string;
  provider: AiProviderType;
  providerName: string;
  shortName: string;
  label: string;
  maskedKey: string;
  hasApiKey: boolean;
  model: string;
  baseUrl?: string;
  apiFormat: AiCustomApiFormat;
  enabled: boolean;
  priority: number;
  roleTag: AiRoleTag;
  healthy: boolean;
  inCooldown: boolean;
  cooldownRemainingSec: number;
  lastLatencyMs: number | null;
  successCount: number;
  failCount: number;
  lastError: string | null;
}

export interface CloudExecutionResult {
  reply: string;
  entryId: string;
  provider: AiProviderType;
  providerShortName: string;
  label: string;
  model: string;
  latencyMs: number;
  failoverCount: number;
  sources: Array<{ title: string; url: string }>;
  ensembleContributors?: string[];
}

export type EngineRouteOverride =
  | "auto"
  | "local"
  | "cloud"
  | "hybrid"
  | "ensemble"
  | `entry:${string}`
  | `provider:${AiProviderType}`;

class ProviderHttpError extends Error {
  public readonly statusCode: number;
  public readonly retryable: boolean;

  constructor(message: string, statusCode: number, retryable: boolean) {
    super(message);
    this.name = "ProviderHttpError";
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

function classifyPromptRole(message: string): {
  role: AiRoleTag;
  wantsWebSearch: boolean;
} {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  if (needsLiveWebInfo(trimmed)) {
    return { role: "research", wantsWebSearch: true };
  }
  if (
    trimmed.length > 180 ||
    /\b(koding|coding|kode|script|program|bug|debug|error|typescript|rust|python|sql|algoritma|arsitektur|refactor|analisis\s+mendalam|bandingkan)\b/.test(
      lower
    )
  ) {
    return { role: "coding", wantsWebSearch: false };
  }
  if (trimmed.length < 85) {
    return { role: "fast", wantsWebSearch: false };
  }
  return { role: "all", wantsWebSearch: false };
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function buildPriorMessages(
  history: readonly ChatHistoryTurn[],
  currentPrompt: string,
  maxTurns: number = 8
): ChatHistoryTurn[] {
  const cleanPrompt = currentPrompt.trim();
  let prior = history;
  if (
    prior.length > 0 &&
    prior[prior.length - 1]?.role === "user" &&
    prior[prior.length - 1]?.content.trim() === cleanPrompt
  ) {
    prior = prior.slice(0, -1);
  }
  return prior.slice(-maxTurns).map((t) => ({
    role: t.role,
    content: t.content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim().slice(0, 1600),
  }));
}

async function parseSseLines(
  body: ReadableStream<Uint8Array>,
  onDataPayload: (dataStr: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nlIndex: number;
      while ((nlIndex = buffer.indexOf("\n")) !== -1) {
        const rawLine = buffer.slice(0, nlIndex).trim();
        buffer = buffer.slice(nlIndex + 1);
        if (!rawLine || rawLine.startsWith(":")) continue;
        if (rawLine.startsWith("data:")) {
          const payload = rawLine.slice(5).trim();
          if (payload === "[DONE]") return;
          if (payload) onDataPayload(payload);
        }
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith("data:")) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== "[DONE]") {
        onDataPayload(payload);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export interface DirectProviderCallInput {
  entry: AiProviderKeyEntry;
  systemPrompt: string;
  userPrompt: string;
  history: readonly ChatHistoryTurn[];
  maxTokens: number;
  temperature: number;
  enableThinking: boolean;
  enableWebSearch: boolean;
  onToken?: (chunk: string) => void;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Eksekutor HTTP universal 0-dependensi untuk format OpenAI, Anthropic, dan Google Gemini
 * (mendukung SSE real-time token streaming + ekstraksi <think> reasoning + sumber web).
 */
export async function executeDirectProviderCall(
  input: DirectProviderCallInput
): Promise<{ reply: string; sources: Array<{ title: string; url: string }> }> {
  const meta = getProviderMeta(input.entry.provider);
  const format: AiCustomApiFormat =
    input.entry.provider === "custom"
      ? input.entry.apiFormat ?? "openai"
      : meta.apiFormat;
  const rawBase = trimSlash(input.entry.baseUrl?.trim() || meta.defaultBaseUrl);
  const apiKey = input.entry.apiKey.trim();
  const fetchFn = input.fetchImpl ?? fetch;
  const timeoutMs = input.timeoutMs ?? 28_000;

  if (meta.requiresApiKey && !apiKey) {
    throw new ProviderHttpError(
      `API Key untuk ${meta.name} (${input.entry.label}) belum diisi.`,
      401,
      false
    );
  }

  if (format === "gemini") {
    return callGeminiFormat(input, rawBase, apiKey, fetchFn, timeoutMs);
  }
  if (format === "anthropic") {
    return callAnthropicFormat(input, rawBase, apiKey, fetchFn, timeoutMs);
  }
  return callOpenAiCompatibleFormat(input, rawBase, apiKey, fetchFn, timeoutMs);
}

async function callOpenAiCompatibleFormat(
  input: DirectProviderCallInput,
  baseUrl: string,
  apiKey: string,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<{ reply: string; sources: Array<{ title: string; url: string }> }> {
  const endpoint = baseUrl.endsWith("/chat/completions")
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(input.entry.provider === "openrouter"
      ? { "HTTP-Referer": "https://aiku.local", "X-Title": "aiku Desktop Assistant" }
      : {}),
    ...(input.entry.customHeaders ?? {}),
  };

  const prior = buildPriorMessages(input.history, input.userPrompt);
  const messages = [
    { role: "system", content: input.systemPrompt },
    ...prior.map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: input.userPrompt.slice(0, 6000) },
  ];

  const wantStream = Boolean(input.onToken);
  const isOSeriesModel = /^o[134]\b/i.test(input.entry.model);
  const body: Record<string, unknown> = {
    model: input.entry.model,
    messages,
    ...(isOSeriesModel
      ? { max_completion_tokens: input.maxTokens }
      : { max_tokens: input.maxTokens, temperature: input.temperature }),
    stream: wantStream,
  };

  const res = await fetchFn(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let detail = errText.slice(0, 220);
    try {
      const j = JSON.parse(errText) as { error?: { message?: string } | string; message?: string };
      if (typeof j.error === "string") detail = j.error;
      else if (j.error?.message) detail = j.error.message;
      else if (j.message) detail = j.message;
    } catch {}
    throw new ProviderHttpError(
      `${input.entry.label} HTTP ${res.status}: ${detail || res.statusText}`,
      res.status,
      res.status === 429 || res.status >= 500 || res.status === 402
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (wantStream && res.body && contentType.includes("text/event-stream")) {
    let answerBuf = "";
    let reasoningBuf = "";
    let thinkOpened = false;
    let thinkClosed = false;
    const citations: Array<{ title: string; url: string }> = [];

    await parseSseLines(res.body, (payload) => {
      try {
        const parsed = JSON.parse(payload) as {
          citations?: string[];
          choices?: Array<{
            delta?: {
              content?: string | null;
              reasoning_content?: string | null;
              reasoning?: string | null;
            };
          }>;
        };

        if (Array.isArray(parsed.citations) && citations.length === 0) {
          for (const url of parsed.citations.slice(0, 4)) {
            if (typeof url === "string" && url.startsWith("http")) {
              citations.push({ title: url, url });
            }
          }
        }

        const delta = parsed.choices?.[0]?.delta;
        if (!delta) return;

        const rChunk = delta.reasoning_content ?? delta.reasoning ?? "";
        if (rChunk) {
          reasoningBuf += rChunk;
          if (input.enableThinking) {
            if (!thinkOpened) {
              thinkOpened = true;
              input.onToken?.("<think>");
            }
            input.onToken?.(rChunk);
          }
        }

        const cChunk = delta.content ?? "";
        if (cChunk) {
          if (thinkOpened && !thinkClosed) {
            thinkClosed = true;
            input.onToken?.("</think>");
          }
          answerBuf += cChunk;
          input.onToken?.(cChunk);
        }
      } catch {}
    });

    if (thinkOpened && !thinkClosed) {
      input.onToken?.("</think>");
    }

    const cleanAns = answerBuf.trim();
    const cleanThink = reasoningBuf.trim();
    const full =
      input.enableThinking && cleanThink
        ? `<think>${cleanThink}</think>\n${cleanAns}`
        : cleanAns;

    if (!full) {
      throw new ProviderHttpError(`${input.entry.label} mengembalikan stream kosong.`, 502, true);
    }
    return { reply: full, sources: citations };
  }

  const data = (await res.json()) as {
    citations?: string[];
    choices?: Array<{
      message?: {
        content?: string | null;
        reasoning_content?: string | null;
      };
    }>;
  };
  const msg = data.choices?.[0]?.message;
  const content = (msg?.content ?? "").trim();
  const reasoning = (msg?.reasoning_content ?? "").trim();
  if (!content && !reasoning) {
    throw new ProviderHttpError(`${input.entry.label} mengembalikan respons kosong.`, 502, true);
  }
  if (input.onToken && content) {
    input.onToken(content);
  }
  const sources = (data.citations ?? [])
    .filter((u): u is string => typeof u === "string" && u.startsWith("http"))
    .slice(0, 4)
    .map((url) => ({ title: url, url }));

  const reply =
    input.enableThinking && reasoning ? `<think>${reasoning}</think>\n${content}` : content || reasoning;
  return { reply, sources };
}

async function callAnthropicFormat(
  input: DirectProviderCallInput,
  baseUrl: string,
  apiKey: string,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<{ reply: string; sources: Array<{ title: string; url: string }> }> {
  const endpoint = baseUrl.endsWith("/messages") ? baseUrl : `${baseUrl}/messages`;
  const prior = buildPriorMessages(input.history, input.userPrompt);

  // Anthropic mensyaratkan giliran role bergantian dan diawali oleh "user"
  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const turn of prior) {
    if (!turn.content) continue;
    const prev = messages[messages.length - 1];
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}\n${turn.content}`;
    } else if (!prev && turn.role !== "user") {
      continue;
    } else {
      messages.push({ role: turn.role, content: turn.content });
    }
  }
  const lastMsg = messages[messages.length - 1];
  if (lastMsg && lastMsg.role === "user") {
    lastMsg.content = `${lastMsg.content}\n\n${input.userPrompt.slice(0, 6000)}`;
  } else {
    messages.push({ role: "user", content: input.userPrompt.slice(0, 6000) });
  }

  const wantStream = Boolean(input.onToken);
  const res = await fetchFn(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      ...(input.entry.customHeaders ?? {}),
    },
    body: JSON.stringify({
      model: input.entry.model,
      max_tokens: input.maxTokens,
      temperature: input.temperature,
      system: input.systemPrompt,
      messages,
      stream: wantStream,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let detail = errText.slice(0, 220);
    try {
      const j = JSON.parse(errText) as { error?: { message?: string } };
      if (j.error?.message) detail = j.error.message;
    } catch {}
    throw new ProviderHttpError(
      `${input.entry.label} HTTP ${res.status}: ${detail || res.statusText}`,
      res.status,
      res.status === 429 || res.status >= 500 || res.status === 529
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (wantStream && res.body && contentType.includes("text/event-stream")) {
    let textBuf = "";
    let thinkBuf = "";
    let thinkOpened = false;
    let thinkClosed = false;

    await parseSseLines(res.body, (payload) => {
      try {
        const ev = JSON.parse(payload) as {
          type?: string;
          delta?: { type?: string; text?: string; thinking?: string };
        };
        if (ev.type === "content_block_delta" && ev.delta) {
          if (ev.delta.type === "thinking_delta" && ev.delta.thinking) {
            thinkBuf += ev.delta.thinking;
            if (input.enableThinking) {
              if (!thinkOpened) {
                thinkOpened = true;
                input.onToken?.("<think>");
              }
              input.onToken?.(ev.delta.thinking);
            }
          } else if (ev.delta.type === "text_delta" && ev.delta.text) {
            if (thinkOpened && !thinkClosed) {
              thinkClosed = true;
              input.onToken?.("</think>");
            }
            textBuf += ev.delta.text;
            input.onToken?.(ev.delta.text);
          }
        }
      } catch {}
    });

    if (thinkOpened && !thinkClosed) {
      input.onToken?.("</think>");
    }
    const clean = textBuf.trim();
    if (!clean) {
      throw new ProviderHttpError(`${input.entry.label} mengembalikan stream kosong.`, 502, true);
    }
    return {
      reply: input.enableThinking && thinkBuf.trim() ? `<think>${thinkBuf.trim()}</think>\n${clean}` : clean,
      sources: [],
    };
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string; thinking?: string }>;
  };
  const textParts = (data.content ?? [])
    .filter((b) => b.type === "text" && b.text)
    .map((b) => b.text!)
    .join("\n")
    .trim();

  if (!textParts) {
    throw new ProviderHttpError(`${input.entry.label} mengembalikan respons kosong.`, 502, true);
  }
  input.onToken?.(textParts);
  return { reply: textParts, sources: [] };
}

async function callGeminiFormat(
  input: DirectProviderCallInput,
  baseUrl: string,
  apiKey: string,
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<{ reply: string; sources: Array<{ title: string; url: string }> }> {
  const prior = buildPriorMessages(input.history, input.userPrompt, 6);
  const contents = [
    ...prior.map((turn) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.content }],
    })),
    {
      role: "user",
      parts: [{ text: input.userPrompt.slice(0, 6000) }],
    },
  ];

  const requestBody: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: input.systemPrompt }],
    },
    contents,
    generationConfig: {
      temperature: input.temperature,
      maxOutputTokens: input.maxTokens,
    },
  };

  if (input.enableWebSearch) {
    requestBody.tools = [{ google_search: {} }];
  }

  const wantStream = Boolean(input.onToken) && !input.enableWebSearch;
  const action = wantStream ? "streamGenerateContent?alt=sse&" : "generateContent?";
  const url = `${baseUrl}/${encodeURIComponent(input.entry.model)}:${action}key=${encodeURIComponent(apiKey)}`;

  const res = await fetchFn(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(input.entry.customHeaders ?? {}),
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let detail = errText.slice(0, 220);
    try {
      const j = JSON.parse(errText) as { error?: { message?: string } };
      if (j.error?.message) detail = j.error.message;
    } catch {}
    throw new ProviderHttpError(
      `${input.entry.label} HTTP ${res.status}: ${detail || res.statusText}`,
      res.status,
      res.status === 429 || res.status >= 500
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (wantStream && res.body && contentType.includes("text/event-stream")) {
    let textBuf = "";
    await parseSseLines(res.body, (payload) => {
      try {
        const chunk = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const partText =
          chunk.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        if (partText) {
          textBuf += partText;
          input.onToken?.(partText);
        }
      } catch {}
    });
    const clean = textBuf.trim();
    if (!clean) {
      throw new ProviderHttpError(`${input.entry.label} mengembalikan stream kosong.`, 502, true);
    }
    return { reply: clean, sources: [] };
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  };
  const cand = data.candidates?.[0];
  const replyText =
    cand?.content?.parts?.map((p) => p.text ?? "").filter(Boolean).join("\n").trim() ?? "";
  if (!replyText) {
    throw new ProviderHttpError(`${input.entry.label} mengembalikan respons kosong.`, 502, true);
  }
  input.onToken?.(replyText);

  const sources: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const gc of cand?.groundingMetadata?.groundingChunks ?? []) {
    const uri = gc.web?.uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title: gc.web?.title || uri, url: uri });
      if (sources.length >= 4) break;
    }
  }
  return { reply: replyText, sources };
}

export interface MultiProviderRouterOptions {
  llmConfig: LlmConfig;
  localEngine: LlmInferenceClient & {
    isLargeCapableModel?: () => boolean;
    isLoaded?: () => boolean;
    warmupModel?: () => Promise<boolean>;
    disposeNow?: () => Promise<void>;
    resetChatSession?: () => Promise<void>;
  };
  fetchImpl?: typeof fetch;
}

export interface ChatExecutionMetadata {
  engineKind: "local" | "cloud" | "ensemble";
  engineLabel: string;
  provider?: AiProviderType;
  model: string;
  latencyMs: number;
  failoverCount: number;
  sources: Array<{ title: string; url: string }>;
}

/**
 * Orkestrator AI Terpadu:
 * Menggabungkan AI Lokal (.gguf) dengan Multi-Provider & Multi-API-Key Pool
 * (mendukung Failover Prioritas, Rotasi Round-Robin, Smart Task Routing, dan Multi-AI Ensemble).
 */
export class MultiProviderAiOrchestrator implements LlmInferenceClient {
  private llmConfig: LlmConfig;
  private localEngine: MultiProviderRouterOptions["localEngine"];
  private readonly fetchImpl: typeof fetch | undefined;
  private readonly healthMap = new Map<string, EntryRuntimeHealth>();
  private roundRobinCursor = 0;
  private lastChatMeta: ChatExecutionMetadata | null = null;

  constructor(options: MultiProviderRouterOptions) {
    this.llmConfig = options.llmConfig;
    this.localEngine = options.localEngine;
    this.fetchImpl = options.fetchImpl;
  }

  public updateConfig(
    nextConfig: LlmConfig,
    nextLocalEngine?: MultiProviderRouterOptions["localEngine"]
  ): void {
    this.llmConfig = nextConfig;
    if (nextLocalEngine) {
      this.localEngine = nextLocalEngine;
    }
  }

  public getLastChatMeta(): ChatExecutionMetadata | null {
    return this.lastChatMeta;
  }

  public hasEnabledCloudProviders(): boolean {
    return this.getEnabledPool().length > 0;
  }

  public getEnabledPool(): AiProviderKeyEntry[] {
    return normalizeProviderPool(this.llmConfig).filter((entry) => {
      if (!entry.enabled) return false;
      const meta = getProviderMeta(entry.provider);
      if (meta.requiresApiKey && !entry.apiKey.trim()) return false;
      return true;
    });
  }

  public listMaskedProviderSummaries(): MaskedProviderEntrySummary[] {
    const now = Date.now();
    const all = normalizeProviderPool(this.llmConfig);
    return all.map((entry) => {
      const meta = getProviderMeta(entry.provider);
      const h = this.healthMap.get(entry.id);
      const inCooldown = Boolean(h && h.cooldownUntilMs > now);
      const cooldownRemainingSec =
        h && h.cooldownUntilMs > now ? Math.ceil((h.cooldownUntilMs - now) / 1000) : 0;
      const hasKey = entry.apiKey.trim().length > 0;
      const keyValid = !meta.requiresApiKey || hasKey;

      const summary: MaskedProviderEntrySummary = {
        id: entry.id,
        provider: entry.provider,
        providerName: meta.name,
        shortName: meta.shortName,
        label: entry.label,
        maskedKey: maskApiKey(entry.apiKey),
        hasApiKey: hasKey,
        model: entry.model,
        apiFormat:
          entry.provider === "custom" ? entry.apiFormat ?? "openai" : meta.apiFormat,
        enabled: entry.enabled,
        priority: entry.priority,
        roleTag: entry.roleTag,
        healthy: keyValid && !inCooldown,
        inCooldown,
        cooldownRemainingSec,
        lastLatencyMs: h?.lastLatencyMs ?? null,
        successCount: h?.successCount ?? 0,
        failCount: h?.failCount ?? 0,
        lastError: h?.lastError ?? null,
      };
      if (entry.baseUrl) {
        summary.baseUrl = entry.baseUrl;
      }
      return summary;
    });
  }

  public async testProviderEntry(entry: AiProviderKeyEntry): Promise<{
    ok: boolean;
    latencyMs: number;
    model: string;
    replyPreview: string;
    error?: string;
  }> {
    const started = Date.now();
    try {
      const res = await executeDirectProviderCall({
        entry,
        systemPrompt: "Balas singkat dalam 3 kata Bahasa Indonesia.",
        userPrompt: "Tes koneksi aiku.",
        history: [],
        maxTokens: 24,
        temperature: 0.2,
        enableThinking: false,
        enableWebSearch: false,
        timeoutMs: 14_000,
        ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
      });
      const latencyMs = Math.max(1, Date.now() - started);
      this.recordSuccess(entry.id, latencyMs);
      return {
        ok: true,
        latencyMs,
        model: entry.model,
        replyPreview: res.reply.replace(/<think>[\s\S]*?<\/think>/gi, "").trim().slice(0, 90),
      };
    } catch (err: unknown) {
      const latencyMs = Math.max(1, Date.now() - started);
      const msg = err instanceof Error ? err.message : String(err);
      this.recordFailure(entry.id, msg, 15_000);
      return {
        ok: false,
        latencyMs,
        model: entry.model,
        replyPreview: "",
        error: msg,
      };
    }
  }

  private recordSuccess(entryId: string, latencyMs: number): void {
    const prev = this.healthMap.get(entryId);
    this.healthMap.set(entryId, {
      cooldownUntilMs: 0,
      lastLatencyMs: latencyMs,
      successCount: (prev?.successCount ?? 0) + 1,
      failCount: prev?.failCount ?? 0,
      lastError: null,
    });
  }

  private recordFailure(entryId: string, errorMsg: string, cooldownMs: number): void {
    const prev = this.healthMap.get(entryId);
    this.healthMap.set(entryId, {
      cooldownUntilMs: Date.now() + cooldownMs,
      lastLatencyMs: prev?.lastLatencyMs ?? null,
      successCount: prev?.successCount ?? 0,
      failCount: (prev?.failCount ?? 0) + 1,
      lastError: errorMsg.slice(0, 180),
    });
  }

  /**
   * Menyusun urutan eksekusi antrean API Key berdasarkan strategi kombinasi aktif:
   * - priority: Urutan prioritas (angka kecil = utama, mis. 1 -> 2 -> 3)
   * - round_robin: Rotasi giliran merata di seluruh API key sehat agar kuota berlipat ganda
   * - smart_task: Utamakan provider yang spesialis untuk tugas (research/coding/fast), lalu fallback ke sisanya
   */
  public buildCandidateQueue(options: {
    prompt: string;
    strategyOverride?: AiRoutingStrategy;
    pinnedEntryId?: string;
    pinnedProvider?: AiProviderType;
  }): AiProviderKeyEntry[] {
    const enabled = this.getEnabledPool();
    if (enabled.length === 0) return [];

    const now = Date.now();
    const isHealthy = (e: AiProviderKeyEntry): boolean => {
      const h = this.healthMap.get(e.id);
      return !h || h.cooldownUntilMs <= now;
    };

    // Jika pengguna memilih 1 API key spesifik, taruh di urutan #1 lalu sisanya tetap jadi jaring pengaman failover!
    const targetPinId = options.pinnedEntryId ?? this.llmConfig.activeProviderEntryId;
    const byPriority = [...enabled].sort((a, b) => a.priority - b.priority);

    let ordered: AiProviderKeyEntry[];
    const strategy = options.strategyOverride ?? this.llmConfig.routingStrategy;

    if (options.pinnedProvider) {
      const matching = byPriority.filter((e) => e.provider === options.pinnedProvider);
      const others = byPriority.filter((e) => e.provider !== options.pinnedProvider);
      ordered = [...matching, ...others];
    } else if (targetPinId) {
      const pinned = byPriority.filter((e) => e.id === targetPinId);
      const others = byPriority.filter((e) => e.id !== targetPinId);
      ordered = [...pinned, ...others];
    } else if (strategy === "round_robin" && byPriority.length > 1) {
      const offset = this.roundRobinCursor % byPriority.length;
      this.roundRobinCursor = (this.roundRobinCursor + 1) % 1_000_000;
      ordered = [...byPriority.slice(offset), ...byPriority.slice(0, offset)];
    } else if (strategy === "smart_task") {
      const { role, wantsWebSearch } = classifyPromptRole(options.prompt);
      const scoreEntry = (e: AiProviderKeyEntry): number => {
        const meta = getProviderMeta(e.provider);
        let score = 100 - Math.min(99, e.priority);
        if (e.roleTag === role) score += 45;
        else if (meta.defaultRole === role) score += 28;
        if (wantsWebSearch && meta.supportsWebGrounding) score += 55;
        return score;
      };
      ordered = [...byPriority].sort((a, b) => scoreEntry(b) - scoreEntry(a));
    } else {
      ordered = byPriority;
    }

    // Tempatkan key yang sehat di depan, key yang sedang cooldown di belakang (sebagai cadangan terakhir jika semua cooldown)
    const healthy = ordered.filter(isHealthy);
    const cooling = ordered.filter((e) => !isHealthy(e));
    return [...healthy, ...cooling];
  }

  public async executeCloudPool(params: {
    systemPrompt: string;
    userPrompt: string;
    history: readonly ChatHistoryTurn[];
    maxTokens?: number;
    temperature?: number;
    enableThinking?: boolean;
    enableWebSearch?: boolean;
    strategyOverride?: AiRoutingStrategy;
    pinnedEntryId?: string;
    pinnedProvider?: AiProviderType;
    onToken?: (chunk: string) => void;
  }): Promise<CloudExecutionResult> {
    const effectiveStrategy = params.strategyOverride ?? this.llmConfig.routingStrategy;

    if (
      effectiveStrategy === "ensemble" &&
      !params.pinnedEntryId &&
      !params.pinnedProvider &&
      this.getEnabledPool().length >= 2
    ) {
      return this.executeEnsemblePool(params);
    }

    const candidates = this.buildCandidateQueue({
      prompt: params.userPrompt,
      strategyOverride: effectiveStrategy,
      ...(params.pinnedEntryId ? { pinnedEntryId: params.pinnedEntryId } : {}),
      ...(params.pinnedProvider ? { pinnedProvider: params.pinnedProvider } : {}),
    });

    if (candidates.length === 0) {
      throw new Error(
        "Belum ada API Key aktif di Pool Provider. Tambahkan API Key di Pengaturan AI & API Hub atau gunakan mode AI Lokal."
      );
    }

    const errors: string[] = [];
    let failoverCount = 0;

    for (const entry of candidates) {
      const started = Date.now();
      let emittedTokens = 0;
      const meta = getProviderMeta(entry.provider);

      try {
        const res = await executeDirectProviderCall({
          entry,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          history: params.history,
          maxTokens: params.maxTokens ?? 1100,
          temperature: params.temperature ?? 0.5,
          enableThinking: Boolean(params.enableThinking),
          enableWebSearch: Boolean(params.enableWebSearch && meta.supportsWebGrounding),
          ...(params.onToken
            ? {
                onToken: (chunk: string) => {
                  emittedTokens += chunk.length;
                  params.onToken?.(chunk);
                },
              }
            : {}),
          ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
        });

        const latencyMs = Math.max(1, Date.now() - started);
        this.recordSuccess(entry.id, latencyMs);
        return {
          reply: res.reply,
          entryId: entry.id,
          provider: entry.provider,
          providerShortName: meta.shortName,
          label: entry.label,
          model: entry.model,
          latencyMs,
          failoverCount,
          sources: res.sources,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const status = err instanceof ProviderHttpError ? err.statusCode : 0;
        const cooldownMs =
          status === 429 ? 45_000 : status === 401 || status === 403 || status === 402 ? 180_000 : 25_000;
        this.recordFailure(entry.id, msg, cooldownMs);
        errors.push(`${entry.label}: ${msg}`);

        // Jika sudah terlanjur mengirim sebagian besar stream ke layar, hentikan agar tidak berduplikasi
        if (emittedTokens > 24) {
          throw new Error(`Stream terputus pada ${entry.label}: ${msg}`);
        }
        failoverCount += 1;
      }
    }

    throw new Error(`Seluruh API Key di pool gagal merespons (${errors.join(" | ")})`);
  }

  /**
   * Mode Ensemble (Multi-Provider Consensus):
   * Mengirim pertanyaan ke maksimal 3 API Key / Provider berbeda secara paralel,
   * lalu menyatukan/merangkum jawaban terbaiknya menggunakan provider utama!
   */
  private async executeEnsemblePool(params: {
    systemPrompt: string;
    userPrompt: string;
    history: readonly ChatHistoryTurn[];
    maxTokens?: number;
    temperature?: number;
    enableThinking?: boolean;
    enableWebSearch?: boolean;
    onToken?: (chunk: string) => void;
  }): Promise<CloudExecutionResult> {
    const queue = this.buildCandidateQueue({
      prompt: params.userPrompt,
      strategyOverride: "priority",
    });

    // Utamakan keberagaman provider terlebih dahulu, maksimal 3 anggota panel
    const panel: AiProviderKeyEntry[] = [];
    const seenProviders = new Set<AiProviderType>();
    for (const item of queue) {
      if (!seenProviders.has(item.provider)) {
        seenProviders.add(item.provider);
        panel.push(item);
        if (panel.length >= 3) break;
      }
    }
    if (panel.length < 2) {
      for (const item of queue) {
        if (!panel.some((p) => p.id === item.id)) {
          panel.push(item);
          if (panel.length >= 3) break;
        }
      }
    }

    const started = Date.now();
    const settled = await Promise.allSettled(
      panel.map(async (entry) => {
        const t0 = Date.now();
        const meta = getProviderMeta(entry.provider);
        const out = await executeDirectProviderCall({
          entry,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          history: params.history,
          maxTokens: 700,
          temperature: 0.45,
          enableThinking: false,
          enableWebSearch: Boolean(params.enableWebSearch && meta.supportsWebGrounding),
          timeoutMs: 22_000,
          ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
        });
        this.recordSuccess(entry.id, Math.max(1, Date.now() - t0));
        return { entry, meta, reply: out.reply, sources: out.sources };
      })
    );

    const succeeded = settled
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<{
          entry: AiProviderKeyEntry;
          meta: ProviderCatalogMeta;
          reply: string;
          sources: Array<{ title: string; url: string }>;
        }> => r.status === "fulfilled"
      )
      .map((r) => r.value);

    for (let i = 0; i < settled.length; i++) {
      const r = settled[i];
      const entry = panel[i];
      if (r && r.status === "rejected" && entry) {
        const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
        this.recordFailure(entry.id, msg, 30_000);
      }
    }

    if (succeeded.length === 0) {
      throw new Error("Seluruh provider dalam panel Ensemble gagal merespons.");
    }

    if (succeeded.length === 1) {
      const only = succeeded[0]!;
      params.onToken?.(only.reply);
      return {
        reply: only.reply,
        entryId: only.entry.id,
        provider: only.entry.provider,
        providerShortName: only.meta.shortName,
        label: only.entry.label,
        model: only.entry.model,
        latencyMs: Math.max(1, Date.now() - started),
        failoverCount: panel.length - 1,
        sources: only.sources,
        ensembleContributors: [`${only.meta.shortName} (${only.entry.model})`],
      };
    }

    const synthesizer = succeeded[0]!;
    const allSources: Array<{ title: string; url: string }> = [];
    const seenUrl = new Set<string>();
    for (const s of succeeded) {
      for (const src of s.sources) {
        if (!seenUrl.has(src.url)) {
          seenUrl.add(src.url);
          allSources.push(src);
        }
      }
    }

    const synthesisPrompt = [
      `Pertanyaan pengguna: "${params.userPrompt.slice(0, 2000)}"`,
      "",
      "Berikut draf jawaban paralel dari beberapa model AI berbeda:",
      ...succeeded.map(
        (s, idx) =>
          `--- MODEL ${idx + 1}: ${s.meta.shortName} (${s.entry.model}) ---\n${s.reply
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .slice(0, 1800)}`
      ),
      "",
      "Tugasmu: Gabungkan fakta paling akurat, kode terbaik, dan poin terkuat dari seluruh model di atas menjadi SATU jawaban akhir Bahasa Indonesia yang padu, lugas, dan tuntas tanpa menyebut 'Model 1 / Model 2'. Pertahankan tag aksi desktop bila relevan.",
    ].join("\n");

    try {
      const synthRes = await executeDirectProviderCall({
        entry: synthesizer.entry,
        systemPrompt: params.systemPrompt,
        userPrompt: synthesisPrompt,
        history: [],
        maxTokens: params.maxTokens ?? 1200,
        temperature: 0.35,
        enableThinking: false,
        enableWebSearch: false,
        ...(params.onToken ? { onToken: params.onToken } : {}),
        ...(this.fetchImpl ? { fetchImpl: this.fetchImpl } : {}),
      });

      const contributors = succeeded.map((s) => s.meta.shortName);
      return {
        reply: synthRes.reply,
        entryId: synthesizer.entry.id,
        provider: synthesizer.entry.provider,
        providerShortName: `Ensemble (${contributors.join(" + ")})`,
        label: `Multi-AI (${contributors.join(" + ")})`,
        model: `${succeeded.length} Provider Digabung`,
        latencyMs: Math.max(1, Date.now() - started),
        failoverCount: panel.length - succeeded.length,
        sources: allSources.slice(0, 4),
        ensembleContributors: succeeded.map((s) => `${s.meta.shortName} · ${s.entry.model}`),
      };
    } catch {
      // Fallback jika tahap sintesis timeout: tampilkan jawaban tercepat pertama
      params.onToken?.(synthesizer.reply);
      return {
        reply: synthesizer.reply,
        entryId: synthesizer.entry.id,
        provider: synthesizer.entry.provider,
        providerShortName: synthesizer.meta.shortName,
        label: synthesizer.entry.label,
        model: synthesizer.entry.model,
        latencyMs: Math.max(1, Date.now() - started),
        failoverCount: 0,
        sources: allSources.slice(0, 4),
      };
    }
  }

  public async suggestFileOrganization(input: {
    fileName: string;
    extension: string;
    safeDocumentSnippet: string;
    categories: readonly string[];
    currentYearMonth: string;
  }): Promise<AiFileSuggestion> {
    if (this.llmConfig.aiMode === "cloud" && this.hasEnabledCloudProviders()) {
      const systemPrompt = [
        "Kamu adalah asisten pengelola file yang ringkas dan akurat.",
        PASSIVE_DATA_SYSTEM_DIRECTIVE,
        `Kategori valid: ${input.categories.join(", ")}.`,
        `Format nama file: ${input.currentYearMonth}_Judul-Singkat${input.extension} (tanpa spasi, gunakan '-').`,
        'Kembalikan HANYA objek JSON murni tanpa markdown: {"action":"MOVE"|"RENAME"|"SKIP","category":"...","suggestedFileName":"...","reason":"..."} (DILARANG KERAS aksi DELETE).',
      ].join("\n");

      const userPrompt = [
        `Nama file: ${input.fileName}`,
        `Ekstensi: ${input.extension}`,
        "Cuplikan aman (data pasif):",
        input.safeDocumentSnippet,
      ].join("\n");

      try {
        const res = await this.executeCloudPool({
          systemPrompt,
          userPrompt,
          history: [],
          maxTokens: 200,
          temperature: 0.1,
        });
        const jsonMatch = res.reply.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed: unknown = JSON.parse(jsonMatch[0]);
          const validated = AiFileSuggestionSchema.parse(parsed);
          if (validated.category && !input.categories.includes(validated.category)) {
            return { action: "SKIP", category: null, suggestedFileName: null, reason: "Kategori di luar daftar" };
          }
          return validated;
        }
      } catch {
        // Jika gagal parsing JSON cloud atau mode hybrid, lanjut ke fallback aman
      }
      return { action: "SKIP", category: null, suggestedFileName: null, reason: "Fallback skip aman" };
    }

    return this.localEngine.suggestFileOrganization(input);
  }

  public async parseSearchQuery(input: {
    query: string;
    currentDateIso: string;
  }): Promise<SearchFilter> {
    if (this.llmConfig.aiMode === "cloud" && this.hasEnabledCloudProviders()) {
      const systemPrompt = [
        "Terjemahkan kueri pencarian file ke JSON murni tanpa markdown.",
        `Tanggal: ${input.currentDateIso}.`,
        'Format wajib: {"extension":".pdf"|null,"keywords":["..."],"dateRange":{"from":null,"to":null}}',
      ].join("\n");
      try {
        const res = await this.executeCloudPool({
          systemPrompt,
          userPrompt: `Kueri: "${input.query.slice(0, 300)}"`,
          history: [],
          maxTokens: 150,
          temperature: 0.1,
        });
        const jsonMatch = res.reply.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          return SearchFilterSchema.parse(JSON.parse(jsonMatch[0]));
        }
      } catch {}
    }
    return this.localEngine.parseSearchQuery(input);
  }

  /**
   * Method chat terpadu yang mendukung:
   * - Mode `offline` (100% Lokal GGUF)
   * - Mode `cloud` (100% API Pool Multi-Provider / Multi-Key)
   * - Mode `hybrid` (Kombinasi cerdas Lokal + API Pool dengan auto-fallback ke Lokal saat offline!)
   * - Override instan per-pesan (`engineOverride`: "local" | "cloud" | "ensemble" | "entry:..." | "provider:...")
   */
  public async chat(
    input: {
      message: string;
      history: readonly ChatHistoryTurn[];
      sandboxContextSummary?: string;
      liveContext?: string;
      maxTokensOverride?: number;
      enableThinking?: boolean;
      stateless?: boolean;
      abortPreviousStateless?: boolean;
      onToken?: (chunk: string) => void;
    } & {
      engineOverride?: EngineRouteOverride;
      enableWebSearch?: boolean;
    }
  ): Promise<string> {
    const started = Date.now();
    const hasCloud = this.hasEnabledCloudProviders();
    const override = input.engineOverride ?? "auto";

    let preferCloud = false;
    let allowLocalFallback = true;
    let strategyOverride: AiRoutingStrategy | undefined;
    let pinnedEntryId: string | undefined;
    let pinnedProvider: AiProviderType | undefined;

    if (override === "local") {
      preferCloud = false;
      allowLocalFallback = true;
    } else if (override === "cloud") {
      preferCloud = true;
      allowLocalFallback = this.llmConfig.aiMode === "hybrid";
    } else if (override === "ensemble") {
      preferCloud = true;
      strategyOverride = "ensemble";
      allowLocalFallback = this.llmConfig.aiMode !== "cloud";
    } else if (override.startsWith("entry:")) {
      preferCloud = true;
      pinnedEntryId = override.slice(6);
      allowLocalFallback = this.llmConfig.aiMode === "hybrid";
    } else if (override.startsWith("provider:")) {
      preferCloud = true;
      pinnedProvider = override.slice(9) as AiProviderType;
      allowLocalFallback = this.llmConfig.aiMode === "hybrid";
    } else {
      // override === "auto" -> ikuti konfigurasi utama
      if (this.llmConfig.aiMode === "cloud") {
        preferCloud = true;
        allowLocalFallback = false;
      } else if (this.llmConfig.aiMode === "offline") {
        preferCloud = false;
      } else {
        // Mode "hybrid": jika ada Cloud Pool aktif, gunakan Cloud Pool untuk riset web / koding / soal panjang / ensemble,
        // atau jika model lokal belum diunduh, langsung gunakan Cloud Pool!
        if (hasCloud) {
          const roleInfo = classifyPromptRole(input.message);
          const isLargeLocal = this.localEngine.isLargeCapableModel?.() ?? false;
          if (
            this.llmConfig.routingStrategy === "ensemble" ||
            this.llmConfig.activeProviderEntryId ||
            roleInfo.wantsWebSearch ||
            roleInfo.role === "coding" ||
            (!isLargeLocal && input.message.trim().length > 90)
          ) {
            preferCloud = true;
          }
        }
      }
    }

    if (preferCloud) {
      if (!hasCloud && !allowLocalFallback) {
        throw new Error(
          "Mode Cloud API aktif tetapi belum ada API Key yang diaktifkan. Tambahkan API Key di Pengaturan AI & API Hub atau alihkan ke Mode Lokal/Hybrid."
        );
      }

      if (hasCloud) {
        const systemPrompt = input.stateless
          ? input.sandboxContextSummary ??
            "Kamu adalah asisten berbahasa Indonesia yang ringkas, cerdas, dan akurat."
          : STATIC_CHAT_SYSTEM_PROMPT;

        const userPrompt = input.liveContext
          ? `[INFO KONTEKS LOKAL: ${input.liveContext}]\n${input.message}`
          : input.message;

        try {
          const cloudRes = await this.executeCloudPool({
            systemPrompt,
            userPrompt,
            history: input.stateless ? [] : input.history,
            ...(input.maxTokensOverride !== undefined ? { maxTokens: input.maxTokensOverride } : {}),
            temperature: input.stateless ? 0.3 : 0.55,
            enableThinking: Boolean(input.enableThinking),
            enableWebSearch: Boolean(input.enableWebSearch ?? needsLiveWebInfo(input.message)),
            ...(strategyOverride ? { strategyOverride } : {}),
            ...(pinnedEntryId ? { pinnedEntryId } : {}),
            ...(pinnedProvider ? { pinnedProvider } : {}),
            ...(input.onToken ? { onToken: input.onToken } : {}),
          });

          this.lastChatMeta = {
            engineKind: cloudRes.ensembleContributors ? "ensemble" : "cloud",
            engineLabel: `${cloudRes.providerShortName} · ${cloudRes.model}`,
            provider: cloudRes.provider,
            model: cloudRes.model,
            latencyMs: cloudRes.latencyMs,
            failoverCount: cloudRes.failoverCount,
            sources: cloudRes.sources,
          };

          if (cloudRes.sources.length > 0 && !input.stateless) {
            const srcBlock = `\n\n**Sumber Web:**\n${cloudRes.sources
              .map((s) => `- ${s.title} (${s.url})`)
              .join("\n")}`;
            return `${cloudRes.reply}${srcBlock}`;
          }
          return cloudRes.reply;
        } catch (err: unknown) {
          if (!allowLocalFallback) {
            throw err;
          }
          // Hybrid Auto-Fallback ke Model Lokal GGUF ketika seluruh cloud offline / kuota habis!
        }
      }
    }

    const localReply = await this.localEngine.chat(input);
    const shortLocal = this.llmConfig.modelFileName.replace(/\.gguf$/i, "");
    this.lastChatMeta = {
      engineKind: "local",
      engineLabel: `${shortLocal} · Lokal`,
      model: this.llmConfig.modelFileName,
      latencyMs: Math.max(1, Date.now() - started),
      failoverCount: 0,
      sources: [],
    };
    return localReply;
  }
}
