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
  Lock,
  Play,
  Save,
  SlidersHorizontal,
  Smartphone,
  Wrench,
} from "lucide-react";
import type { DashboardPayload, DashboardSectionKey, DashboardTicketRow } from "./types";
import { BranchRankingView } from "./BranchRankingView";
import { ReportsView } from "./ReportsView";
import { SettingsView } from "./SettingsView";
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
  onOpenTicket: (
    aduan: DashboardTicketRow,
    tab?: "ringkasan" | "aksi" | "docs" | "wa" | "alihkan"
  ) => void;
  onRefreshDashboard: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  BARU: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  DIRESPONS: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400",
  PROSES: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
  DALAM_PENGERJAAN: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  KENDALA: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  DITUNDA: "bg-orange-500/12 text-orange-600 dark:text-orange-400",
  SELESAI: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  BATAL: "bg-surface-2 text-fg-3",
};

const SUMBER_BADGE: Record<string, string> = {
  WHATSAPP: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  APLIKASI: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  LANGSUNG: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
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
  onOpenTicket,
  onRefreshDashboard,
}: OperationalViewsProps) {
  const [tableTab, setTableTab] = useState<"semua" | "fokus" | "terbaru" | "selesai">(
    initialStatusFilter === "SELESAI" ? "selesai" : "semua"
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

  // FULL-PAGE VIEWS: Ranking Cabang, Laporan & Ekspor, Pengaturan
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

  if (section === "reports") {
    return <ReportsView user={data.user} />;
  }

  if (section === "settings") {
    return <SettingsView isAdmin={isAdmin} onUpdated={onRefreshDashboard} />;
  }

  // INTEGRATIONS & AUTOMATION (STRICTLY ADMIN ONLY)
  if (section === "integrations" || section === "automation") {
    if (!isAdmin) {
      return (
        <div className="card p-12 text-center space-y-2">
          <Lock className="w-8 h-8 text-fg-3 mx-auto" />
          <h3 className="text-sm font-semibold text-fg">Akses Khusus Administrator</h3>
          <p className="text-xs text-fg-2">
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
      <div className="space-y-5">
        {section === "integrations" && (
          <div className="card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary" />
                  Koneksi Meta — Facebook Messenger &amp; Instagram DM (Graph API v21.0)
                </h2>
                <p className="text-xs text-fg-2 mt-0.5">
                  Token dienkripsi AES-256-GCM di server dan tidak pernah dikirim balik ke browser.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                    metaStatus?.facebookConfigured
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/12 text-amber-600 dark:text-amber-400"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                    metaStatus?.instagramConfigured
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/12 text-amber-600 dark:text-amber-400"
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
                className={`p-3.5 rounded-xl text-xs font-medium ${
                  metaMessage.ok
                    ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                    : "bg-rose-500/12 text-rose-700 dark:text-rose-400"
                }`}
              >
                {metaMessage.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 inset-panel p-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 mb-1.5">
                  URL Callback (Meta App Dashboard)
                </div>
                <div className="flex items-center gap-2 bg-surface rounded-xl px-3 py-2 shadow-card">
                  <code className="text-xs font-mono text-fg truncate flex-1">
                    {baseUrl}/api/webhook/meta
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText("meta_cb", `${baseUrl}/api/webhook/meta`)}
                    className="p-1 text-fg-3 hover:text-fg"
                  >
                    {copiedKey === "meta_cb" ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                    Token Verifikasi (Hash SHA-256)
                  </span>
                  <button
                    type="button"
                    disabled={metaSaving}
                    onClick={handleGenerateVerifyToken}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Buat Acak
                  </button>
                </div>
                {generatedVerifyToken ? (
                  <div className="flex items-center gap-2 bg-emerald-500/12 rounded-xl px-3 py-2">
                    <code className="text-xs font-mono text-emerald-700 dark:text-emerald-300 truncate flex-1">
                      {generatedVerifyToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("meta_vt", generatedVerifyToken)}
                      className="p-1 text-emerald-600 dark:text-emerald-400"
                      title="Salin sekarang — hanya ditampilkan 1x"
                    >
                      {copiedKey === "meta_vt" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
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
                    className="field bg-surface text-xs font-mono"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="inset-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-fg">Facebook Messenger</span>
                  <button
                    type="button"
                    disabled={metaTesting !== null}
                    onClick={() => handleTestMeta("facebook")}
                    className="h-8 px-3 rounded-lg bg-surface hover:bg-surface-3 text-xs font-semibold text-fg flex items-center gap-1.5 shadow-card"
                  >
                    {metaTesting === "facebook" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    Uji FB
                  </button>
                </div>
                <div>
                  <label className="label">ID Halaman Facebook</label>
                  <input
                    type="text"
                    value={metaForm.facebookPageId}
                    onChange={(e) => setMetaForm({ ...metaForm, facebookPageId: e.target.value })}
                    placeholder="Contoh: 109876543210123"
                    className="field bg-surface font-mono"
                  />
                </div>
                <div>
                  <label className="label">
                    Token Akses Halaman{" "}
                    {metaStatus?.facebookConfigured && "(tersimpan terenkripsi)"}
                  </label>
                  <input
                    type="password"
                    value={metaForm.facebookPageToken}
                    onChange={(e) => setMetaForm({ ...metaForm, facebookPageToken: e.target.value })}
                    placeholder="Tempel Token Akses baru (kosongkan jika tetap)"
                    className="field bg-surface font-mono"
                  />
                </div>
              </div>

              <div className="inset-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-fg">Instagram Bisnis DM</span>
                  <button
                    type="button"
                    disabled={metaTesting !== null}
                    onClick={() => handleTestMeta("instagram")}
                    className="h-8 px-3 rounded-lg bg-surface hover:bg-surface-3 text-xs font-semibold text-fg flex items-center gap-1.5 shadow-card"
                  >
                    {metaTesting === "instagram" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    Uji IG
                  </button>
                </div>
                <div>
                  <label className="label">ID Akun Bisnis Instagram</label>
                  <input
                    type="text"
                    value={metaForm.instagramAccountId}
                    onChange={(e) => setMetaForm({ ...metaForm, instagramAccountId: e.target.value })}
                    placeholder="Contoh: 17841400008460056"
                    className="field bg-surface font-mono"
                  />
                </div>
                <div>
                  <label className="label">
                    Token Akses Instagram{" "}
                    {metaStatus?.instagramConfigured && "(tersimpan terenkripsi)"}
                  </label>
                  <input
                    type="password"
                    value={metaForm.instagramAccessToken}
                    onChange={(e) =>
                      setMetaForm({ ...metaForm, instagramAccessToken: e.target.value })
                    }
                    placeholder="Tempel Token IG baru (atau gunakan Token Halaman)"
                    className="field bg-surface font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-64">
                  <input
                    type="password"
                    value={metaForm.appSecret}
                    onChange={(e) => setMetaForm({ ...metaForm, appSecret: e.target.value })}
                    placeholder="Meta App Secret (opsional, untuk HMAC)"
                    className="field text-xs font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-fg-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metaForm.autoReplyEnabled}
                    onChange={(e) => setMetaForm({ ...metaForm, autoReplyEnabled: e.target.checked })}
                    className="accent-blue-600 rounded"
                  />
                  Auto-buat tiket &amp; balas ID tiket otomatis
                </label>
              </div>

              <button
                type="button"
                disabled={metaSaving}
                onClick={handleSaveMeta}
                className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-xs font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                {metaSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {metaSaving ? "Menyimpan..." : "Simpan Koneksi Meta"}
              </button>
            </div>
          </div>
        )}

        <div className="card p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-primary" />
              {section === "automation"
                ? "Aturan Otomatisasi & Mesin SLA (V12.13)"
                : "Integrasi API — Tiara Mobile & Bot WhatsApp"}
            </h2>
            <p className="text-xs text-fg-2 mt-0.5">
              Seluruh endpoint terenkripsi aktif langsung pada backend Next.js + PostgreSQL.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {endpoints.map((ep) => (
              <div
                key={ep.key}
                className="inset-panel p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-fg">{ep.title}</span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-primary/12 text-primary">
                      {ep.method}
                    </span>
                  </div>
                  <p className="text-xs text-fg-2 mt-1 leading-relaxed">{ep.desc}</p>
                  <div className="mt-3 flex items-center gap-2 bg-surface rounded-xl px-3 py-2 shadow-card">
                    <code className="text-[11px] font-mono text-fg truncate flex-1">
                      {ep.url}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(ep.key, ep.url)}
                      className="p-1 text-fg-3 hover:text-fg"
                      title="Salin URL"
                    >
                      {copiedKey === ep.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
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
                    className="h-8 px-3 rounded-lg bg-surface hover:bg-surface-3 text-xs font-semibold text-fg flex items-center gap-1.5 shadow-card"
                  >
                    <Play className="w-3.5 h-3.5 text-emerald-500" />
                    Uji Endpoint
                  </button>
                </div>
              </div>
            ))}
          </div>

          {pingResult && (
            <div className="mt-4 p-4 rounded-xl bg-surface-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Hasil Uji Endpoint
                </span>
                <button
                  type="button"
                  onClick={() => setPingResult(null)}
                  className="text-xs text-fg-3 hover:text-fg"
                >
                  Tutup
                </button>
              </div>
              <pre className="text-[11px] font-mono text-fg-2 overflow-x-auto max-h-56">
                {pingResult}
              </pre>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { title: "Prioritas Otomatis", detail: "Darurat / Tinggi / Sedang / Rendah ditetapkan otomatis dari jenis & kata kunci keluhan." },
            { title: "SLA Universal 24 Jam", detail: "Waktu respons awal terkunci otomatis dari riwayat status pertama." },
            { title: "Notifikasi WA + Push", detail: "Kirim peringatan ke petugas cabang + notifikasi FCM v1 & WA pelanggan." },
            { title: "Anti-Spam & Verifikasi Foto", detail: "Pembatasan laju permintaan WA/Mobile serta pembaruan status otomatis dari foto lapangan." },
          ].map((rule) => (
            <div key={rule.title} className="card p-4">
              <div className="text-xs font-bold text-fg flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                {rule.title}
              </div>
              <p className="text-xs text-fg-2 mt-2 leading-relaxed">{rule.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // DAFTAR ADUAN (Unified Modern Ticketing View)
  const allActiveCombined = [...data.tables.fokus, ...data.tables.terbaru];
  const rawRows =
    tableTab === "semua"
      ? allActiveCombined
      : tableTab === "fokus"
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-fg">Daftar Aduan</h2>
          <p className="text-xs text-fg-2 mt-0.5">
            Klik baris tiket untuk membuka panel detail, tindak lanjut, foto lapangan, dan riwayat status
          </p>
        </div>

        {/* 3-Source Pill Filter */}
        <div className="flex items-center gap-1 bg-surface-2 rounded-xl p-1 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSumberFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              sumberFilter === "ALL"
                ? "bg-surface text-fg shadow-card font-semibold"
                : "text-fg-3 hover:text-fg-2"
            }`}
          >
            Semua Sumber
          </button>
          {SUMBER_ADUAN_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSumberFilter(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                sumberFilter === opt.value
                  ? "bg-surface text-fg shadow-card font-semibold"
                  : "text-fg-3 hover:text-fg-2"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-surface-2 rounded-xl p-1 overflow-x-auto max-w-full">
            {[
              { key: "semua" as const, label: "Semua Aktif", count: allActiveCombined.length },
              { key: "fokus" as const, label: "Prioritas SLA", count: data.tables.fokus.length },
              { key: "terbaru" as const, label: "Antrean Reguler", count: data.tables.terbaru.length },
              { key: "selesai" as const, label: "Selesai", count: data.tables.selesai.length },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTableTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  tableTab === t.key
                    ? "bg-surface text-fg shadow-card font-semibold"
                    : "text-fg-3 hover:text-fg-2"
                }`}
              >
                <span>{t.label}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-2 text-fg-2 tabular">
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          {tableTab === "selesai" && (
            <div className="flex items-center gap-1 bg-surface-2 rounded-xl p-1 text-xs">
              <button
                type="button"
                onClick={() => onSelesaiPeriodChange("bulan_ini")}
                className={`px-3 py-1 rounded-lg font-medium transition-all ${
                  selesaiPeriod === "bulan_ini"
                    ? "bg-surface text-fg shadow-card font-semibold"
                    : "text-fg-3"
                }`}
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => onSelesaiPeriodChange("bulan_lalu")}
                className={`px-3 py-1 rounded-lg font-medium transition-all ${
                  selesaiPeriod === "bulan_lalu"
                    ? "bg-surface text-fg shadow-card font-semibold"
                    : "text-fg-3"
                }`}
              >
                Bulan Lalu
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 text-[10px] font-semibold uppercase tracking-wider text-fg-3">
              <tr>
                <th className="py-3 px-3.5">Tiket</th>
                <th className="py-3 px-2.5">Pelanggan</th>
                <th className="py-3 px-2.5">Cabang &amp; Gangguan</th>
                <th className="py-3 px-2.5">Sumber</th>
                <th className="py-3 px-2.5">Status</th>
                <th className="py-3 px-2.5">SLA</th>
                <th className="py-3 px-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--c-line)]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-xs text-fg-3">
                    Tidak ada aduan yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                rows.slice(0, 60).map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onOpenTicket(row, "ringkasan")}
                    className="hover:bg-surface-2/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <div className="font-mono font-bold text-fg">{row.id}</div>
                      <div className="text-[10px] text-fg-3 mt-0.5 tabular">
                        {formatDateTime(row.waktuMasuk)}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 max-w-[155px]">
                      <div className="font-semibold text-fg truncate">{row.namaPelanggan}</div>
                      <div className="text-[10px] text-fg-3 truncate">
                        {row.noPelanggan} • {row.noHp}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 max-w-[175px]">
                      <div className="text-fg font-medium truncate">
                        {row.cabangNama.replace(/^Cabang\s+/i, "")} • {row.jenisLabel}
                      </div>
                      <div className="text-[10px] text-fg-3 truncate">{row.keterangan || "-"}</div>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          SUMBER_BADGE[row.sumberCategory] || SUMBER_BADGE.LANGSUNG
                        }`}
                      >
                        {row.sumberLabel}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          STATUS_BADGE[row.status] || STATUS_BADGE.BATAL
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          row.sla.statusClass === "late"
                            ? "text-rose-600 dark:text-rose-400"
                            : row.sla.statusClass === "warning"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {row.sla.statusLabel}
                      </span>
                      <div className="text-[10px] text-fg-3">{row.sla.selisihText}</div>
                    </td>
                    <td
                      className="py-3 px-3.5 whitespace-nowrap text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenTicket(row, "ringkasan")}
                          title="Lihat Detail"
                          className="h-8 w-8 2xl:w-auto 2xl:px-2.5 rounded-lg bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center gap-1 text-xs font-medium transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="hidden 2xl:inline">Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTicket(row, "aksi")}
                          title="Proses / Tindak Lanjut"
                          className="h-8 px-2.5 rounded-lg bg-primary/12 hover:bg-primary/20 text-primary flex items-center gap-1 text-[11px] font-semibold transition-colors"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">Proses</span>
                        </button>
                        {isAdmin && row.status !== "SELESAI" && row.status !== "BATAL" && (
                          <button
                            type="button"
                            onClick={() => onOpenTicket(row, "alihkan")}
                            title="Alihkan Cabang"
                            className="h-8 w-8 rounded-lg bg-surface-2 hover:bg-amber-500/15 text-fg-3 hover:text-amber-600 dark:hover:text-amber-400 flex items-center justify-center transition-colors"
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
    </div>
  );
}
