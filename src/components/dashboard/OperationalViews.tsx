"use client";

import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Globe,
  Loader2,
  Play,
  Save,
  SlidersHorizontal,
  Smartphone,
  Wrench,
} from "lucide-react";
import type { DashboardPayload, DashboardSectionKey, DashboardTicketRow } from "./types";
import { formatDateTime } from "@/lib/utils";

interface OperationalViewsProps {
  section: DashboardSectionKey;
  data: DashboardPayload;
  searchQuery: string;
  initialStatusFilter?: string | null;
  selesaiPeriod: string;
  onSelesaiPeriodChange: (val: string) => void;
  onOpenDetail: (aduan: DashboardTicketRow) => void;
  onOpenAksi: (aduan: DashboardTicketRow) => void;
  onOpenAlihkan: (aduan: DashboardTicketRow) => void;
}

const STATUS_BADGE: Record<string, string> = {
  BARU: "bg-blue-500/15 text-blue-400 border-blue-500/25",
  DIRESPONS: "bg-cyan-500/15 text-cyan-400 border-cyan-500/25",
  PROSES: "bg-indigo-500/15 text-indigo-400 border-indigo-500/25",
  DALAM_PENGERJAAN: "bg-amber-500/15 text-amber-400 border-amber-500/25",
  KENDALA: "bg-red-500/15 text-red-400 border-red-500/25",
  DITUNDA: "bg-orange-500/15 text-orange-400 border-orange-500/25",
  SELESAI: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  BATAL: "bg-[#23252E] text-[#9CA3AF] border-[#303340]",
};

