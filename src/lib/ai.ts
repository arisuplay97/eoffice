import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getAllRuntimeSettings, invalidateSettingsCache, upsertRuntimeSetting } from "@/lib/settings";

/**
 * API AI bersama (getSharedAiConfig_ / callSharedAiMessages_ di Apps Script).
 * Dipakai TIARA Asisten Virtual pelanggan dan Asisten Virtual Direksi.
 * Kunci API disimpan terenkripsi AES-256-GCM dan tidak pernah dikirim ke frontend.
 */

export type AiApiFormat = "AUTO" | "ANTHROPIC" | "OPENAI";

export interface AiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  format: AiApiFormat;
  timeoutSeconds: number;
  customerEnabled: boolean;
  direksiEnabled: boolean;
}

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface AiResult {
  success: boolean;
  text?: string;
  model?: string;
  error?: string;
}

const isOff = (v: string | undefined, fallback: string) => String(v || fallback).trim().toUpperCase() === "TIDAK";

export async function getAiConfig(): Promise<AiConfig> {
  const rt = await getAllRuntimeSettings();
  let apiKey = "";
  try {
    apiKey = decryptSecret(rt.SHARED_AI_API_KEY) || "";
  } catch {
    apiKey = "";
  }
  if (!apiKey) apiKey = (process.env.SHARED_AI_API_KEY || "").trim();
  const fmt = String(rt.SHARED_AI_API_FORMAT || process.env.SHARED_AI_API_FORMAT || "").trim().toUpperCase();
  const timeout = Number(rt.SHARED_AI_TIMEOUT_SECONDS || process.env.SHARED_AI_TIMEOUT_SECONDS || 10);
  return {
    apiKey,
    baseUrl: String(rt.SHARED_AI_BASE_URL || process.env.SHARED_AI_BASE_URL || "").trim().replace(/\/+$/, ""),
    model: String(rt.SHARED_AI_MODEL || process.env.SHARED_AI_MODEL || "").trim(),
    format: fmt === "ANTHROPIC" || fmt === "CLAUDE" ? "ANTHROPIC" : fmt === "OPENAI" || fmt === "OPENAI_COMPATIBLE" ? "OPENAI" : "AUTO",
    timeoutSeconds: Number.isFinite(timeout) && timeout > 0 ? Math.min(timeout, 60) : 10,
    // Bawaan web: mati sampai dinyalakan di Integrasi API.
    customerEnabled: !isOff(rt.SHARED_AI_CUSTOMER_ENABLED, "TIDAK"),
    direksiEnabled: !isOff(rt.SHARED_AI_DIREKSI_ENABLED, "TIDAK"),
  };
}

export async function saveAiConfig(input: Partial<{
  apiKey: string;
  baseUrl: string;
  model: string;
  format: string;
  timeoutSeconds: number;
  customerEnabled: boolean;
  direksiEnabled: boolean;
}>) {
  if (input.apiKey && input.apiKey.trim()) {
    await upsertRuntimeSetting("SHARED_AI_API_KEY", encryptSecret(input.apiKey.trim()), "AES-256-GCM encrypted kunci API AI");
  }
  if (input.baseUrl !== undefined) {
    await upsertRuntimeSetting("SHARED_AI_BASE_URL", input.baseUrl.trim().replace(/\/+$/, ""), "Alamat dasar API AI");
  }
  if (input.model !== undefined) await upsertRuntimeSetting("SHARED_AI_MODEL", input.model.trim(), "Model AI");
  if (input.format !== undefined) {
    const f = input.format.trim().toUpperCase();
    await upsertRuntimeSetting("SHARED_AI_API_FORMAT", ["ANTHROPIC", "OPENAI"].includes(f) ? f : "AUTO", "Format API AI");
  }
  if (input.timeoutSeconds !== undefined) {
    const t = Math.min(Math.max(Math.round(Number(input.timeoutSeconds) || 10), 3), 60);
    await upsertRuntimeSetting("SHARED_AI_TIMEOUT_SECONDS", String(t), "Batas waktu panggilan AI (detik)");
  }
  if (input.customerEnabled !== undefined) {
    await upsertRuntimeSetting("SHARED_AI_CUSTOMER_ENABLED", input.customerEnabled ? "YA" : "TIDAK", "Asisten AI pelanggan");
  }
  if (input.direksiEnabled !== undefined) {
    await upsertRuntimeSetting("SHARED_AI_DIREKSI_ENABLED", input.direksiEnabled ? "YA" : "TIDAK", "Asisten AI direksi");
  }
  invalidateSettingsCache();
}

