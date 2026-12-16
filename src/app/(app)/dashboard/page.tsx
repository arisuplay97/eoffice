"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  BarChart3,
  Bot,
  Building2,
  LayoutDashboard,
  MessagesSquare,
  Plug,
  RefreshCw,
  Settings,
  Ticket,
  Trophy,
  MapPinned,
  Megaphone,
  Radar,
  Star,
} from "lucide-react";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardTopbar } from "@/components/dashboard/DashboardTopbar";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { MetaTokenBanner } from "@/components/dashboard/MetaTokenBanner";
import { WorkloadSection } from "@/components/dashboard/WorkloadSection";
import { AnalyticsSection } from "@/components/dashboard/AnalyticsSection";
import { AgentPerformanceSection } from "@/components/dashboard/AgentPerformanceSection";
import { RecentActivitySection } from "@/components/dashboard/RecentActivitySection";
import { RightInfoPanel } from "@/components/dashboard/RightInfoPanel";
import type {
  DashboardPayload,
  DashboardSectionKey,
  DashboardTicketRow,
} from "@/components/dashboard/types";
import AnnouncementPopup, { CompletedPopup } from "@/components/AnnouncementPopup";
import { useAduanBaru } from "@/hooks/useAduanBaru";
import { useAduanSelesai } from "@/hooks/useAduanSelesai";
import { formatRelative } from "@/lib/utils";

// Dimuat saat dibutuhkan supaya halaman awal ringan
const muat = () => <div className="h-64 skeleton rounded-xl" />;
const InternalChatView = dynamic(
  () => import("@/components/dashboard/InternalChatView").then((m) => m.InternalChatView),
  { ssr: false, loading: muat }
);
const FeedbackView = dynamic(
  () => import("@/components/dashboard/FeedbackView").then((m) => m.FeedbackView),
  { ssr: false, loading: muat }
);
const AduanMapView = dynamic(
  () => import("@/components/dashboard/AduanMapView").then((m) => m.AduanMapView),
  { ssr: false, loading: muat }
);
const OperationalViews = dynamic(
  () => import("@/components/dashboard/OperationalViews").then((m) => m.OperationalViews),
  { ssr: false, loading: muat }
);
const MedsosCenterView = dynamic(
  () => import("@/components/dashboard/MedsosCenterView").then((m) => m.MedsosCenterView),
  { ssr: false, loading: muat }
);
const CreateTicketDrawer = dynamic(
  () => import("@/components/dashboard/CreateTicketDrawer").then((m) => m.CreateTicketDrawer),
  { ssr: false }
);
const TicketDrawer = dynamic(
  () => import("@/components/dashboard/TicketDrawer").then((m) => m.TicketDrawer),
  { ssr: false }
);

const SECTION_HEADER: Record<
  DashboardSectionKey,
  { title: string; subtitle: string; icon: typeof LayoutDashboard }
> = {
  dashboard: {
    title: "Ringkasan Operasional",
    subtitle: "Pemantauan aduan masuk, kepatuhan SLA 24 jam, dan performa 12 unit cabang",
    icon: LayoutDashboard,
  },
  ticketing: {
    title: "Daftar Aduan",
    subtitle: "Kelola antrean tiket aktif, prioritas SLA, dokumentasi lapangan, dan tindak lanjut",
    icon: Ticket,
  },
  coordination: {
    title: "Koordinasi Internal",
    subtitle: "Chat antara Admin Pusat dan cabang, serta antar cabang",
    icon: MessagesSquare,
  },
  map: {
    title: "Peta Aduan",
    subtitle: "Sebaran aduan dari titik lokasi WhatsApp dan Tiara Mobile, beserta aduan tanpa titik",
    icon: MapPinned,
  },
  feedback: {
    title: "Feedback Pelanggan",
    subtitle: "Penilaian bintang dan komentar pelanggan dari link pantau aduan",
    icon: Star,
  },
  ranking: {
    title: "Ranking & Performa Cabang",
    subtitle: "Evaluasi kecepatan respons, rasio penyelesaian, dan kepatuhan SLA seluruh cabang",
    icon: Trophy,
  },
  reports: {
    title: "Laporan & Ekspor Resmi",
    subtitle: "Pratinjau otomatis rekap pengaduan dengan ekspor PDF ber-QR dan Excel",
    icon: BarChart3,
  },
  medsos: {
    title: "Social Media Command Center",
    subtitle: "Berita daring, komentar, dan tag tentang PDAM dalam satu tempat, lengkap dengan label sentimen",
    icon: Radar,
  },
  announcements: {
    title: "Pengumuman Layanan",
    subtitle: "Info gangguan dan perbaikan untuk pelanggan di Tiara Mobile, WhatsApp, Instagram, dan Facebook",
    icon: Megaphone,
  },
  integrations: {
    title: "Integrasi API & Webhook",
    subtitle: "Koneksi Meta Omnichannel, Bot WhatsApp, dan endpoint aplikasi Tiara Mobile",
    icon: Plug,
  },
  automation: {
    title: "Otomatisasi & Mesin SLA",
    subtitle: "Aturan prioritas otomatis, penguncian SLA 24 jam, dan alur notifikasi",
    icon: Bot,
  },
  settings: {
    title: "Pengaturan Sistem",
    subtitle: "SLA operasional, petugas WA, akun, integrasi API, dan otomatisasi",
    icon: Settings,
  },
};

