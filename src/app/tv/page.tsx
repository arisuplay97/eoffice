"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Inbox,
  Maximize2,
  Moon,
  RefreshCw,
  Sun,
  Trophy,
  Wrench,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  JENIS_GANGGUAN_LABELS,
  PRIORITAS_LABELS,
  STATUS_LABELS,
} from "@/lib/constants";
import type { DashboardPayload, DashboardTicketRow } from "@/components/dashboard/types";

export default function TvModePage() {
  const { theme, toggleTheme } = useTheme();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [timeText, setTimeText] = useState("");
  const [dateText, setDateText] = useState("");
  const [activeTab, setActiveTab] = useState<"split" | "fokus" | "baru" | "proses">("split");
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard?period=this_month", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setData(json as DashboardPayload);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 20_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeText(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      );
      setDateText(
        now.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const fokusList = data?.tables?.fokus || [];
  const aduanBaruList = data?.tables?.aduanBaru || [];
  const aduanProsesList = data?.tables?.aduanProses || [];
  const topBranches = (data?.cabangRanking || []).slice(0, 6);

  const renderTicketCard = (row: DashboardTicketRow) => {
    const isLate = row.sla.statusClass === "late";
    const isUrgent = row.prioritas === "DARURAT";
    return (
      <div
        key={row.id}
        className="inset-panel p-4 flex items-start justify-between gap-4"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-bold text-fg">{row.id}</span>
            <span className="px-2 py-0.5 rounded-full bg-surface text-[11px] font-semibold text-fg-2 shadow-card">
              {row.cabangNama.replace(/^Cabang\s+/i, "")}
            </span>
            {isUrgent && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold inline-flex items-center gap-1">
                <Flame className="w-3 h-3" />
                {PRIORITAS_LABELS.DARURAT}
              </span>
            )}
          </div>
          <div className="text-sm font-semibold text-fg truncate">
            {row.namaPelanggan} —{" "}
            <span className="text-primary">
              {JENIS_GANGGUAN_LABELS[row.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS] ||
                row.jenisLabel}
            </span>
          </div>
          <p className="text-xs text-fg-2 line-clamp-1">{row.keterangan || "-"}</p>
        </div>

        <div className="text-right shrink-0 space-y-1">
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              isLate
                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                : row.sla.statusClass === "warning"
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {row.sla.statusLabel}
          </span>
          <div className="text-[11px] text-fg-3 font-medium">
            {STATUS_LABELS[row.status as keyof typeof STATUS_LABELS] || row.statusLabel}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-fg p-5 sm:p-6 gap-5 select-none">
      {/* Executive Wallboard Header (Single Clean Row on Desktop) */}
      <header className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            className="h-10 w-10 rounded-xl bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors shrink-0"
            title="Kembali ke Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="h-10 w-10 rounded-xl bg-primary text-primary-fg flex items-center justify-center shadow-card shrink-0">
            <Droplets className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-fg leading-tight truncate">
              SIAGA TIARA Wallboard
            </h1>
            <p className="text-[11px] text-fg-2 truncate">
              PERUMDAM Tirta Ardhia Rinjani • Lombok Tengah
            </p>
          </div>
        </div>

        {/* View Switcher */}
        <div className="flex items-center bg-surface rounded-xl p-1 shadow-card shrink-0">
          {[
            { key: "split" as const, label: "Semua" },
            { key: "fokus" as const, label: `Prioritas SLA (${fokusList.length})` },
            { key: "baru" as const, label: `Baru (${aduanBaruList.length})` },
            { key: "proses" as const, label: `Proses (${aduanProsesList.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === t.key
                  ? "bg-primary text-primary-fg shadow-card"
                  : "text-fg-2 hover:text-fg"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Clock & Display Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-right">
            <div className="font-mono text-xl font-bold tracking-tight text-fg tabular leading-none">
              {timeText || "--:--:--"}
            </div>
            <div className="text-[10px] text-fg-3 mt-1 whitespace-nowrap">{dateText}</div>
          </div>

          <button
            type="button"
            onClick={fetchData}
            title="Segarkan sekarang"
            className="h-10 w-10 rounded-xl bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-primary" : ""}`} />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title="Ubah Tema"
            className="h-10 w-10 rounded-xl bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullScreen}
            title="Layar Penuh"
            className="h-10 w-10 rounded-xl bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* High-Visibility KPI Ribbon */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4 shrink-0">
        <div className="card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-fg-2">Aduan Baru Aktif</div>
            <div className="text-3xl font-bold text-primary tabular mt-1">
              {aduanBaruList.length}
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-primary/12 text-primary flex items-center justify-center">
            <Inbox className="w-5 h-5" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-fg-2">Sedang Ditangani</div>
            <div className="text-3xl font-bold text-amber-600 dark:text-amber-400 tabular mt-1">
              {data?.cards?.aduanAktif ?? 0}
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-fg-2">Lewat SLA (&gt;24 Jam)</div>
            <div className="text-3xl font-bold text-rose-600 dark:text-rose-400 tabular mt-1">
              {data?.cards?.lewatSla ?? 0}
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-fg-2">Tuntas Bulan Ini</div>
            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular mt-1">
              {data?.cards?.selesai ?? 0}
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="card p-4 flex items-center justify-between col-span-2 lg:col-span-1">
          <div>
            <div className="text-xs font-medium text-fg-2">Kepatuhan SLA</div>
            <div className="text-3xl font-bold text-fg tabular mt-1">
              {data?.cards?.responsAwal ?? 100}%
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-surface-2 text-fg-2 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Main Live Monitoring Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Ticket Queues */}
        <div
          className={`lg:col-span-9 min-h-0 grid gap-5 ${
            activeTab === "split" ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {(activeTab === "split" || activeTab === "fokus") && (
            <div className="card flex flex-col min-h-0 overflow-hidden">
              <div className="px-5 py-4 border-b border-line flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <h2 className="text-sm font-bold text-fg">Prioritas &amp; Mendekati SLA</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-bold tabular">
                  {fokusList.length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {fokusList.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-fg-3 text-sm gap-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                    Seluruh tiket berada dalam batas SLA 24 jam.
                  </div>
                ) : (
                  fokusList.slice(0, 20).map(renderTicketCard)
                )}
              </div>
            </div>
          )}

          {(activeTab === "split" || activeTab === "baru") && (
            <div className="card flex flex-col min-h-0 overflow-hidden">
              <div className="px-5 py-4 border-b border-line flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                  <h2 className="text-sm font-bold text-fg">Antrean Aduan Masuk &amp; Aktif</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-primary/12 text-primary text-xs font-bold tabular">
                  {activeTab === "baru" ? aduanBaruList.length : aduanBaruList.length + aduanProsesList.length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {(activeTab === "baru" ? aduanBaruList : [...aduanBaruList, ...aduanProsesList]).length === 0 ? (
                  <div className="h-full flex items-center justify-center text-fg-3 text-sm">
                    Belum ada antrean aduan aktif saat ini.
                  </div>
                ) : (
                  (activeTab === "baru" ? aduanBaruList : [...aduanBaruList, ...aduanProsesList])
                    .slice(0, 20)
                    .map(renderTicketCard)
                )}
              </div>
            </div>
          )}

          {activeTab === "proses" && (
            <div className="card flex flex-col min-h-0 overflow-hidden">
              <div className="px-5 py-4 border-b border-line flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <h2 className="text-sm font-bold text-fg">Dalam Pengerjaan Lapangan</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400 text-xs font-bold tabular">
                  {aduanProsesList.length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {aduanProsesList.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-fg-3 text-sm">
                    Tidak ada aduan yang sedang diproses.
                  </div>
                ) : (
                  aduanProsesList.slice(0, 25).map(renderTicketCard)
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Leaderboard Rail: Top Performa Cabang */}
        <aside className="hidden lg:flex lg:col-span-3 card flex-col min-h-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <h2 className="text-sm font-bold text-fg whitespace-nowrap">Performa Cabang</h2>
            </div>
            <span className="text-[11px] text-fg-3 font-medium whitespace-nowrap">20d</span>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {topBranches.map((b) => (
              <div key={b.id} className="inset-panel p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-surface text-xs font-bold text-fg flex items-center justify-center shrink-0 shadow-card">
                      #{b.rank}
                    </span>
                    <span className="text-xs font-bold text-fg truncate">{b.nama}</span>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular">
                    {b.performanceScore}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, b.performanceScore)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-fg-3 tabular">
                  <span>Selesai {b.selesai}/{b.total}</span>
                  <span>Respon {b.avgResponseText}</span>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