/** Hanya https; http diizinkan untuk localhost (uji lokal). */
export function isAllowedAiBaseUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname);
  } catch {
    return false;
  }
}

export async function callSharedAi(
  messages: AiMessage[],
  options: { system?: string; maxTokens?: number; temperature?: number; timeoutSeconds?: number } = {}
): Promise<AiResult> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) return { success: false, error: "API AI belum disimpan." };
  if (!cfg.baseUrl) return { success: false, error: "Base URL AI belum disimpan." };
  if (!cfg.model) return { success: false, error: "Model AI belum disimpan." };
  if (!isAllowedAiBaseUrl(cfg.baseUrl)) return { success: false, error: "Base URL AI harus https." };

  // Anthropic: POST /v1/messages (x-api-key). OpenAI-compatible: POST /chat/completions (Bearer).
  const useAnthropic =
    cfg.format === "ANTHROPIC" ||
    (cfg.format === "AUTO" &&
      (/claude|anthropic/.test(cfg.model.toLowerCase()) || /anthropic/.test(cfg.baseUrl.toLowerCase()) || /\/messages$/i.test(cfg.baseUrl)));

  let url = cfg.baseUrl;
  let headers: Record<string, string>;
  let payload: Record<string, unknown>;
  const maxTokens = Number(options.maxTokens || 700);
  const temperature = Number(options.temperature ?? 0.25);

  if (useAnthropic) {
    if (!/\/messages$/i.test(url)) url += "/v1/messages";
    payload = {
      model: cfg.model,
      max_tokens: maxTokens,
      temperature,
      messages: messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "") })),
      ...(options.system ? { system: options.system } : {}),
    };
    headers = { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" };
  } else {
    if (!/\/chat\/completions$/i.test(url)) url += "/chat/completions";
    payload = {
      model: cfg.model,
      messages: [
        ...(options.system ? [{ role: "system", content: options.system }] : []),
        ...messages.map((m) => ({ role: m.role, content: String(m.content || "") })),
      ],
      max_tokens: maxTokens,
      temperature,
      stream: false,
    };
    headers = { Authorization: `Bearer ${cfg.apiKey}` };
  }

  const timeoutMs = (options.timeoutSeconds || cfg.timeoutSeconds) * 1000;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    const body = await res.text();
    if (!res.ok) return { success: false, model: cfg.model, error: `AI HTTP ${res.status}: ${body.slice(0, 300)}` };

    const parsed: any = JSON.parse(body);
    let text = "";
    if (Array.isArray(parsed?.content)) {
      text = parsed.content.map((p: any) => (typeof p === "string" ? p : p?.text || "")).join("\n").trim();
    }
    if (!text && Array.isArray(parsed?.choices) && parsed.choices.length) {
      const c = parsed.choices[0] || {};
      text = String(c.message?.content || c.text || c.delta?.content || "").trim();
    }
    if (!text && parsed?.completion) text = String(parsed.completion).trim();
    if (!text && parsed?.output_text) text = String(parsed.output_text).trim();
    if (!text) return { success: false, model: cfg.model, error: "Jawaban AI kosong." };
    return { success: true, model: cfg.model, text };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    const msg = name === "TimeoutError" || name === "AbortError" ? "AI timeout." : err instanceof Error ? err.message : String(err);
    return { success: false, model: cfg.model, error: msg };
  }
}

/** Buang tanda * yang tidak berpasangan agar tidak tampil mentah di WhatsApp. */
export function fixUnbalancedWhatsAppBold(text: string): string {
  let t = String(text || "").replace(/\*\*/g, "*");
  if ((t.match(/\*/g) || []).length % 2 === 0) return t;
  const last = t.lastIndexOf("*");
  if (last >= 0) t = t.slice(0, last) + t.slice(last + 1);
  return t;
}
