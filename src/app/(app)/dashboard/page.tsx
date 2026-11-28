"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { AlertCircle, Building2, RefreshCw } from "lucide-react";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardTopbar } from "@/components/dashboard/DashboardTopbar";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { WorkloadSection } from "@/components/dashboard/WorkloadSection";
import { AnalyticsSection } from "@/components/dashboard/AnalyticsSection";
import { AgentPerformanceSection } from "@/components/dashboard/AgentPerformanceSection";
import { RecentActivitySection } from "@/components/dashboard/RecentActivitySection";
import { RightInfoPanel } from "@/components/dashboard/RightInfoPanel";
import { OperationalViews } from "@/components/dashboard/OperationalViews";
import { CreateTicketDrawer } from "@/components/dashboard/CreateTicketDrawer";
import { TicketDrawer } from "@/components/dashboard/TicketDrawer";
import type {
  DashboardPayload,
  DashboardSectionKey,
  DashboardTicketRow,
} from "@/components/dashboard/types";
import AnnouncementPopup from "@/components/AnnouncementPopup";
import { useAduanBaru } from "@/hooks/useAduanBaru";
import { formatRelative } from "@/lib/utils";

export default function DashboardPage() {
  const router = useRouter();

  // Navigation & Responsive Shell State
  const [activeSection, setActiveSection] = useState<DashboardSectionKey>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightPanelMinimized, setRightPanelMinimized] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);

  // Filters
  const [period, setPeriod] = useState("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [filterCabang, setFilterCabang] = useState("Semua");
  const [selesaiPeriod, setSelesaiPeriod] = useState("bulan_ini");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusDrilldown, setStatusDrilldown] = useState<string | null>(null);

  // Data State
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modern Slide-Over Drawer State (replaces all legacy popup modals!)
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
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
        sec === "ranking" ||
        sec === "reports" ||
        sec === "dashboard"
      ) {
        setActiveSection(sec);
      }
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
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Gagal memuat data dashboard.");
        }
        setData(json as DashboardPayload);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Gagal terhubung ke server.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, filterCabang, selesaiPeriod, customStart, customEnd, router]
  );

  useEffect(() => {
    fetchDashboard(false);
  }, [fetchDashboard]);

  // Auto-refresh every 45s + Real Online Presence Heartbeat
  useEffect(() => {
    const id = setInterval(() => {
      fetchDashboard(true);
    }, 45_000);

    const handlePageHide = () => {
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon("/api/auth/heartbeat?offline=1");
      }
    };
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [fetchDashboard]);

  const isAdmin =
    Boolean(data?.user?.isAdmin) ||
    data?.user?.role === "ADMIN_PUSAT" ||
    data?.user?.role === "SUPER_ADMIN";

  // Enforce RBAC for Admin-only sections
  useEffect(() => {
    if (
      data &&
      !isAdmin &&
      (activeSection === "integrations" ||
        activeSection === "automation" ||
        activeSection === "settings")
    ) {
      setActiveSection("dashboard");
    }
  }, [data, isAdmin, activeSection]);

  const { allBaruAduan, pendingAduan, dismiss, dismissAll } = useAduanBaru(data?.user?.role);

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

  const overviewTabs: Array<{ key: DashboardSectionKey; label: string }> = [
    { key: "dashboard", label: "Ringkasan" },
    { key: "ticketing", label: "Daftar Aduan" },
    { key: "ranking", label: "Ranking Cabang" },
    { key: "reports", label: "Laporan" },
    ...(isAdmin ? [{ key: "integrations" as const, label: "Integrasi API" }] : []),
  ];

  const canRejectPhoto = isAdmin || data?.user?.role === "DIREKSI";

  return (
    <div className="min-h-screen w-full bg-canvas text-fg flex">
      {/* 1. LEFT SIDEBAR */}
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
        openInboxCount={isAdmin ? data?.chatAdmin?.openCount ?? 0 : 0}
        activeTicketsCount={(data?.cards?.aduanAktif ?? 0) + (data?.cards?.aduanBaru ?? 0)}
        overdueCount={data?.cards?.lewatSla ?? 0}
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
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          rightPanelMinimized={rightPanelMinimized}
          onToggleRightPanelDesktop={toggleRightPanelDesktop}
          onOpenRightPanelMobile={() => setRightDrawerOpen(true)}
          onOpenReports={() => setActiveSection("reports")}
          onOpenInputAduan={() => setCreateDrawerOpen(true)}
          onRefresh={() => fetchDashboard(true)}
          refreshing={refreshing}
          notifications={allBaruAduan}
          onSelectNotification={(id) => setActiveTicket({ id, tab: "ringkasan" })}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {/* Sub-Header Bar (shown on overview & main operational tabs) */}
          <div className="border-b border-line pb-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-fg">
                  {data?.user && !data.user.canSeeAll && data.user.cabangNama
                    ? `Dashboard Layanan — ${data.user.cabangNama}`
                    : "Dashboard Layanan Pengaduan PDAM"}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {data?.user?.canSeeAll && data.branches?.length > 0 && (
                  <div className="flex items-center gap-2 h-9 px-3 rounded-xl bg-surface shadow-card">
                    <Building2 className="w-4 h-4 text-fg-3" />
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
                  <span className="hidden sm:inline text-xs text-fg-3">
                    Diperbarui {formatRelative(data.generatedAt)}
                  </span>
                )}

                <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface shadow-card text-xs font-semibold text-fg">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Sinkron
                </span>
              </div>
            </div>

            {/* Clean Modern Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px">
              {overviewTabs.map((t) => {
                const isActive =
                  activeSection === t.key ||
                  (t.key === "integrations" && activeSection === "automation");
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveSection(t.key)}
                    className={`relative px-4 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      isActive ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                    }`}
                  >
                    {t.label}
                    {isActive && (
                      <motion.span
                        layoutId="dashboard-main-tab"
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        className="absolute left-0 right-0 bottom-0 h-[2px] bg-primary rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className="p-4 rounded-2xl bg-rose-500/12 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-600 dark:text-rose-400 font-medium">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchDashboard(false)}
                className="h-8 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba Lagi
              </button>
            </div>
          )}

          {/* MAIN DASHBOARD OVERVIEW */}
          {activeSection === "dashboard" ? (
            <div className="space-y-6">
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
            <div className="h-64 skeleton rounded-2xl" />
          )}
        </main>
      </div>

      {/* 3. RIGHT INFORMATION PANEL */}
      <RightInfoPanel
        user={data?.user}
        data={data?.rightPanel}
        loading={loading && !data}
        minimized={rightPanelMinimized}
        onToggleMinimize={toggleRightPanelDesktop}
        drawerOpen={rightDrawerOpen}
        onCloseDrawer={() => setRightDrawerOpen(false)}
        onOpenInputAduan={() => {
          setRightDrawerOpen(false);
          setCreateDrawerOpen(true);
        }}
        onOpenReports={() => {
          setRightDrawerOpen(false);
          setActiveSection("reports");
        }}
        onRefresh={() => fetchDashboard(true)}
      />

      {/* MODERN SLIDE-OVER DRAWERS */}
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
        onChanged={() => fetchDashboard(true)}
      />

      {/* SMART INCOMING ADUAN ALERT */}
      <AnnouncementPopup
        items={pendingAduan}
        onDismiss={dismiss}
        onDismissAll={dismissAll}
        onViewDetail={(id) => {
          dismiss(id);
          setActiveTicket({ id, tab: "ringkasan" });
        }}
        onDashboardRefresh={() => fetchDashboard(true)}
      />
    </div>
  );
}
