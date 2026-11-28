"use client";

import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Filter,
  Globe,
  Loader2,
  Lock,
  Play,
  Save,
  SlidersHorizontal,
  Smartphone,
  Wrench,
} from "lucide-react";
import type { DashboardPayload, DashboardSectionKey, DashboardTicketRow } from "./types";
import { BranchRankingView } from "./BranchRankingView";
import { formatDateTime } from "@/lib/utils";
import { SUMBER_ADUAN_OPTIONS } from "@/lib/constants";

interface OperationalViewsProps {
  section: DashboardSectionKey;
  data: DashboardPayload;
  searchQuery: string;
  initialStatusFilter?: string | null;
  period: string;
  onPeriodChange: (val: string) => void;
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

const SUMBER_BADGE: Record<string, string> = {
  WHATSAPP: "bg-emerald-500/12 text-emerald-400",
  APLIKASI: "bg-blue-500/12 text-blue-400",
  LANGSUNG: "bg-amber-500/12 text-amber-400",
};

export function OperationalViews({
  section,
  data,
  searchQuery,
  initialStatusFilter,
  period,
  onPeriodChange,
  selesaiPeriod,
  onSelesaiPeriodChange,
  onOpenDetail,
  onOpenAksi,
  onOpenAlihkan,
}: OperationalViewsProps) {
  const [tableTab, setTableTab] = useState<"fokus" | "terbaru" | "selesai">(
    initialStatusFilter === "SELESAI" ? "selesai" : "fokus"
  );
  const [sumberFilter, setSumberFilter] = useState<string>("ALL");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);

  // Meta FB Messenger & Instagram DM configuration state (Admin only)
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

  const isAdmin =
    Boolean(data.user.isAdmin) ||
    data.user.role === "ADMIN_PUSAT" ||
    data.user.role === "SUPER_ADMIN";

