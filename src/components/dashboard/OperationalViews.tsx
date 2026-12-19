"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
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
import { SettingsView } from "./SettingsView";
import { AiIntegrationCard } from "./AiIntegrationCard";
import { BillingIntegrationCard } from "./BillingIntegrationCard";
import { ToggleSwitch } from "@/components/ui/Controls";
import { displayNoHp, formatDateTime } from "@/lib/utils";
import { SUMBER_ADUAN_OPTIONS } from "@/lib/constants";

const ReportsView = dynamic(() => import("./ReportsView").then((m) => m.ReportsView), {
  ssr: false,
  loading: () => <div className="h-64 skeleton rounded-xl" />,
});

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
  BARU: "bg-sky-500/12 text-sky-500 border-sky-500/20",
  DIRESPONS: "bg-cyan-500/12 text-cyan-500 border-cyan-500/20",
  PROSES: "bg-indigo-500/12 text-indigo-400 border-indigo-500/20",
  DALAM_PENGERJAAN: "bg-amber-500/12 text-amber-500 border-amber-500/20",
  KENDALA: "bg-rose-500/12 text-rose-500 border-rose-500/20",
  DITUNDA: "bg-orange-500/12 text-orange-500 border-orange-500/20",
  SELESAI: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
  BATAL: "bg-surface-2 text-fg-3 border-line",
};

const SUMBER_BADGE: Record<string, string> = {
  WHATSAPP: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
  APLIKASI: "bg-sky-500/12 text-sky-500 border-sky-500/20",
  FACEBOOK: "bg-blue-500/12 text-blue-500 border-blue-500/20",
  INSTAGRAM: "bg-pink-500/12 text-pink-500 border-pink-500/20",
  LANGSUNG: "bg-amber-500/12 text-amber-500 border-amber-500/20",
};

