"use client";

import { useEffect, useState } from "react";
import { Loader2, PlugZap, ReceiptText, Save } from "lucide-react";

/** Alamat & token API tagihan PDAM: dipakai Cek Tagihan di WhatsApp, Tiara Mobile, Instagram, dan Facebook. */
export function BillingIntegrationCard() {
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [noUji, setNoUji] = useState("");
  const [hasToken, setHasToken] = useState(false);
  const [busy, setBusy] = useState<"load" | "save" | "test" | null>("load");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const terima = (config?: { hasToken?: boolean; baseUrl?: string }) => {
    if (!config) return;
    setHasToken(Boolean(config.hasToken));
    setBaseUrl(config.baseUrl || "");
    setToken("");
  };

  useEffect(() => {
    fetch("/api/integrations/billing")
      .then((r) => r.json())
      .then((json) => json.ok && terima(json.config))
      .catch(() => {})
      .finally(() => setBusy(null));
  }, []);

  const post = async (kind: "save" | "test", payload: Record<string, unknown>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memproses pengaturan API tagihan.");
      setMessage({ ok: true, text: json.message });
      terima(json.config);
    } catch (err: unknown) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Gagal memproses pengaturan API tagihan." });
    } finally {
      setBusy(null);
    }
  };

  const tanpaHttps = /^http:\/\//i.test(baseUrl.trim());

  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13.5px] font-semibold text-fg flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-sky-400" />
            API Tagihan
          </h2>
          <p className="text-[11.5px] text-fg-3 mt-0.5 max-w-2xl">
            Sumber data Cek Tagihan di WhatsApp, Tiara Mobile, Instagram, dan Facebook. Mengganti alamat atau token di
            sini langsung berlaku di semua saluran.
          </p>
        </div>
        <span className={`text-[11px] font-medium ${hasToken ? "text-emerald-500" : "text-fg-3"}`}>
          {busy === "load" ? "Memuat..." : hasToken ? "Token tersimpan (terenkripsi)" : "Token belum diisi"}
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
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://alamat-api-tagihan/webapi/pelanggan"
            className="field bg-surface font-mono"
          />
          {tanpaHttps && (
            <p className="mt-1.5 text-[11px] text-amber-500">
              Alamat ini memakai http://, sehingga token dan data tagihan dikirim tanpa enkripsi. Pakai https:// bila
              tersedia.
            </p>
          )}
        </div>
        <div>
          <label className="label">Token {hasToken && "(terenkripsi)"}</label>
          <input
            type="password"
            autoComplete="new-password"
            data-lpignore="true"
            data-1p-ignore
            spellCheck={false}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={hasToken ? "Tersimpan — isi untuk mengganti" : "Tempel token API tagihan"}
            className="field bg-surface font-mono"
          />
        </div>
      </div>

      <div className="pt-3 border-t border-line flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-2">
          <div>
            <label className="label">Nomor pelanggan untuk uji</label>
            <input
              type="text"
              inputMode="numeric"
              value={noUji}
              onChange={(e) => setNoUji(e.target.value.replace(/\D/g, "").slice(0, 20))}
              placeholder="Nomor ID pelanggan"
              className="field bg-surface font-mono w-48"
            />
          </div>
          <button
            type="button"
            disabled={busy !== null || !hasToken || noUji.length < 4}
            title={hasToken ? "Cek satu nomor pelanggan ke API tagihan" : "Simpan token terlebih dahulu"}
            onClick={() => post("test", { action: "test_billing", noPelanggan: noUji })}
            className="btn-outline h-9 px-3 text-xs"
          >
            {busy === "test" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
            Tes Sambungan
          </button>
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => post("save", { action: "save_billing_config", baseUrl, token })}
          className="btn-solid h-9 px-4"
        >
          {busy === "save" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {busy === "save" ? "Menyimpan..." : "Simpan API Tagihan"}
        </button>
      </div>
    </div>
  );
}
