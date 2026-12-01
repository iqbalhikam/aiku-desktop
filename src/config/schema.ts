import path from "node:path";
import { z } from "zod";

export const AI_PROVIDER_VALUES = [
  "gemini",
  "openai",
  "anthropic",
  "groq",
  "openrouter",
  "deepseek",
  "mistral",
  "xai",
  "together",
  "fireworks",
  "cerebras",
  "cohere",
  "perplexity",
  "nvidia",
  "github",
  "ollama",
  "lmstudio",
  "custom",
] as const;

export type AiProviderType = (typeof AI_PROVIDER_VALUES)[number];

export const AI_ROUTING_STRATEGY_VALUES = [
  "priority",
  "round_robin",
  "smart_task",
  "ensemble",
] as const;

export type AiRoutingStrategy = (typeof AI_ROUTING_STRATEGY_VALUES)[number];

export const AI_MODE_VALUES = ["offline", "cloud", "hybrid"] as const;
export type AiEngineMode = (typeof AI_MODE_VALUES)[number];

export const AI_ROLE_TAG_VALUES = ["all", "fast", "coding", "research"] as const;
export type AiRoleTag = (typeof AI_ROLE_TAG_VALUES)[number];

export const AI_CUSTOM_FORMAT_VALUES = ["openai", "anthropic", "gemini"] as const;
export type AiCustomApiFormat = (typeof AI_CUSTOM_FORMAT_VALUES)[number];

export const AiProviderKeyEntrySchema = z
  .object({
    id: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-zA-Z0-9_.:-]+$/, "ID provider hanya boleh berisi huruf, angka, _, ., :, atau -."),
    provider: z.enum(AI_PROVIDER_VALUES),
    label: z.string().trim().min(1).max(80),
    apiKey: z.string().max(512).default(""),
    model: z.string().trim().min(1).max(160),
    baseUrl: z.string().trim().url().max(320).optional(),
    apiFormat: z.enum(AI_CUSTOM_FORMAT_VALUES).optional(),
    customHeaders: z.record(z.string().max(256)).optional(),
    enabled: z.boolean().default(true),
    priority: z.number().int().min(1).max(100).default(10),
    roleTag: z.enum(AI_ROLE_TAG_VALUES).default("all"),
  })
  .strict();

export type AiProviderKeyEntry = z.infer<typeof AiProviderKeyEntrySchema>;

export const LlmConfigSchema = z
  .object({
    modelsDir: z.string().min(1).default("./models"),
    modelFileName: z.string().min(1).default("qwen2.5-0.5b-instruct-q4_k_m.gguf"),
    modelDownloadUrl: z
      .string()
      .url()
      .default(
        "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf"
      ),
    threads: z.number().int().min(1).max(12).default(4),
    contextSize: z.number().int().min(512).max(4096).default(2048),
    aiMode: z.enum(AI_MODE_VALUES).default("hybrid"),
    routingStrategy: z.enum(AI_ROUTING_STRATEGY_VALUES).default("priority"),
    activeProviderEntryId: z.string().max(80).optional(),
    providers: z.array(AiProviderKeyEntrySchema).max(60).default([]),
    geminiApiKey: z.string().max(256).optional(),
  })
  .strict();

export const TTS_MODE_VALUES = [
  "ava_hd",
  "andrew_hd",
  "gadis_hd",
  "ardi_hd",
  "natural",
  "clone",
  "piper",
  "system",
] as const;

export const VoiceConfigSchema = z
  .object({
    ttsMode: z.enum(TTS_MODE_VALUES).default("ava_hd"),
    activeProfileId: z
      .string()
      .regex(/^[a-z0-9_-]{3,48}$/)
      .optional(),
    speed: z.number().min(0.65).max(1.6).default(1.03),
  })
  .strict();

export const AppConfigSchema = z
  .object({
    allowedDirectories: z
      .array(z.string().min(1))
      .min(1, "Minimal satu direktori sandbox harus dikonfigurasi di allowedDirectories."),
    quarantineDirName: z
      .string()
      .min(1)
      .regex(/^[a-zA-Z0-9_-]+$/, "Nama folder karantina hanya boleh berisi huruf, angka, _ atau -.")
      .default("_AI_Karantina"),
    categories: z
      .array(
        z
          .string()
          .min(1)
          .max(48)
          .regex(/^[a-zA-Z0-9_-]+$/, "Nama kategori hanya boleh berisi huruf, angka, _ atau -.")
      )
      .min(1)
      .default(["Keuangan", "Pekerjaan", "Kuliah", "Pribadi", "Dokumen_Umum"]),
    oldInstallerDays: z.number().int().min(1).max(3650).default(30),
    notifDurationSec: z.number().int().min(1).max(30).default(4),
    autoStartOnBoot: z.boolean().default(false),
    hotkey: z.string().trim().min(1).max(40).default("Alt+Space"),
    historyLogPath: z.string().min(1).default("./logs/history.json"),
    llm: LlmConfigSchema.default({}),
    voice: VoiceConfigSchema.default({}),
  })
  .strict();

export type LlmConfig = z.infer<typeof LlmConfigSchema>;
export type VoiceConfig = z.infer<typeof VoiceConfigSchema>;
export type AppConfig = z.infer<typeof AppConfigSchema>;

export function resolveAppConfig(raw: unknown, baseDir: string = process.cwd()): AppConfig {
  const parsed = AppConfigSchema.parse(raw);
  return {
    ...parsed,
    allowedDirectories: parsed.allowedDirectories.map((dir) => path.resolve(baseDir, dir)),
    historyLogPath: path.resolve(baseDir, parsed.historyLogPath),
    llm: {
      ...parsed.llm,
      modelsDir: path.resolve(baseDir, parsed.llm.modelsDir),
    },
  };
}