export default function DashboardPage() {
  const router = useRouter();

  // Navigation & Responsive Shell State
  const [activeSection, setActiveSection] = useState<DashboardSectionKey>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightPanelMinimized, setRightPanelMinimized] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);

  // Filters
  const [period, setPeriod] = useState("last_30_days");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [filterCabang, setFilterCabang] = useState("Semua");
  const [selesaiPeriod, setSelesaiPeriod] = useState("bulan_ini");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusDrilldown, setStatusDrilldown] = useState<string | null>(null);

  // Data State
  const [data, setData] = useState<DashboardPayload | null>(null);
  const dashboardRequest = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Slide-Over Drawers
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [medsosCount, setMedsosCount] = useState(0);
  const fetchMedsosCount = useCallback(() => {
    fetch("/api/medsos?count=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setMedsosCount(d.ok ? Number(d.baru) || 0 : 0))
      .catch(() => {});
  }, []);
  const [coordinationUnread, setCoordinationUnread] = useState(0);

  // Jumlah pesan koordinasi yang belum dibaca untuk badge sidebar
  useEffect(() => {
    const load = () =>
      document.visibilityState === "visible" &&
      fetch("/api/internal-chat", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => j.ok && setCoordinationUnread(j.totalUnread))
        .catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, []);
  const [activeTicket, setActiveTicket] = useState<{
    id: string;
    tab: "ringkasan" | "aksi" | "docs" | "wa" | "alihkan";
  } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("siaga_right_panel_minimized");
      if (saved === "1") setRightPanelMinimized(true);

      const sp = new URLSearchParams(window.location.search);
      const sec = sp.get("section");
      if (
        sec === "ticketing" ||
        sec === "coordination" ||
        sec === "map" ||
        sec === "feedback" ||
        sec === "ranking" ||
        sec === "reports" ||
        sec === "dashboard"
      ) {
        setActiveSection(sec);
      }
      if (sp.get("meta_oauth")) setActiveSection("settings");
    } catch {
      // ignore
    }
  }, []);

  const toggleRightPanelDesktop = () => {
    setRightPanelMinimized((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("siaga_right_panel_minimized", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const fetchDashboard = useCallback(
    async (silent = false) => {
      dashboardRequest.current?.abort();
      const request = new AbortController();
      dashboardRequest.current = request;
      if (!silent) setLoading((prev) => (data ? prev : true));
      setRefreshing(true);
      setError(null);

      try {
        const qs = new URLSearchParams({
          period,
          cabang: filterCabang,
          selesaiPeriod,
        });
        if (period === "custom" && customStart && customEnd) {
          qs.set("startDate", customStart);
          qs.set("endDate", customEnd);
        }

        const res = await fetch(`/api/dashboard?${qs.toString()}`, {
          cache: "no-store",
          signal: request.signal,
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Gagal memuat data dashboard.");
        }
        if (!request.signal.aborted) setData(json as DashboardPayload);
      } catch (err: unknown) {
        if (request.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Gagal terhubung ke server.");
      } finally {
        if (!request.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, filterCabang, selesaiPeriod, customStart, customEnd, router]
  );

  useEffect(() => {
    fetchDashboard(false);
    return () => dashboardRequest.current?.abort();
  }, [fetchDashboard]);

  // Auto-refresh every 45s (status online dijaga oleh PresenceHeartbeat di layout)
  useEffect(() => {
    // Tab yang tidak sedang dilihat tidak memuat ulang; dimuat lagi saat tab dibuka kembali
    const muatBilaTerlihat = () => {
      if (document.visibilityState === "visible") fetchDashboard(true);
    };
    const id = setInterval(muatBilaTerlihat, 45_000);
    document.addEventListener("visibilitychange", muatBilaTerlihat);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", muatBilaTerlihat);
    };
  }, [fetchDashboard]);

  const isAdmin =
    Boolean(data?.user?.isAdmin) ||
    data?.user?.role === "ADMIN_PUSAT" ||
    data?.user?.role === "SUPER_ADMIN";
  const isSuper = data?.user?.role === "ADMIN_PUSAT" || data?.user?.role === "SUPER_ADMIN";

  // Enforce RBAC for Admin-only sections
  useEffect(() => {
    if (
      data &&
      !isAdmin &&
      (activeSection === "feedback" ||
        activeSection === "integrations" ||
        activeSection === "announcements" ||
        activeSection === "medsos" ||
        activeSection === "automation" ||
        activeSection === "settings")
    ) {
      setActiveSection("dashboard");
    }
    if (
      data &&
      !isSuper &&
      (activeSection === "medsos" || activeSection === "integrations" || activeSection === "automation")
    ) {
      setActiveSection("dashboard");
    }
  }, [data, isAdmin, isSuper, activeSection]);

  useEffect(() => {
    if (isSuper) fetchMedsosCount();
  }, [isSuper, fetchMedsosCount]);

  const { allBaruAduan, pendingAduan, dismiss, dismissAll } = useAduanBaru(data?.user?.role);
  const { pendingSelesai, dismissSelesai, dismissAllSelesai } = useAduanSelesai(data?.user?.role);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
    router.refresh();
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q.trim().length >= 2 && activeSection === "dashboard") {
      setActiveSection("ticketing");
    }
  };

  const canRejectPhoto = isAdmin || data?.user?.role === "DIREKSI";
  const currentHeader = SECTION_HEADER[activeSection] || SECTION_HEADER.dashboard;
  const HeaderIcon = currentHeader.icon;

  return (
    <div className="min-h-screen w-full bg-canvas text-fg flex">
      {/* 1. LEFT DUAL-RAIL SIDEBAR */}
      <DashboardSidebar
        user={data?.user}
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setStatusDrilldown(null);
          setActiveSection(sec);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenMobile={() => setMobileMenuOpen(true)}
        openInboxCount={isAdmin ? data?.chatAdmin?.openCount ?? 0 : 0}
        medsosCount={medsosCount}
        activeTicketsCount={(data?.cards?.aduanAktif ?? 0) + (data?.cards?.aduanBaru ?? 0)}
        overdueCount={data?.cards?.lewatSla ?? 0}
        coordinationUnread={coordinationUnread}
        onOpenInputAduan={() => setCreateDrawerOpen(true)}
        onLogout={handleLogout}
      />

      {/* 2. CENTER WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <DashboardTopbar
          user={data?.user}
          activeSection={activeSection}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          rightPanelMinimized={rightPanelMinimized}
          onToggleRightPanelDesktop={toggleRightPanelDesktop}
          onOpenRightPanelMobile={() => setRightDrawerOpen(true)}
          onOpenInputAduan={() => setCreateDrawerOpen(true)}
          onRefresh={() => fetchDashboard(true)}
          refreshing={refreshing}
          notifications={allBaruAduan}
          onSelectNotification={(id) => setActiveTicket({ id, tab: "ringkasan" })}
        />

        <main className="flex-1 px-4 sm:px-6 py-5 pb-24 lg:pb-5 space-y-5 max-w-[1440px] w-full mx-auto">
          {isSuper && activeSection === "dashboard" && (
            <MetaTokenBanner onBukaPengaturan={() => {
                sessionStorage.setItem("siaga_tab_pengaturan", "status");
                setActiveSection("settings");
              }} />
          )}
          {/* Clean Quiet Workspace Sub-Header (Zero Duplicate Horizontal Tabs!) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-surface border border-line flex items-center justify-center text-fg-2 shrink-0">
                <HeaderIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] font-semibold tracking-tight text-fg truncate">
                  {activeSection === "dashboard" &&
                  data?.user &&
                  !data.user.canSeeAll &&
                  data.user.cabangNama
                    ? `Ringkasan — ${data.user.cabangNama}`
                    : currentHeader.title}
                </h1>
                <p className="text-[11.5px] text-fg-3 truncate mt-0.5">
                  {activeSection === "settings" && !isSuper
                    ? "SLA operasional, petugas WA, dan akun cabang"
                    : currentHeader.subtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data?.user?.canSeeAll &&
                data.branches?.length > 0 &&
                (activeSection === "dashboard" || activeSection === "ticketing") && (
                  <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-surface border border-line">
                    <Building2 className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                    <select
                      value={filterCabang}
                      onChange={(e) => setFilterCabang(e.target.value)}
                      className="bg-transparent text-xs font-medium text-fg outline-none cursor-pointer pr-1"
                    >
                      <option value="Semua">Semua Cabang</option>
                      {data.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {data?.generatedAt && (
                <span className="hidden md:inline text-[11px] text-fg-3 tabular">
                  Diperbarui {formatRelative(data.generatedAt)}
                </span>
              )}

              <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-surface border border-line text-[11px] font-medium text-fg-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-500 font-medium">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchDashboard(false)}
                className="btn-outline h-7 px-3 text-rose-500 border-rose-500/30"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba Lagi
              </button>
            </div>
          )}

          {/* MAIN DASHBOARD BENTO OVERVIEW */}
          {activeSection === "dashboard" ? (
            <div className="space-y-4">
              <KpiGrid kpis={data?.kpis} loading={loading && !data} />

              <WorkloadSection
                workload={data?.workload}
                loading={loading && !data}
                onSelectStatusFilter={(statusKey) => {
                  setStatusDrilldown(statusKey);
                  setActiveSection("ticketing");
                }}
              />

              <AnalyticsSection
                trends={data?.conversationTrends}
                channels={data?.channelDistribution}
                period={period}
                onPeriodChange={setPeriod}
                customStart={customStart}
                customEnd={customEnd}
                onCustomDateChange={(s, e) => {
                  setCustomStart(s);
                  setCustomEnd(e);
                }}
                loading={loading && !data}
              />

              <AgentPerformanceSection
                agents={data?.agentPerformance}
                dominantDisturbances={data?.dominantDisturbances}
                loading={loading && !data}
                onOpenRanking={() => setActiveSection("ranking")}
              />

              <RecentActivitySection
                items={data?.recentActivity}
                loading={loading && !data}
                isAdmin={isAdmin}
                onSelectAduan={(id) => setActiveTicket({ id, tab: "ringkasan" })}
                onViewAll={() => setActiveSection("ticketing")}
              />
            </div>
          ) : activeSection === "coordination" ? (
            <InternalChatView onUnreadChange={setCoordinationUnread} />
          ) : activeSection === "map" && data ? (
            <AduanMapView
              branches={data.branches || []}
              canSeeAll={Boolean(data.user?.canSeeAll)}
              onOpenTicket={(id) => setActiveTicket({ id, tab: "ringkasan" })}
            />
          ) : activeSection === "feedback" && data ? (
            <FeedbackView
              branches={data.branches || []}
              onOpenTicket={(id) => setActiveTicket({ id, tab: "ringkasan" })}
            />
          ) : activeSection === "medsos" && data && isSuper ? (
            <MedsosCenterView user={data.user} onChanged={fetchMedsosCount} />
          ) : data ? (
            <OperationalViews
              section={activeSection}
              data={data}
              searchQuery={searchQuery}
              initialStatusFilter={statusDrilldown}
              period={period}
              onPeriodChange={setPeriod}
              selesaiPeriod={selesaiPeriod}
              onSelesaiPeriodChange={setSelesaiPeriod}
              onOpenTicket={(row: DashboardTicketRow, tab = "ringkasan") =>
                setActiveTicket({ id: row.id, tab })
              }
              onRefreshDashboard={() => fetchDashboard(true)}
            />
          ) : (
            <div className="h-64 skeleton rounded-xl" />
          )}
        </main>
      </div>

      {/* 3. RIGHT PROFILE & BRANCH PRESENCE PANEL */}
      <RightInfoPanel
        user={data?.user}
        data={data?.rightPanel}
        loading={loading && !data}
        minimized={rightPanelMinimized}
        drawerOpen={rightDrawerOpen}
        onCloseDrawer={() => setRightDrawerOpen(false)}
      />

      {/* SLIDE-OVER DRAWERS */}
      <CreateTicketDrawer
        isOpen={createDrawerOpen}
        onClose={() => setCreateDrawerOpen(false)}
        onSuccess={() => fetchDashboard(true)}
        userCabangId={data?.user?.cabangId}
        userCabangNama={data?.user?.cabangNama}
        canSeeAll={data?.user?.canSeeAll ?? true}
      />

      <TicketDrawer
        aduanId={activeTicket?.id || null}
        initialTab={activeTicket?.tab || "ringkasan"}
        onClose={() => setActiveTicket(null)}
        canRejectPhoto={Boolean(canRejectPhoto)}
        canReassign={isAdmin}
        canDelete={isAdmin}
        onChanged={() => fetchDashboard(true)}
      />

      {/* CENTERED LIVE ALERT POPUPS (INCOMING RED & COMPLETED BLUE) */}
      <AnnouncementPopup
        items={pendingAduan}
        suppressed={createDrawerOpen}
        onDismiss={dismiss}
        onDismissAll={dismissAll}
        onViewDetail={(id) => {
          dismiss(id);
          setActiveTicket({ id, tab: "ringkasan" });
        }}
        onDashboardRefresh={() => fetchDashboard(true)}
      />

      <CompletedPopup
        items={pendingSelesai}
        suppressed={createDrawerOpen || pendingAduan.length > 0}
        onDismiss={dismissSelesai}
        onDismissAll={dismissAllSelesai}
        onViewDetail={(id) => {
          dismissSelesai(id);
          setActiveTicket({ id, tab: "ringkasan" });
        }}
        onDashboardRefresh={() => fetchDashboard(true)}
      />
    </div>
  );
}