export function OperationalViews({
  section,
  data,
  searchQuery,
  initialStatusFilter,
  selesaiPeriod,
  onSelesaiPeriodChange,
  onOpenDetail,
  onOpenAksi,
  onOpenAlihkan,
}: OperationalViewsProps) {
  const [tableTab, setTableTab] = useState<"fokus" | "terbaru" | "selesai">(
    initialStatusFilter === "SELESAI" ? "selesai" : "fokus"
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);

  // Meta FB Messenger & Instagram DM configuration state
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaSaving, setMetaSaving] = useState(false);
  const [metaTesting, setMetaTesting] = useState<"facebook" | "instagram" | null>(null);
  const [metaMessage, setMetaMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [metaStatus, setMetaStatus] = useState<{
    hasVerifyToken: boolean;
    facebookConfigured: boolean;
    instagramConfigured: boolean;
    facebookTokenPreview: string;
    instagramTokenPreview: string;
    facebookThreads: number;
    instagramThreads: number;
  } | null>(null);
  const [generatedVerifyToken, setGeneratedVerifyToken] = useState<string | null>(null);
  const [metaForm, setMetaForm] = useState({
    verifyToken: "",
    appSecret: "",
    facebookPageId: "",
    facebookPageToken: "",
    instagramAccountId: "",
    instagramAccessToken: "",
    autoReplyEnabled: true,
  });

  const canManageMeta = data.user.role === "ADMIN_PUSAT" || data.user.role === "SUPER_ADMIN";

  useEffect(() => {
    if (section !== "integrations") return;
    setMetaLoading(true);
    fetch("/api/integrations/meta")
      .then((r) => r.json())
      .then((json) => {
        if (json.ok && json.config) {
          setMetaStatus({
            hasVerifyToken: Boolean(json.config.hasVerifyToken),
            facebookConfigured: Boolean(json.config.facebookConfigured),
            instagramConfigured: Boolean(json.config.instagramConfigured),
            facebookTokenPreview: json.config.facebookTokenPreview || "",
            instagramTokenPreview: json.config.instagramTokenPreview || "",
            facebookThreads: json.stats?.facebookThreads || 0,
            instagramThreads: json.stats?.instagramThreads || 0,
          });
          setMetaForm((prev) => ({
            ...prev,
            facebookPageId: json.config.facebookPageId || "",
            instagramAccountId: json.config.instagramAccountId || "",
            autoReplyEnabled: json.config.autoReplyEnabled !== false,
          }));
        }
      })
      .catch(() => {})
      .finally(() => setMetaLoading(false));
  }, [section]);

  const handleGenerateVerifyToken = async () => {
    setMetaSaving(true);
    setMetaMessage(null);
    try {
      const res = await fetch("/api/integrations/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_verify_token" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal membuat verify token.");
      setGeneratedVerifyToken(json.generatedVerifyToken || null);
      setMetaStatus((prev) => (prev ? { ...prev, hasVerifyToken: true } : prev));
      setMetaMessage({ ok: true, text: json.message });
    } catch (err: unknown) {
      setMetaMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal membuat verify token.",
      });
    } finally {
      setMetaSaving(false);
    }
  };

  const handleSaveMeta = async () => {
    setMetaSaving(true);
    setMetaMessage(null);
    try {
      const res = await fetch("/api/integrations/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_meta_config", ...metaForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal menyimpan konfigurasi Meta.");
      setMetaMessage({ ok: true, text: json.message });
      setMetaForm((prev) => ({
        ...prev,
        appSecret: "",
        facebookPageToken: "",
        instagramAccessToken: "",
      }));
      const fresh = await fetch("/api/integrations/meta").then((r) => r.json());
      if (fresh.ok && fresh.config) {
        setMetaStatus({
          hasVerifyToken: Boolean(fresh.config.hasVerifyToken),
          facebookConfigured: Boolean(fresh.config.facebookConfigured),
          instagramConfigured: Boolean(fresh.config.instagramConfigured),
          facebookTokenPreview: fresh.config.facebookTokenPreview || "",
          instagramTokenPreview: fresh.config.instagramTokenPreview || "",
          facebookThreads: fresh.stats?.facebookThreads || 0,
          instagramThreads: fresh.stats?.instagramThreads || 0,
        });
      }
    } catch (err: unknown) {
      setMetaMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan konfigurasi Meta.",
      });
    } finally {
      setMetaSaving(false);
    }
  };

  const handleTestMeta = async (channel: "facebook" | "instagram") => {
    setMetaTesting(channel);
    setMetaMessage(null);
    try {
      const res = await fetch("/api/integrations/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: channel === "facebook" ? "test_facebook" : "test_instagram",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Koneksi gagal.");
      setMetaMessage({
        ok: true,
        text: `${channel === "facebook" ? "Facebook Page" : "Instagram"} terhubung: ${json.accountName} (ID: ${json.accountId})`,
      });
    } catch (err: unknown) {
      setMetaMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Koneksi Meta gagal.",
      });
    } finally {
      setMetaTesting(null);
    }
  };

  const canReassign = data.user.role === "ADMIN_PUSAT" || data.user.role === "SUPER_ADMIN";

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  async function runApiTest(endpoint: string) {
    setPinging(true);
    setPingResult(null);
    try {
      const res = await fetch(endpoint);
      const json = await res.json();
      setPingResult(JSON.stringify(json, null, 2));
    } catch (e: unknown) {
      setPingResult(`Error: ${e instanceof Error ? e.message : "Failed"}`);
    } finally {
      setPinging(false);
    }
  }

  // 1. INTEGRATIONS & AUTOMATION VIEW (Mobile App V12.13 + WhatsApp Bot Kirimin.id)
  if (section === "integrations" || section === "automation") {
    const baseUrl =
      typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";

    const endpoints = [
      {
        key: "mobile_rpc",
        title: "Tiara Mobile API (Apps Script V12.13 Drop-In)",
        method: "POST",
        url: `${baseUrl}/api/mobile`,
        desc: "Kompatibel 1:1 dengan 12_Mobile_API.gs (actions: getCabangList, submitAduan, trackAduan non-PII, registerDevice FCM v1).",
        testUrl: "/api/mobile?action=getCabangList",
      },
      {
        key: "wa_bot",
        title: "WhatsApp Bot Webhook (Kirimin.id Gateway)",
        method: "POST",
        url: `${baseUrl}/api/webhook/whatsapp`,
        desc: "State machine Pelanggan (Buat Aduan, Cek Status, Cek Tagihan, Info Layanan, Chat Admin) & Petugas (respon/selesai + foto).",
        testUrl: "/api/webhook/whatsapp?wa_ping=1",
      },
      {
        key: "rest_aduan",
        title: "Webhook & REST Aduan (Mobile V2.1 / External)",
        method: "POST / GET",
        url: `${baseUrl}/api/webhook/aduan`,
        desc: "Mendukung multipart photo upload, Base64, GPS koordinat, cek role petugas (?phone=), dan tracking tiket.",
        testUrl: "/api/webhook/aduan",
      },
      {
        key: "meta_omnichannel",
        title: "Meta Webhook (Facebook Messenger & Instagram DM)",
        method: "GET / POST",
        url: `${baseUrl}/api/webhook/meta`,
        desc: "Handshake verifikasi Meta Graph v21.0, validasi X-Hub-Signature-256, sinkronisasi ke Inbox CRM + auto-tiket aduan.",
        testUrl: "/api/webhook/meta",
      },
      {
        key: "mobile_upload",
        title: "Mobile Image Upload Endpoint",
        method: "POST",
        url: `${baseUrl}/api/mobile/upload`,
        desc: "Upload foto dokumentasi JPEG/PNG/WebP (multipart/form-data atau base64) dengan validasi magic bytes & rate limit.",
        testUrl: "/api/health",
      },
    ];

    return (
      <div className="space-y-4">
        {/* META FACEBOOK MESSENGER & INSTAGRAM DM CONNECTOR */}
        {section === "integrations" && (
          <div className="bg-[#17181D] border border-[#252730] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-400" />
                  Connect Meta — Facebook Messenger &amp; Instagram DM (Graph API v21.0)
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Hubungkan Facebook Page dan Instagram Business Account agar pesan masuk &amp; laporan gangguan otomatis tercatat di Dashboard dan Inbox.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${
                    metaStatus?.facebookConfigured
                      ? "bg-emerald-500/12 border-emerald-500/25 text-emerald-400"
                      : "bg-amber-500/10 border-amber-500/25 text-amber-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      metaStatus?.facebookConfigured ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  FB: {metaStatus?.facebookConfigured ? "Connected" : "Standby"}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${
                    metaStatus?.instagramConfigured
                      ? "bg-emerald-500/12 border-emerald-500/25 text-emerald-400"
                      : "bg-amber-500/10 border-amber-500/25 text-amber-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      metaStatus?.instagramConfigured ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  IG: {metaStatus?.instagramConfigured ? "Connected" : "Standby"}
                </span>
              </div>
            </div>

            {metaMessage && (
              <div
                className={`p-3 rounded-md text-xs border ${
                  metaMessage.ok
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                    : "bg-red-500/10 border-red-500/25 text-red-300"
                }`}
              >
                {metaMessage.text}
              </div>
            )}

            {/* Webhook Callback URL & Verify Token */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-md bg-[#121317] border border-[#24262F]">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  Callback URL (Tempel di Meta App Dashboard)
                </div>
                <div className="flex items-center gap-1.5 bg-[#0D0E11] border border-[#24262F] rounded px-2.5 py-1.5">
                  <code className="text-[11px] font-mono text-[#D1D5DB] truncate flex-1">
                    {baseUrl}/api/webhook/meta
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText("meta_cb", `${baseUrl}/api/webhook/meta`)}
                    className="p-1 text-[#6B7280] hover:text-[#F3F4F6]"
                  >
                    {copiedKey === "meta_cb" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Verify Token (Disimpan SHA-256 Hash)
                  </span>
                  {canManageMeta && (
                    <button
                      type="button"
                      disabled={metaSaving}
                      onClick={handleGenerateVerifyToken}
                      className="text-[10px] font-medium text-blue-400 hover:underline"
                    >
                      Generate Acak
                    </button>
                  )}
                </div>
                {generatedVerifyToken ? (
                  <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded px-2.5 py-1.5">
                    <code className="text-[11px] font-mono text-emerald-300 truncate flex-1">
                      {generatedVerifyToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("meta_vt", generatedVerifyToken)}
                      className="p-1 text-emerald-400 hover:text-emerald-300"
                      title="Salin sekarang — hanya ditampilkan 1x"
                    >
                      {copiedKey === "meta_vt" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={metaForm.verifyToken}
                      disabled={!canManageMeta || metaLoading}
                      onChange={(e) => setMetaForm({ ...metaForm, verifyToken: e.target.value })}
                      placeholder={
                        metaStatus?.hasVerifyToken
                          ? "Tersetel (SHA-256 hashed) — isi untuk rotasi"
                          : "Klik Generate Acak atau masukkan token baru"
                      }
                      className="enterprise-input h-8 text-xs font-mono"
                    />
                  </div>
                )}
              </div>
            </div>

            {canManageMeta && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Facebook Messenger Credentials */}
                  <div className="p-3.5 rounded-md bg-[#121317] border border-[#24262F] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#F3F4F6]">Facebook Messenger</span>
                      <button
                        type="button"
                        disabled={metaTesting !== null}
                        onClick={() => handleTestMeta("facebook")}
                        className="h-6 px-2 rounded bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[10px] font-medium text-[#D1D5DB] flex items-center gap-1"
                      >
                        {metaTesting === "facebook" ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                        Test FB
                      </button>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">Facebook Page ID</label>
                      <input
                        type="text"
                        value={metaForm.facebookPageId}
                        onChange={(e) => setMetaForm({ ...metaForm, facebookPageId: e.target.value })}
                        placeholder="Contoh: 109876543210123"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">
                        Page Access Token {metaStatus?.facebookTokenPreview && `(tersimpan: ${metaStatus.facebookTokenPreview})`}
                      </label>
                      <input
                        type="password"
                        value={metaForm.facebookPageToken}
                        onChange={(e) => setMetaForm({ ...metaForm, facebookPageToken: e.target.value })}
                        placeholder="Tempel Page Access Token (kosongkan jika tidak diubah)"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Instagram DM Credentials */}
                  <div className="p-3.5 rounded-md bg-[#121317] border border-[#24262F] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#F3F4F6]">Instagram Business DM</span>
                      <button
                        type="button"
                        disabled={metaTesting !== null}
                        onClick={() => handleTestMeta("instagram")}
                        className="h-6 px-2 rounded bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[10px] font-medium text-[#D1D5DB] flex items-center gap-1"
                      >
                        {metaTesting === "instagram" ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Play className="w-2.5 h-2.5 text-emerald-400" />
                        )}
                        Test IG
                      </button>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">Instagram Business Account ID</label>
                      <input
                        type="text"
                        value={metaForm.instagramAccountId}
                        onChange={(e) => setMetaForm({ ...metaForm, instagramAccountId: e.target.value })}
                        placeholder="Contoh: 17841400008460056"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#9CA3AF] mb-1">
                        Instagram Access Token {metaStatus?.instagramTokenPreview && `(tersimpan: ${metaStatus.instagramTokenPreview})`}
                      </label>
                      <input
                        type="password"
                        value={metaForm.instagramAccessToken}
                        onChange={(e) => setMetaForm({ ...metaForm, instagramAccessToken: e.target.value })}
                        placeholder="Tempel IG Access Token (atau gunakan Page Token)"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="w-56">
                      <input
                        type="password"
                        value={metaForm.appSecret}
                        onChange={(e) => setMetaForm({ ...metaForm, appSecret: e.target.value })}
                        placeholder="Meta App Secret (opsional, untuk HMAC)"
                        className="enterprise-input h-8 text-xs font-mono"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={metaForm.autoReplyEnabled}
                        onChange={(e) => setMetaForm({ ...metaForm, autoReplyEnabled: e.target.checked })}
                        className="accent-blue-500"
                      />
                      Auto-buat tiket &amp; balas ID tiket otomatis
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={metaSaving}
                    onClick={handleSaveMeta}
                    className="h-8 px-4 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {metaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    {metaSaving ? "Menyimpan..." : "Simpan Koneksi Meta"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <div className="bg-[#17181D] border border-[#252730] rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#3B82F6]" />
                {section === "automation"
                  ? "Automation & SLA Engine Rules (V12.13)"
                  : "API Integrations — Mobile App & WhatsApp Bot"}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                Seluruh logic Apps Script (PRD V12.13) aktif langsung di backend Next.js + PostgreSQL.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {endpoints.map((ep) => (
              <div
                key={ep.key}
                className="p-3.5 rounded-lg bg-[#121317] border border-[#24262F] flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F3F4F6]">{ep.title}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">
                      {ep.method}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1">{ep.desc}</p>
                  <div className="mt-2.5 flex items-center gap-1.5 bg-[#0D0E11] border border-[#24262F] rounded px-2.5 py-1.5">
                    <code className="text-[11px] font-mono text-[#D1D5DB] truncate flex-1">
                      {ep.url}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(ep.key, ep.url)}
                      className="p-1 text-[#6B7280] hover:text-[#F3F4F6]"
                      title="Salin URL"
                    >
                      {copiedKey === ep.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => runApiTest(ep.testUrl)}
                    disabled={pinging}
                    className="h-7 px-2.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#E5E7EB] flex items-center gap-1.5"
                  >
                    <Play className="w-3 h-3 text-emerald-400" />
                    Test Live Endpoint
                  </button>
                </div>
              </div>
            ))}
          </div>

          {pingResult && (
            <div className="mt-4 p-3 rounded-lg bg-[#0D0E11] border border-[#24262F]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Live Response Preview
                </span>
                <button
                  type="button"
                  onClick={() => setPingResult(null)}
                  className="text-[11px] text-[#6B7280] hover:text-[#F3F4F6]"
                >
                  Tutup
                </button>
              </div>
              <pre className="text-[11px] font-mono text-[#D1D5DB] overflow-x-auto max-h-56">
                {pingResult}
              </pre>
            </div>
          )}
        </div>

        {/* Automation Rules Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { title: "Auto-Priority Engine", detail: "Darurat / Tinggi / Sedang / Rendah otomatis dari jenis & kata kunci keluhan." },
            { title: "SLA Universal 24 Jam", detail: "Timestamp respons terkunci otomatis dari log status pertama (V11.10.6)." },
            { title: "Auto-Notif WA + FCM", detail: "Kirim alert ke petugas cabang + push FCM v1 & WA 24h window ke pelanggan." },
            { title: "Anti-Spam & Photo Gate", detail: "Rate limit 15/hari WA, 3/6j Mobile, auto-status dari Foto Respons & Selesai." },
          ].map((rule) => (
            <div key={rule.title} className="p-3.5 rounded-lg bg-[#17181D] border border-[#252730]">
              <div className="text-xs font-semibold text-[#F3F4F6] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#3B82F6]" />
                {rule.title}
              </div>
              <p className="text-[11px] text-[#9CA3AF] mt-1.5 leading-relaxed">{rule.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. AGENTS & BRANCH LEADERBOARD VIEW
  if (section === "agents") {
    return (
      <div className="bg-[#17181D] border border-[#252730] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#24262F] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#F3F4F6]">Performa Cabang &amp; Petugas</h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              Peringkat kepatuhan SLA respons awal (24 jam) dan kecepatan rata-rata penanganan
            </p>
          </div>
          <span className="text-xs text-[#6B7280]">{data.cabangRanking.length} Unit Cabang</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#121317] border-b border-[#24262F] text-[11px] uppercase tracking-wider text-[#6B7280]">
              <tr>
                <th className="py-2.5 px-4">Cabang</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Aktif</th>
                <th className="py-2.5 px-3 text-right">Selesai</th>
                <th className="py-2.5 px-3 text-right">Lewat SLA</th>
                <th className="py-2.5 px-3 text-right">Rata-rata Respons</th>
                <th className="py-2.5 px-4 text-right">Tepat SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#22242D]">
              {data.cabangRanking.map((c) => (
                <tr key={c.id} className="hover:bg-[#1D1F26] transition-colors">
                  <td className="py-2.5 px-4 font-medium text-[#F3F4F6]">
                    {c.nama} <span className="text-[#6B7280] font-mono text-[10px]">({c.kode})</span>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#D1D5DB]">{c.total}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-amber-400">{c.aktif}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-400">{c.selesai}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-red-400">{c.lewatSla}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#9CA3AF]">{c.avgResponseText}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-400 font-medium">
                      {c.onTimePercent}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 3. TICKETING / CONVERSATIONS / CUSTOMERS OPERATIONAL TABLE
  const rawRows =
    tableTab === "fokus"
      ? data.tables.fokus
      : tableTab === "selesai"
      ? data.tables.selesai
      : data.tables.terbaru;

  const q = searchQuery.trim().toLowerCase();
  const rows = q
    ? rawRows.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.namaPelanggan.toLowerCase().includes(q) ||
          r.noPelanggan.toLowerCase().includes(q) ||
          r.noHp.toLowerCase().includes(q) ||
          r.cabangNama.toLowerCase().includes(q) ||
          (r.keterangan || "").toLowerCase().includes(q)
      )
    : rawRows;

  return (
    <div className="bg-[#17181D] border border-[#252730] rounded-lg overflow-hidden">
      <div className="p-3.5 border-b border-[#24262F] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#121317] border border-[#24262F] rounded-md p-0.5 overflow-x-auto max-w-full">
          {[
            { key: "fokus" as const, label: "Fokus SLA", count: data.tables.fokus.length },
            { key: "terbaru" as const, label: "Aktif Lainnya", count: data.tables.terbaru.length },
            { key: "selesai" as const, label: "Selesai", count: data.tables.selesai.length },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTableTab(t.key)}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tableTab === t.key
                  ? "bg-[#23252E] text-[#F3F4F6]"
                  : "text-[#6B7280] hover:text-[#D1D5DB]"
              }`}
            >
              <span>{t.label}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#17181D] text-[#9CA3AF] tabular-nums">
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {tableTab === "selesai" && (
          <div className="flex items-center gap-1 bg-[#121317] border border-[#24262F] rounded-md p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSelesaiPeriodChange("bulan_ini")}
              className={`px-2 py-0.5 rounded ${
                selesaiPeriod === "bulan_ini" ? "bg-[#23252E] text-[#F3F4F6]" : "text-[#6B7280]"
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => onSelesaiPeriodChange("bulan_lalu")}
              className={`px-2 py-0.5 rounded ${
                selesaiPeriod === "bulan_lalu" ? "bg-[#23252E] text-[#F3F4F6]" : "text-[#6B7280]"
              }`}
            >
              Bulan Lalu
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#121317] border-b border-[#24262F] text-[11px] uppercase tracking-wider text-[#6B7280]">
            <tr>
              <th className="py-2.5 px-3.5">Tiket &amp; Waktu</th>
              <th className="py-2.5 px-3">Pelanggan</th>
              <th className="py-2.5 px-3">Cabang &amp; Gangguan</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">SLA</th>
              <th className="py-2.5 px-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#22242D]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-[#6B7280]">
                  Tidak ada tiket yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              rows.slice(0, 40).map((row) => (
                <tr key={row.id} className="hover:bg-[#1D1F26] transition-colors">
                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                    <div className="font-mono font-semibold text-[#F3F4F6]">{row.id}</div>
                    <div className="text-[10px] text-[#6B7280] mt-0.5">{formatDateTime(row.waktuMasuk)}</div>
                  </td>
                  <td className="py-2.5 px-3 max-w-[190px]">
                    <div className="font-medium text-[#E5E7EB] truncate">{row.namaPelanggan}</div>
                    <div className="text-[10px] text-[#6B7280] truncate">
                      {row.noPelanggan} • {row.noHp}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 max-w-[220px]">
                    <div className="text-[#E5E7EB] truncate">
                      {row.cabangNama.replace(/^Cabang\s+/i, "")} • {row.jenisLabel}
                    </div>
                    <div className="text-[10px] text-[#6B7280] truncate">{row.keterangan || "-"}</div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                        STATUS_BADGE[row.status] || STATUS_BADGE.BATAL
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`text-[11px] font-medium ${
                        row.sla.statusClass === "late"
                          ? "text-red-400"
                          : row.sla.statusClass === "warning"
                          ? "text-amber-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {row.sla.statusLabel}
                    </span>
                    <div className="text-[10px] text-[#6B7280]">{row.sla.selisihText}</div>
                  </td>
                  <td className="py-2.5 px-3.5 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(row)}
                        title="Lihat Detail"
                        className="h-7 px-2 rounded bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[#D1D5DB] flex items-center gap-1 text-[11px]"
                      >
                        <Eye className="w-3 h-3" />
                        <span className="hidden sm:inline">Detail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAksi(row)}
                        title="Tindak Lanjut / Update Status"
                        className="h-7 px-2 rounded bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/25 text-blue-300 flex items-center gap-1 text-[11px]"
                      >
                        <Wrench className="w-3 h-3" />
                        <span className="hidden sm:inline">Aksi</span>
                      </button>
                      {canReassign && row.status !== "SELESAI" && row.status !== "BATAL" && (
                        <button
                          type="button"
                          onClick={() => onOpenAlihkan(row)}
                          title="Alihkan Cabang"
                          className="h-7 w-7 rounded bg-[#1E2027] hover:bg-amber-500/15 border border-[#2B2E3A] text-[#9CA3AF] hover:text-amber-400 flex items-center justify-center"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