  useEffect(() => {
    if (section !== "integrations" || !isAdmin) return;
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
  }, [section, isAdmin]);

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
      setPingResult(`Error: ${e instanceof Error ? e.message : "Gagal"}`);
    } finally {
      setPinging(false);
    }
  }

  // 1. INTEGRATIONS & AUTOMATION VIEW (STRICTLY ADMIN ONLY)
  if (section === "integrations" || section === "automation") {
    if (!isAdmin) {
      return (
        <div className="bg-[#17181D] border border-[#252730] rounded-xl p-10 text-center space-y-2">
          <Lock className="w-8 h-8 text-[#6B7280] mx-auto" />
          <h3 className="text-sm font-semibold text-[#F3F4F6]">Akses Terbatas</h3>
          <p className="text-xs text-[#9CA3AF]">
            Pengaturan integrasi API dan otomatisasi hanya tersedia untuk akun Administrator Pusat.
          </p>
        </div>
      );
    }

    const baseUrl =
      typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";

    const endpoints = [
      {
        key: "mobile_rpc",
        title: "API Tiara Mobile (V12.13)",
        method: "POST",
        url: `${baseUrl}/api/mobile`,
        desc: "Endpoint resmi aplikasi Tiara Mobile (getCabangList, submitAduan, trackAduan, registerDevice FCM, sendChat).",
        testUrl: "/api/mobile?action=getCabangList",
      },
      {
        key: "wa_bot",
        title: "Webhook Bot WhatsApp (Kirimin.id)",
        method: "POST",
        url: `${baseUrl}/api/webhook/whatsapp`,
        desc: "Alur layanan otomatis Pelanggan (Aduan, Cek Status, Cek Tagihan, Chat Admin) & Petugas lapangan.",
        testUrl: "/api/webhook/whatsapp?wa_ping=1",
      },
      {
        key: "rest_aduan",
        title: "Webhook & REST Aduan Eksternal",
        method: "POST / GET",
        url: `${baseUrl}/api/webhook/aduan`,
        desc: "Upload foto dokumentasi multipart/Base64, koordinat GPS, verifikasi petugas, dan pelacakan tiket.",
        testUrl: "/api/webhook/aduan",
      },
      {
        key: "meta_omnichannel",
        title: "Webhook Meta (Facebook & Instagram)",
        method: "GET / POST",
        url: `${baseUrl}/api/webhook/meta`,
        desc: "Verifikasi Meta Graph v21.0, validasi HMAC-SHA256, sinkronisasi pesan ke Chat Pelanggan (CRM).",
        testUrl: "/api/webhook/meta",
      },
      {
        key: "mobile_upload",
        title: "Unggah Foto Dokumentasi Mobile",
        method: "POST",
        url: `${baseUrl}/api/mobile/upload`,
        desc: "Upload foto JPEG/PNG/WebP dengan validasi tipe berkas & pembatasan laju permintaan.",
        testUrl: "/api/health",
      },
    ];

    return (
      <div className="space-y-4">
        {section === "integrations" && (
          <div className="bg-[#17181D] border border-[#252730] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-400" />
                  Koneksi Meta — Facebook Messenger &amp; Instagram DM (Graph API v21.0)
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Hubungkan Halaman Facebook dan Akun Bisnis Instagram agar pesan pelanggan masuk langsung ke Chat Pelanggan.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border ${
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
                  Facebook: {metaStatus?.facebookConfigured ? "Terhubung" : "Siaga"}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border ${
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
                  Instagram: {metaStatus?.instagramConfigured ? "Terhubung" : "Siaga"}
                </span>
              </div>
            </div>

            {metaMessage && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  metaMessage.ok
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                    : "bg-red-500/10 border-red-500/25 text-red-300"
                }`}
              >
                {metaMessage.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#121317] border border-[#24262F]">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1">
                  URL Callback (Tempel di Meta App Dashboard)
                </div>
                <div className="flex items-center gap-1.5 bg-[#0D0E11] border border-[#24262F] rounded-md px-2.5 py-1.5">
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
                    Token Verifikasi (Hash SHA-256)
                  </span>
                  <button
                    type="button"
                    disabled={metaSaving}
                    onClick={handleGenerateVerifyToken}
                    className="text-[10px] font-medium text-blue-400 hover:underline"
                  >
                    Buat Acak
                  </button>
                </div>
                {generatedVerifyToken ? (
                  <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-2.5 py-1.5">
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
                  <input
                    type="password"
                    value={metaForm.verifyToken}
                    disabled={metaLoading}
                    onChange={(e) => setMetaForm({ ...metaForm, verifyToken: e.target.value })}
                    placeholder={
                      metaStatus?.hasVerifyToken
                        ? "Tersetel (SHA-256) — isi untuk rotasi"
                        : "Klik Buat Acak atau masukkan token baru"
                    }
                    className="enterprise-input h-8 text-xs font-mono"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Facebook Messenger Credentials */}
              <div className="p-3.5 rounded-lg bg-[#121317] border border-[#24262F] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F3F4F6]">Facebook Messenger</span>
                  <button
                    type="button"
                    disabled={metaTesting !== null}
                    onClick={() => handleTestMeta("facebook")}
                    className="h-7 px-2.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center gap-1"
                  >
                    {metaTesting === "facebook" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Play className="w-3 h-3 text-emerald-400" />
                    )}
                    Uji Koneksi FB
                  </button>
                </div>
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">ID Halaman Facebook</label>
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
                    Token Akses Halaman {metaStatus?.facebookTokenPreview && `(tersimpan: ${metaStatus.facebookTokenPreview})`}
                  </label>
                  <input
                    type="password"
                    value={metaForm.facebookPageToken}
                    onChange={(e) => setMetaForm({ ...metaForm, facebookPageToken: e.target.value })}
                    placeholder="Tempel Token Akses (kosongkan jika tidak diubah)"
                    className="enterprise-input h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Instagram DM Credentials */}
              <div className="p-3.5 rounded-lg bg-[#121317] border border-[#24262F] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F3F4F6]">Instagram Bisnis DM</span>
                  <button
                    type="button"
                    disabled={metaTesting !== null}
                    onClick={() => handleTestMeta("instagram")}
                    className="h-7 px-2.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center gap-1"
                  >
                    {metaTesting === "instagram" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Play className="w-3 h-3 text-emerald-400" />
                    )}
                    Uji Koneksi IG
                  </button>
                </div>
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">ID Akun Bisnis Instagram</label>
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
                    Token Akses Instagram {metaStatus?.instagramTokenPreview && `(tersimpan: ${metaStatus.instagramTokenPreview})`}
                  </label>
                  <input
                    type="password"
                    value={metaForm.instagramAccessToken}
                    onChange={(e) => setMetaForm({ ...metaForm, instagramAccessToken: e.target.value })}
                    placeholder="Tempel Token IG (atau gunakan Token Halaman)"
                    className="enterprise-input h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-60">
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
                className="h-9 px-4 rounded-lg bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {metaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {metaSaving ? "Menyimpan..." : "Simpan Koneksi Meta"}
              </button>
            </div>
          </div>
        )}

        <div className="bg-[#17181D] border border-[#252730] rounded-xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#3B82F6]" />
                {section === "automation"
                  ? "Aturan Otomatisasi & Mesin SLA (V12.13)"
                  : "Integrasi API — Tiara Mobile & Bot WhatsApp"}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                Seluruh endpoint terenkripsi aktif langsung pada backend Next.js + PostgreSQL.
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
                  <div className="mt-2.5 flex items-center gap-1.5 bg-[#0D0E11] border border-[#24262F] rounded-md px-2.5 py-1.5">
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
                    className="h-8 px-3 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#E5E7EB] flex items-center gap-1.5"
                  >
                    <Play className="w-3 h-3 text-emerald-400" />
                    Uji Endpoint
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
                  Hasil Uji Endpoint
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
            { title: "Prioritas Otomatis", detail: "Darurat / Tinggi / Sedang / Rendah ditetapkan otomatis dari jenis & kata kunci keluhan." },
            { title: "SLA Universal 24 Jam", detail: "Waktu respons awal terkunci otomatis dari riwayat status pertama." },
            { title: "Notifikasi WA + Push", detail: "Kirim peringatan ke petugas cabang + notifikasi FCM v1 & WA pelanggan." },
            { title: "Anti-Spam & Verifikasi Foto", detail: "Pembatasan laju permintaan WA/Mobile serta pembaruan status otomatis dari foto lapangan." },
          ].map((rule) => (
            <div key={rule.title} className="p-3.5 rounded-xl bg-[#17181D] border border-[#252730]">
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

  // 2. RANKING CABANG VIEW (Premium Modern Branch Performance Module)
  if (section === "ranking") {
    return (
      <BranchRankingView
        branches={data.cabangRanking}
        period={period}
        onPeriodChange={onPeriodChange}
        userCabangId={data.user.cabangId}
      />
    );
  }

  // 3. DAFTAR ADUAN (Unified Single Ticketing Module)
  const rawRows =
    tableTab === "fokus"
      ? data.tables.fokus
      : tableTab === "selesai"
      ? data.tables.selesai
      : data.tables.terbaru;

  const q = searchQuery.trim().toLowerCase();
  const rows = rawRows.filter((r) => {
    if (sumberFilter !== "ALL" && r.sumberCategory !== sumberFilter) return false;
    if (!q) return true;
    return (
      r.id.toLowerCase().includes(q) ||
      r.namaPelanggan.toLowerCase().includes(q) ||
      r.noPelanggan.toLowerCase().includes(q) ||
      r.noHp.toLowerCase().includes(q) ||
      r.cabangNama.toLowerCase().includes(q) ||
      (r.keterangan || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-[#17181D] border border-[#252730] rounded-xl overflow-hidden">
      <div className="p-4 border-b border-[#24262F] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[#121317] border border-[#24262F] rounded-lg p-0.5 overflow-x-auto max-w-full">
          {[
            { key: "fokus" as const, label: "Fokus SLA", count: data.tables.fokus.length },
            { key: "terbaru" as const, label: "Aktif Lainnya", count: data.tables.terbaru.length },
            { key: "selesai" as const, label: "Selesai", count: data.tables.selesai.length },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTableTab(t.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tableTab === t.key
                  ? "bg-[#23252E] text-[#F3F4F6]"
                  : "text-[#6B7280] hover:text-[#D1D5DB]"
              }`}
            >
              <span>{t.label}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#17181D] text-[#9CA3AF] tabular-nums">
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sumber Aduan Filter (Hanya 3 Opsi: Langsung, Call Center / WhatsApp, Tiara Mobile) */}
          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#121317] border border-[#24262F]">
            <Filter className="w-3.5 h-3.5 text-[#6B7280]" />
            <select
              value={sumberFilter}
              onChange={(e) => setSumberFilter(e.target.value)}
              className="bg-transparent text-xs text-[#D1D5DB] outline-none cursor-pointer pr-1"
            >
              <option value="ALL" className="bg-[#17181D]">Semua Sumber</option>
              {SUMBER_ADUAN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#17181D]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {tableTab === "selesai" && (
            <div className="flex items-center gap-1 bg-[#121317] border border-[#24262F] rounded-lg p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onSelesaiPeriodChange("bulan_ini")}
                className={`px-2.5 py-1 rounded-md ${
                  selesaiPeriod === "bulan_ini" ? "bg-[#23252E] text-[#F3F4F6]" : "text-[#6B7280]"
                }`}
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => onSelesaiPeriodChange("bulan_lalu")}
                className={`px-2.5 py-1 rounded-md ${
                  selesaiPeriod === "bulan_lalu" ? "bg-[#23252E] text-[#F3F4F6]" : "text-[#6B7280]"
                }`}
              >
                Bulan Lalu
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#121317] border-b border-[#24262F] text-[11px] uppercase tracking-wider text-[#6B7280]">
            <tr>
              <th className="py-3 px-4">Tiket &amp; Waktu</th>
              <th className="py-3 px-3">Pelanggan</th>
              <th className="py-3 px-3">Cabang &amp; Gangguan</th>
              <th className="py-3 px-3">Sumber</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">SLA</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#22242D]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-[#6B7280]">
                  Tidak ada aduan yang cocok dengan filter saat ini.
                </td>
              </tr>
            ) : (
              rows.slice(0, 50).map((row) => (
                <tr key={row.id} className="hover:bg-[#1D1F26] transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono font-semibold text-[#F3F4F6]">{row.id}</div>
                    <div className="text-[10px] text-[#6B7280] mt-0.5">{formatDateTime(row.waktuMasuk)}</div>
                  </td>
                  <td className="py-3 px-3 max-w-[190px]">
                    <div className="font-medium text-[#E5E7EB] truncate">{row.namaPelanggan}</div>
                    <div className="text-[10px] text-[#6B7280] truncate">
                      {row.noPelanggan} • {row.noHp}
                    </div>
                  </td>
                  <td className="py-3 px-3 max-w-[220px]">
                    <div className="text-[#E5E7EB] truncate">
                      {row.cabangNama.replace(/^Cabang\s+/i, "")} • {row.jenisLabel}
                    </div>
                    <div className="text-[10px] text-[#6B7280] truncate">{row.keterangan || "-"}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-medium ${
                        SUMBER_BADGE[row.sumberCategory] || SUMBER_BADGE.LANGSUNG
                      }`}
                    >
                      {row.sumberLabel}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                        STATUS_BADGE[row.status] || STATUS_BADGE.BATAL
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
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
                  <td className="py-3 px-4 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(row)}
                        title="Lihat Detail"
                        className="h-8 px-2.5 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[#D1D5DB] flex items-center gap-1 text-[11px] font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Detail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAksi(row)}
                        title="Tindak Lanjut / Update Status"
                        className="h-8 px-2.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/25 text-blue-300 flex items-center gap-1 text-[11px] font-medium"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Aksi</span>
                      </button>
                      {isAdmin && row.status !== "SELESAI" && row.status !== "BATAL" && (
                        <button
                          type="button"
                          onClick={() => onOpenAlihkan(row)}
                          title="Alihkan Cabang"
                          className="h-8 w-8 rounded-lg bg-[#1E2027] hover:bg-amber-500/15 border border-[#2B2E3A] text-[#9CA3AF] hover:text-amber-400 flex items-center justify-center"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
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
