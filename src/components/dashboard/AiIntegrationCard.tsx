"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2, PlugZap, Save } from "lucide-react";
import { ToggleSwitch } from "@/components/ui/Controls";

interface AiForm {
  apiKey: string;
  baseUrl: string;
  model: string;
  format: string;
  timeoutSeconds: number;
  customerEnabled: boolean;
  direksiEnabled: boolean;
}

const EMPTY: AiForm = {
  apiKey: "",
  baseUrl: "",
  model: "",
  format: "AUTO",
  timeoutSeconds: 10,
  customerEnabled: false,
  direksiEnabled: false,
};

/** Pengaturan API AI bersama: TIARA Asisten Virtual pelanggan dan Asisten Virtual Direksi. */
export function AiIntegrationCard() {
  const [form, setForm] = useState<AiForm>(EMPTY);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [busy, setBusy] = useState<"load" | "save" | "test" | null>("load");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/integrations/ai")
      .then((r) => r.json())
      .then((json) => {
        if (json.ok && json.config) {
          setHasApiKey(Boolean(json.config.hasApiKey));
          setForm({ ...EMPTY, ...json.config, apiKey: "" });
        }
      })
      .catch(() => {})
      .finally(() => setBusy(null));
  }, []);

  const post = async (kind: "save" | "test", payload: Record<string, unknown>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memproses pengaturan AI.");
      setMessage({ ok: true, text: json.message });
      if (json.config) {
        setHasApiKey(Boolean(json.config.hasApiKey));
        setForm({ ...EMPTY, ...json.config, apiKey: "" });
      }
    } catch (err: unknown) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Gagal memproses pengaturan AI." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13.5px] font-semibold text-fg flex items-center gap-2">
            <Bot className="w-4 h-4 text-sky-400" />
            Asisten AI (Bot WhatsApp)
          </h2>
          <p className="text-[11.5px] text-fg-3 mt-0.5 max-w-2xl">
            Satu API dipakai bersama untuk bantuan pelanggan di menu awal dan Tanya Asisten Virtual direksi. Bila AI
            mati atau gagal, bot memakai menu otomatis seperti biasa.
          </p>
        </div>
        <span className={`text-[11px] font-medium ${hasApiKey ? "text-emerald-500" : "text-fg-3"}`}>
          {busy === "load" ? "Memuat..." : hasApiKey ? "Kunci API tersimpan (terenkripsi)" : "Kunci API belum diisi"}
        </span>
      </div>

      {message && (
        <div
          className={`text-[12px] rounded-lg border px-3 py-2 ${
            message.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500" : "border-rose-500/30 bg-rose-500/10 text-rose-500"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="label">Alamat API (Base URL)</label>
          <input
            type="url"
            value={form.baseUrl}
            onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
            placeholder="https://api.penyedia-ai.com/v1"
            className="field bg-surface font-mono"
          />
        </div>
        <div>
          <label className="label">Kunci API {hasApiKey && "(terenkripsi)"}</label>
          <input
            type="password"
            autoComplete="off"
            value={form.apiKey}
            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
            placeholder={hasApiKey ? "Tersimpan — isi untuk mengganti" : "Tempel kunci API"}
            className="field bg-surface font-mono"
          />
        </div>
        <div>
          <label className="label">Model</label>
          <input
            type="text"
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
            placeholder="nama model dari penyedia"
            className="field bg-surface font-mono"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Format API</label>
            <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })} className="field bg-surface">
              <option value="AUTO">Otomatis</option>
              <option value="OPENAI">OpenAI-compatible</option>
              <option value="ANTHROPIC">Anthropic</option>
            </select>
          </div>
          <div>
            <label className="label">Batas waktu (detik)</label>
            <input
              type="number"
              min={3}
              max={60}
              value={form.timeoutSeconds}
              onChange={(e) => setForm({ ...form, timeoutSeconds: Number(e.target.value) })}
              className="field bg-surface"
            />
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <ToggleSwitch
            checked={form.customerEnabled}
            onChange={(val) => setForm({ ...form, customerEnabled: val })}
            label="Bantuan AI pelanggan"
          />
          <ToggleSwitch
            checked={form.direksiEnabled}
            onChange={(val) => setForm({ ...form, direksiEnabled: val })}
            label="Asisten Virtual direksi"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy !== null || !hasApiKey}
            title={hasApiKey ? "Kirim satu pertanyaan uji ke API" : "Simpan kunci API terlebih dahulu"}
            onClick={() => post("test", { action: "test_ai" })}
            className="btn-outline h-9 px-3 text-xs"
          >
            {busy === "test" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
            Uji Koneksi
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => post("save", { action: "save_ai_config", ...form })}
            className="btn-solid h-9 px-4"
          >
            {busy === "save" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {busy === "save" ? "Menyimpan..." : "Simpan Pengaturan AI"}
          </button>
        </div>
      </div>
    </div>
  );
}
