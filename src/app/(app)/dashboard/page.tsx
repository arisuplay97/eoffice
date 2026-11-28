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
import type {
  DashboardPayload,
  DashboardSectionKey,
  DashboardTicketRow,
} from "@/components/dashboard/types";
import ModalInputAduan from "@/components/ModalInputAduan";
import ModalAksiAduan from "@/components/ModalAksiAduan";
import ModalDetailAduan from "@/components/ModalDetailAduan";
import ModalAlihkanCabang from "@/components/ModalAlihkanCabang";
import ModalExportLaporan from "@/components/ModalExportLaporan";
import ModalPengaturan from "@/components/ModalPengaturan";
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

  // Modals State
  const [inputModalOpen, setInputModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [detailAduanId, setDetailAduanId] = useState<string | null>(null);
  const [aksiAduan, setAksiAduan] = useState<DashboardTicketRow | null>(null);
  const [alihkanAduan, setAlihkanAduan] = useState<DashboardTicketRow | null>(null);

  // Read initial ?section=... query param and saved right-panel state
  useEffect(() => {
    try {
      const saved = localStorage.getItem("siaga_right_panel_minimized");
      if (saved === "1") setRightPanelMinimized(true);

      const sp = new URLSearchParams(window.location.search);
      const sec = sp.get("section");
      if (sec === "ticketing" || sec === "ranking" || sec === "dashboard") {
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

  // Auto-refresh every 45 seconds + Real Online Presence Heartbeat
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

  // Enforce RBAC if a branch user somehow lands on an admin-only section
  useEffect(() => {
    if (data && !isAdmin && (activeSection === "integrations" || activeSection === "automation")) {
      setActiveSection("dashboard");
    }
  }, [data, isAdmin, activeSection]);

  // Smart new-ticket notification hook
  const { allBaruAduan, pendingAduan, dismiss, dismissAll } = useAduanBaru(data?.user?.role);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
    router.refresh();
  };

  // Global search automatically switches to Daftar Aduan if user types while on Overview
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
    ...(isAdmin ? [{ key: "integrations" as const, label: "Integrasi API" }] : []),
  ];

  const canRejectPhoto = isAdmin || data?.user?.role === "DIREKSI";

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#F3F4F6] flex">
      {/* 1. LEFT VERTICAL SIDEBAR */}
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
        onOpenInputAduan={() => setInputModalOpen(true)}
        onOpenExport={() => setExportModalOpen(true)}
        onOpenSettings={() => {
          if (isAdmin) setSettingsModalOpen(true);
        }}
        onLogout={handleLogout}
      />

      {/* 2. CENTER WORKSPACE (Topbar + Main Content) */}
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
          onOpenExport={() => setExportModalOpen(true)}
          onOpenInputAduan={() => setInputModalOpen(true)}
          onRefresh={() => fetchDashboard(true)}
          refreshing={refreshing}
          notifications={allBaruAduan}
          onSelectNotification={(id) => setDetailAduanId(id)}
        />

        <main className="flex-1 px-4 sm:px-5 lg:px-6 py-5 space-y-5 max-w-[1440px] w-full mx-auto">
          {/* Sub-Header Bar */}
          <div className="border-b border-[#24262F] pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#F3F4F6]">
                  {data?.user && !data.user.canSeeAll && data.user.cabangNama
                    ? `Dashboard Layanan — ${data.user.cabangNama}`
                    : "Dashboard Layanan Pengaduan PDAM"}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Branch filter for Admin Pusat / Direksi */}
                {data?.user?.canSeeAll && data.branches?.length > 0 && (
                  <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#17181D] border border-[#252730]">
                    <Building2 className="w-3.5 h-3.5 text-[#6B7280]" />
                    <select
                      value={filterCabang}
                      onChange={(e) => setFilterCabang(e.target.value)}
                      className="bg-transparent text-xs text-[#E5E7EB] outline-none cursor-pointer pr-1"
                    >
                      <option value="Semua" className="bg-[#17181D]">Semua Cabang</option>
                      {data.branches.map((b) => (
                        <option key={b.id} value={b.id} className="bg-[#17181D]">
                          {b.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {data?.generatedAt && (
                  <span className="hidden sm:inline text-[11px] text-[#6B7280]">
                    Diperbarui {formatRelative(data.generatedAt)}
                  </span>
                )}

                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#17181D] border border-[#252730] text-[11px] font-medium text-[#E5E7EB]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Sinkron
                </span>
              </div>
            </div>

            {/* Clean Underline Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto -mb-px">
              {overviewTabs.map((t) => {
                const isActive =
                  activeSection === t.key ||
                  (t.key === "integrations" && activeSection === "automation");
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveSection(t.key)}
                    className={`relative px-3.5 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      isActive ? "text-[#F3F4F6]" : "text-[#6B7280] hover:text-[#D1D5DB]"
                    }`}
                  >
                    {t.label}
                    {isActive && (
                      <motion.span
                        layoutId="dashboard-main-tab"
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#3B82F6] rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 flex flex-wrap items-center justify-between gap-3 text-xs text-red-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchDashboard(false)}
                className="h-8 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 font-medium flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba Lagi
              </button>
            </div>
          )}

          {/* MAIN DASHBOARD OVERVIEW */}
          {activeSection === "dashboard" ? (
            <div className="space-y-5">
              {/* 1. Enam Kartu KPI */}
              <KpiGrid kpis={data?.kpis} loading={loading && !data} />

              {/* 2. Distribusi Beban Kerja */}
              <WorkloadSection
                workload={data?.workload}
                loading={loading && !data}
                onSelectStatusFilter={(statusKey) => {
                  setStatusDrilldown(statusKey);
                  setActiveSection("ticketing");
                }}
              />

              {/* 3. Analitik: Tren Pengaduan + Distribusi Sumber Aduan */}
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

              {/* 4. Performa Cabang + Kategori Gangguan */}
              <AgentPerformanceSection
                agents={data?.agentPerformance}
                dominantDisturbances={data?.dominantDisturbances}
                loading={loading && !data}
                onOpenRanking={() => setActiveSection("ranking")}
              />

              {/* 5. Aktivitas Terbaru */}
              <RecentActivitySection
                items={data?.recentActivity}
                loading={loading && !data}
                isAdmin={isAdmin}
                onSelectAduan={(id) => setDetailAduanId(id)}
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
              onOpenDetail={(row) => setDetailAduanId(row.id)}
              onOpenAksi={(row) => setAksiAduan(row)}
              onOpenAlihkan={(row) => setAlihkanAduan(row)}
            />
          ) : (
            <div className="h-64 rounded-xl border border-[#24262F] skeleton-dark" />
          )}
        </main>
      </div>

      {/* 3. RIGHT INFORMATION PANEL (Collapsible / Minimizable, Real Online Branch Presence) */}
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
          setInputModalOpen(true);
        }}
        onOpenExport={() => {
          setRightDrawerOpen(false);
          setExportModalOpen(true);
        }}
        onRefresh={() => fetchDashboard(true)}
      />

      {/* MODALS & INCOMING ADUAN ALERT */}
      <ModalInputAduan
        isOpen={inputModalOpen}
        onClose={() => setInputModalOpen(false)}
        onSuccess={() => fetchDashboard(true)}
        userCabangId={data?.user?.cabangId}
        userCabangNama={data?.user?.cabangNama}
        canSeeAll={data?.user?.canSeeAll ?? true}
      />

      <ModalAksiAduan
        isOpen={Boolean(aksiAduan)}
        onClose={() => setAksiAduan(null)}
        onSuccess={() => fetchDashboard(true)}
        aduan={aksiAduan}
      />

      <ModalDetailAduan
        isOpen={Boolean(detailAduanId)}
        onClose={() => setDetailAduanId(null)}
        aduanId={detailAduanId}
        canRejectPhoto={Boolean(canRejectPhoto)}
        onOpenAksi={(row) => setAksiAduan(row)}
        onChanged={() => fetchDashboard(true)}
      />

      {isAdmin && (
        <ModalAlihkanCabang
          isOpen={Boolean(alihkanAduan)}
          onClose={() => setAlihkanAduan(null)}
          onSuccess={() => fetchDashboard(true)}
          aduan={alihkanAduan}
        />
      )}

      <ModalExportLaporan
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        user={data?.user}
      />

      {isAdmin && (
        <ModalPengaturan
          isOpen={settingsModalOpen}
          onClose={() => {
            setSettingsModalOpen(false);
            fetchDashboard(true);
          }}
        />
      )}

      <AnnouncementPopup
        items={pendingAduan}
        onDismiss={dismiss}
        onDismissAll={dismissAll}
        onViewDetail={(id) => {
          dismiss(id);
          setDetailAduanId(id);
        }}
        onDashboardRefresh={() => fetchDashboard(true)}
      />
    </div>
  );
}