export function OperationalViews(props: OperationalViewsProps) {
  const {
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
  } = props;
  const [tableTab, setTableTab] = useState<"semua" | "fokus" | "terbaru" | "selesai">(
    initialStatusFilter === "SELESAI" ? "selesai" : "semua"
  );
  const [sumberFilter, setSumberFilter] = useState<string>("ALL");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pinging, setPinging] = useState(false);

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
    appId: "",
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
  // Hublang: admin operasional tanpa Integrasi API, Otomatisasi SLA, dan Medsos Center.
  const isSuper = data.user.role === "ADMIN_PUSAT" || data.user.role === "SUPER_ADMIN";

  const [hasAppSecret, setHasAppSecret] = useState(false);
  const [pendingPages, setPendingPages] = useState<
    Array<{ id: string; name: string; instagramUsername: string; hasInstagram: boolean }>
  >([]);
  const [selectingPage, setSelectingPage] = useState<string | null>(null);

  // Hasil kembali dari Login dengan Facebook (?meta_oauth=ok|error&meta_msg=...)
  useEffect(() => {
    if (section !== "integrations") return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get("meta_oauth");
    if (!result) return;
    setMetaMessage({ ok: result !== "error", text: params.get("meta_msg") || "" });
    params.delete("meta_oauth");
    params.delete("meta_msg");
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
  }, [section]);

  useEffect(() => {
    if (section !== "integrations" || !isSuper) return;
    setMetaLoading(true);
    fetch("/api/integrations/meta")
      .then((r) => r.json())
      .then((json) => {
        if (json.ok && json.config) {
          setHasAppSecret(Boolean(json.config.hasAppSecret));
          setPendingPages(Array.isArray(json.pendingPages) ? json.pendingPages : []);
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
            appId: json.config.appId || "",
            facebookPageId: json.config.facebookPageId || "",
            instagramAccountId: json.config.instagramAccountId || "",
            autoReplyEnabled: json.config.autoReplyEnabled !== false,
          }));
        }
      })
      .catch(() => {})
      .finally(() => setMetaLoading(false));
  }, [section, isSuper]);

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
        setHasAppSecret(Boolean(fresh.config.hasAppSecret));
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

  const handleSelectPage = async (pageId: string | null) => {
    setSelectingPage(pageId || "cancel");
    setMetaMessage(null);
    try {
      const res = await fetch("/api/integrations/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pageId ? { action: "select_page", pageId } : { action: "cancel_select_page" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memilih halaman.");
      setPendingPages([]);
      setMetaMessage({ ok: true, text: json.message });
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
        setMetaForm((prev) => ({
          ...prev,
          facebookPageId: fresh.config.facebookPageId || "",
          instagramAccountId: fresh.config.instagramAccountId || "",
        }));
      }
    } catch (err: unknown) {
      setMetaMessage({ ok: false, text: err instanceof Error ? err.message : "Gagal memilih halaman." });
    } finally {
      setSelectingPage(null);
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

  // FULL-PAGE VIEWS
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
    return (
      <SettingsView
        isAdmin={isAdmin}
        isSuper={isSuper}
        onUpdated={onRefreshDashboard}
        initialTab={
          typeof window !== "undefined" && new URLSearchParams(window.location.search).get("meta_oauth")
            ? "integrations"
            : undefined
        }
        extra={isSuper ? (key) => <OperationalViews key={key} {...props} section={key} /> : undefined}
      />
    );
  }

  if (section === "announcements") {
    return <SettingsView isAdmin={isAdmin} isSuper={isSuper} onUpdated={onRefreshDashboard} only="pengumuman" />;
  }

  // INTEGRATIONS & AUTOMATION (ADMIN ONLY — Stripe Developer Dashboard Aesthetic)
  if (section === "integrations" || section === "automation") {
    if (!isSuper) {
      return (
        <div className="card p-12 text-center space-y-2">
          <Lock className="w-7 h-7 text-fg-3 mx-auto" />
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
        title: "Webhook Bot WhatsApp",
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
        desc: "Verifikasi Meta Graph v27.0, validasi HMAC-SHA256, sinkronisasi pesan ke Chat Pelanggan (CRM).",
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
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-semibold text-fg flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-400" />
                  Koneksi Meta — Messenger &amp; Instagram DM (Graph v27.0)
                </h2>
                <p className="text-[11.5px] text-fg-3 mt-0.5">
                  Token dienkripsi AES-256-GCM di server dan tidak pernah dikirim balik ke browser.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-medium ${
                    metaStatus?.facebookConfigured
                      ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                      : "bg-surface-2 border-line text-fg-3"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      metaStatus?.facebookConfigured ? "bg-emerald-500" : "bg-amber-400"
                    }`}
                  />
                  FB: {metaStatus?.facebookConfigured ? "Terhubung" : "Siaga"}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-medium ${
                    metaStatus?.instagramConfigured
                      ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                      : "bg-surface-2 border-line text-fg-3"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      metaStatus?.instagramConfigured ? "bg-emerald-500" : "bg-amber-400"
                    }`}
                  />
                  IG: {metaStatus?.instagramConfigured ? "Terhubung" : "Siaga"}
                </span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {metaMessage && (
                <div
                  className={`p-3 rounded-lg border text-xs font-medium ${
                    metaMessage.ok
                      ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                      : "bg-rose-500/12 border-rose-500/20 text-rose-500"
                  }`}
                >
                  {metaMessage.text}
                </div>
              )}

              {pendingPages.length > 0 && (
                <div className="inset-panel overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <div>
                      <div className="text-[13px] font-semibold text-fg">Pilih halaman yang dipakai</div>
                      <div className="mt-0.5 text-[11.5px] text-fg-3">
                        Pesan Messenger dan Instagram dari halaman ini yang masuk ke Chat Pelanggan.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={selectingPage !== null}
                      onClick={() => handleSelectPage(null)}
                      className="text-[11.5px] font-medium text-fg-3 hover:text-fg"
                    >
                      Batal
                    </button>
                  </div>
                  <ul className="divide-y divide-[color:var(--c-line)]">
                    {pendingPages.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-fg">
                            {p.name}
                            {p.id === metaForm.facebookPageId && (
                              <span className="ml-2 text-[11px] font-normal text-fg-3">sedang dipakai</span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[11.5px] text-fg-3">
                            <span className="font-mono">{p.id}</span>
                            {" · "}
                            {p.hasInstagram
                              ? `Instagram @${p.instagramUsername || "tertaut"}`
                              : "tanpa Instagram bisnis"}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={selectingPage !== null}
                          onClick={() => handleSelectPage(p.id)}
                          className="btn-outline h-8 shrink-0 px-3 text-xs"
                        >
                          {selectingPage === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          Pakai halaman ini
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 inset-panel p-4">
                <div className="md:col-span-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-3 mb-1.5">
                    URL Redirect Login Facebook (Facebook Login → Valid OAuth Redirect URIs)
                  </div>
                  <div className="flex items-center gap-2 bg-surface rounded-lg border border-line px-3 h-9">
                    <code className="text-xs font-mono text-fg truncate flex-1">
                      {baseUrl}/api/integrations/meta/oauth
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("meta_oauth", `${baseUrl}/api/integrations/meta/oauth`)}
                      className="text-fg-3 hover:text-fg"
                      title="Salin"
                    >
                      {copiedKey === "meta_oauth" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-3 mb-1.5">
                    URL Callback (Meta App Dashboard)
                  </div>
                  <div className="flex items-center gap-2 bg-surface rounded-lg border border-line px-3 h-9">
                    <code className="text-xs font-mono text-fg truncate flex-1">
                      {baseUrl}/api/webhook/meta
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("meta_cb", `${baseUrl}/api/webhook/meta`)}
                      className="text-fg-3 hover:text-fg"
                    >
                      {copiedKey === "meta_cb" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-3">
                      Token Verifikasi (Hash SHA-256)
                    </span>
                    <button
                      type="button"
                      disabled={metaSaving}
                      onClick={handleGenerateVerifyToken}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Buat Acak
                    </button>
                  </div>
                  {generatedVerifyToken ? (
                    <div className="flex items-center gap-2 bg-emerald-500/12 border border-emerald-500/25 rounded-lg px-3 h-9">
                      <code className="text-xs font-mono text-emerald-500 truncate flex-1">
                        {generatedVerifyToken}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText("meta_vt", generatedVerifyToken)}
                        className="text-emerald-500"
                        title="Salin sekarang — hanya ditampilkan 1x"
                      >
                        {copiedKey === "meta_vt" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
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
                    <span className="text-xs font-semibold text-fg">Facebook Messenger</span>
                    <button
                      type="button"
                      disabled={metaTesting !== null}
                      onClick={() => handleTestMeta("facebook")}
                      className="btn-outline h-7 px-2.5 text-[11px]"
                    >
                      {metaTesting === "facebook" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 text-emerald-500" />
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
                      {metaStatus?.facebookConfigured && "(terenkripsi)"}
                    </label>
                    <input
                      type="password"
                      value={metaForm.facebookPageToken}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, facebookPageToken: e.target.value })
                      }
                      placeholder="Tempel token baru (kosongkan jika tetap)"
                      className="field bg-surface font-mono"
                    />
                  </div>
                </div>

                <div className="inset-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-fg">Instagram Bisnis DM</span>
                    <button
                      type="button"
                      disabled={metaTesting !== null}
                      onClick={() => handleTestMeta("instagram")}
                      className="btn-outline h-7 px-2.5 text-[11px]"
                    >
                      {metaTesting === "instagram" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 text-emerald-500" />
                      )}
                      Uji IG
                    </button>
                  </div>
                  <div>
                    <label className="label">ID Akun Bisnis Instagram</label>
                    <input
                      type="text"
                      value={metaForm.instagramAccountId}
                      onChange={(e) =>
                        setMetaForm({ ...metaForm, instagramAccountId: e.target.value })
                      }
                      placeholder="Contoh: 17841400008460056"
                      className="field bg-surface font-mono"
                    />
                  </div>
                  <div>
                    <label className="label">
                      Token Akses Instagram{" "}
                      {metaStatus?.instagramConfigured && "(terenkripsi)"}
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

              <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4 flex-1">
                  <div className="w-44">
                    <input
                      type="text"
                      value={metaForm.appId}
                      onChange={(e) => setMetaForm({ ...metaForm, appId: e.target.value })}
                      placeholder="Meta App ID"
                      className="field text-xs font-mono"
                    />
                  </div>
                  <div className="w-64">
                    <input
                      type="password"
                      value={metaForm.appSecret}
                      onChange={(e) => setMetaForm({ ...metaForm, appSecret: e.target.value })}
                      placeholder={hasAppSecret ? "App Secret tersimpan — isi untuk mengganti" : "Meta App Secret (wajib)"}
                      className="field text-xs font-mono"
                    />
                  </div>
                  <a
                    href="/api/integrations/meta/oauth"
                    aria-disabled={!metaForm.appId || !hasAppSecret}
                    title={
                      !metaForm.appId || !hasAppSecret
                        ? "Simpan App ID dan App Secret terlebih dahulu"
                        : "Pilih halaman; token dan webhook disetel otomatis"
                    }
                    className={`btn-outline h-9 px-3 text-xs ${
                      !metaForm.appId || !hasAppSecret ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    Login dengan Facebook
                  </a>
                  <ToggleSwitch
                    checked={metaForm.autoReplyEnabled}
                    onChange={(val) => setMetaForm({ ...metaForm, autoReplyEnabled: val })}
                    label="Buat tiket dari balasan templat Minta Data Pelanggan &amp; balas ID tiket"
                  />
                </div>

                <button
                  type="button"
                  disabled={metaSaving}
                  onClick={handleSaveMeta}
                  className="btn-solid h-9 px-4"
                >
                  {metaSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {metaSaving ? "Menyimpan..." : "Simpan Koneksi Meta"}
                </button>
              </div>
            </div>
          </div>
        )}

        {section === "integrations" && isSuper && <AiIntegrationCard />}

        {section === "integrations" && isSuper && <BillingIntegrationCard />}

        <div className="card p-5 space-y-4">
          <div>
            <h2 className="text-[13.5px] font-semibold text-fg flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              {section === "automation"
                ? "Endpoint Otomatisasi & Mesin SLA"
                : "Endpoint Aktif — Tiara Mobile & Bot WhatsApp"}
            </h2>
            <p className="text-[11.5px] text-fg-3 mt-0.5">
              Seluruh endpoint berjalan langsung pada backend Next.js + PostgreSQL.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {endpoints.map((ep) => (
              <div
                key={ep.key}
                className="inset-panel p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-fg">{ep.title}</span>
                    <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-surface border border-line text-fg-2">
                      {ep.method}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-fg-3 mt-1 leading-relaxed">{ep.desc}</p>
                  <div className="mt-2.5 flex items-center gap-2 bg-surface border border-line rounded-lg px-2.5 h-8">
                    <code className="text-[11px] font-mono text-fg truncate flex-1">
                      {ep.url}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(ep.key, ep.url)}
                      className="text-fg-3 hover:text-fg"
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
                    className="btn-outline h-7 px-2.5 text-[11px]"
                  >
                    <Play className="w-3 h-3 text-emerald-500" />
                    Uji Endpoint
                  </button>
                </div>
              </div>
            ))}
          </div>

          {pingResult && (
            <div className="p-3.5 rounded-xl bg-rail text-zinc-200 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Respons JSON Endpoint
                </span>
                <button
                  type="button"
                  onClick={() => setPingResult(null)}
                  className="text-[11px] text-zinc-400 hover:text-white"
                >
                  Tutup
                </button>
              </div>
              <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-52">
                {pingResult}
              </pre>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { title: "Prioritas Otomatis", detail: "Darurat / Tinggi / Sedang / Rendah ditetapkan otomatis dari kata kunci keluhan." },
            { title: "SLA Universal 24 Jam", detail: "Waktu respons awal terkunci otomatis dari riwayat status pertama." },
            { title: "Notifikasi WA + Push", detail: "Kirim peringatan ke petugas cabang + notifikasi FCM v1 & WA pelanggan." },
            { title: "Anti-Spam & Verifikasi", detail: "Pembatasan laju permintaan WA/Mobile serta pembaruan status dari foto lapangan." },
          ].map((rule) => (
            <div key={rule.title} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-fg flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                  {rule.title}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              </div>
              <p className="text-[11.5px] text-fg-3 mt-2 leading-relaxed">{rule.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // DAFTAR ADUAN (Unified Precision Data Table)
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
      <div className="card overflow-hidden">
        {/* Crisp Dual Filter Toolbar */}
        <div className="p-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2.5">
          {/* Status Queue Tabs */}
          <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5 overflow-x-auto max-w-full">
            {[
              { key: "semua" as const, label: "Semua Aktif", count: allActiveCombined.length },
              { key: "fokus" as const, label: "Prioritas SLA", count: data.tables.fokus.length },
              { key: "terbaru" as const, label: "Antrean Reguler", count: data.tables.terbaru.length },
              { key: "selesai" as const, label: "Selesai", count: data.tables.selesai.length },
            ].map((t) => {
              const active = tableTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTableTab(t.key)}
                  className={`relative px-2.5 py-1 rounded-md text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    active ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ticketing-queue-tab"
                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                      className="absolute inset-0 rounded-md bg-surface border border-line shadow-card"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                  <span className="relative z-10 text-[10px] px-1.5 py-0.5 rounded bg-surface-2 text-fg-2 tabular">
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3-Source Pill Filter + Selesai Month Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {tableTab === "selesai" && (
              <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onSelesaiPeriodChange("bulan_ini")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                    selesaiPeriod === "bulan_ini"
                      ? "bg-surface text-fg border border-line shadow-card font-semibold"
                      : "text-fg-3"
                  }`}
                >
                  Bulan Ini
                </button>
                <button
                  type="button"
                  onClick={() => onSelesaiPeriodChange("bulan_lalu")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                    selesaiPeriod === "bulan_lalu"
                      ? "bg-surface text-fg border border-line shadow-card font-semibold"
                      : "text-fg-3"
                  }`}
                >
                  Bulan Lalu
                </button>
              </div>
            )}

            <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setSumberFilter("ALL")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-all ${
                  sumberFilter === "ALL"
                    ? "bg-surface text-fg border border-line shadow-card font-semibold"
                    : "text-fg-3 hover:text-fg-2"
                }`}
              >
                Semua
              </button>
              {SUMBER_ADUAN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSumberFilter(opt.value)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-all ${
                    sumberFilter === opt.value
                      ? "bg-surface text-fg border border-line shadow-card font-semibold"
                      : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Crisp Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2/60 border-b border-line text-[10px] font-semibold uppercase tracking-wider text-fg-3">
              <tr>
                <th className="py-2.5 px-3">Tiket</th>
                <th className="py-2.5 px-2">Pelanggan</th>
                <th className="py-2.5 px-2">Cabang &amp; Gangguan</th>
                <th className="py-2.5 px-2">Sumber</th>
                <th className="py-2.5 px-2">Status</th>
                <th className="py-2.5 px-2">SLA</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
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
                    className="hover:bg-surface-2/45 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-fg">{row.id}</div>
                      <div className="text-[10px] text-fg-3 mt-0.5 tabular">
                        {formatDateTime(row.waktuMasuk)}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 max-w-[125px]">
                      <div className="font-medium text-fg truncate">{row.namaPelanggan}</div>
                      <div className="text-[10px] text-fg-3 truncate font-mono">
                        {row.noPelanggan} • {displayNoHp(row.noHp)}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 max-w-[140px]">
                      <div className="text-fg font-medium truncate">
                        {row.cabangNama.replace(/^Cabang\s+/i, "")} • {row.jenisLabel}
                      </div>
                      <div className="text-[10.5px] text-fg-3 truncate">{row.keterangan || "-"}</div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-medium ${
                          SUMBER_BADGE[row.sumberCategory] || SUMBER_BADGE.LANGSUNG
                        }`}
                      >
                        {row.sumberLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-medium ${
                          STATUS_BADGE[row.status] || STATUS_BADGE.BATAL
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-medium ${
                          row.sla.statusClass === "late"
                            ? "text-rose-500"
                            : row.sla.statusClass === "warning"
                            ? "text-amber-500"
                            : "text-emerald-500"
                        }`}
                      >
                        {row.sla.statusLabel}
                      </span>
                      <div className="text-[10px] text-fg-3 truncate max-w-[95px]">
                        {row.sla.selisihText}
                      </div>
                    </td>
                    <td
                      className="py-2.5 px-3 whitespace-nowrap text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenTicket(row, "ringkasan")}
                          title="Lihat Detail"
                          className="btn-outline h-7 w-7 p-0"
                        >
                          <Eye className="w-3.5 h-3.5 text-fg-2" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTicket(row, "aksi")}
                          title="Proses / Tindak Lanjut"
                          className="btn-solid h-7 px-2 text-[11px]"
                        >
                          <Wrench className="w-3 h-3" />
                          <span className="hidden 2xl:inline">Proses</span>
                        </button>
                        {isAdmin && row.status !== "SELESAI" && row.status !== "BATAL" && (
                          <button
                            type="button"
                            onClick={() => onOpenTicket(row, "alihkan")}
                            title="Alihkan Cabang"
                            className="btn-outline h-7 w-7 p-0 text-fg-3 hover:text-amber-500"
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
