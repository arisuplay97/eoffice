"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Flame,
  Gauge,
  Medal,
  Search,
  ShieldCheck,
  Timer,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/components/ThemeProvider";
import { AnimatedNumber } from "@/components/ui/Controls";
import { formatRelative } from "@/lib/utils";
import type { BranchRankingItem } from "./types";

interface BranchRankingViewProps {
  branches: BranchRankingItem[];
  period: string;
  onPeriodChange: (period: string) => void;
  userCabangId?: string | null;
}

type SortKey = "score" | "response" | "sla" | "resolution" | "volume";
type ChartMetric = "performanceScore" | "onTimePercent" | "resolutionRate";

const PERIOD_PILLS = [
  { key: "today", label: "Hari Ini" },
  { key: "last_7_days", label: "7 Hari" },
  { key: "last_30_days", label: "30 Hari" },
  { key: "last_month", label: "Bulan Lalu" },
  { key: "all", label: "Semua" },
];

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: "score", label: "Skor Performa" },
  { key: "response", label: "Respon Tercepat" },
  { key: "sla", label: "Kepatuhan SLA" },
  { key: "resolution", label: "Tingkat Selesai" },
  { key: "volume", label: "Volume Aduan" },
];

function ScoreRing({
  score,
  color,
  size = 58,
}: {
  score: number;
  color: string;
  size?: number;
}) {
  const stroke = 4.5;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const ratio = Math.max(0, Math.min(1, score / 100));

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-surface-3"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ * (1 - ratio) }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm font-bold text-fg tabular leading-none">{score}</span>
        <span className="text-[9px] text-fg-3 mt-0.5">skor</span>
      </div>
    </div>
  );
}

function getScoreTone(score: number, total: number) {
  if (total === 0) return { color: "#94A3B8", label: "Belum Ada Aduan", badge: "bg-surface-2 text-fg-3" };
  if (score >= 85) return { color: "#22C55E", label: "Sangat Baik", badge: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" };
  if (score >= 70) return { color: "#3B82F6", label: "Baik", badge: "bg-blue-500/12 text-blue-600 dark:text-blue-400" };
  if (score >= 55) return { color: "#F59E0B", label: "Cukup", badge: "bg-amber-500/12 text-amber-600 dark:text-amber-400" };
  return { color: "#EF4444", label: "Perlu Evaluasi", badge: "bg-rose-500/12 text-rose-600 dark:text-rose-400" };
}

export function BranchRankingView({
  branches,
  period,
  onPeriodChange,
  userCabangId,
}: BranchRankingViewProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("score");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("performanceScore");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const limited = useMemo(() => branches.some((b) => b.restricted), [branches]);

  const sortedBranches = useMemo(() => {
    const copy = [...branches];
    if (limited) {
      copy.sort((a, b) => a.rank - b.rank);
      return copy.map((item) => ({ ...item, displayRank: item.rank }));
    }
    copy.sort((a, b) => {
      const aHas = a.total > 0 ? 1 : 0;
      const bHas = b.total > 0 ? 1 : 0;
      if (sortBy === "response") {
        const aResp = a.avgResponseText !== "-" ? 1 : 0;
        const bResp = b.avgResponseText !== "-" ? 1 : 0;
        if (aResp !== bResp) return bResp - aResp;
        if (a.avgResponseHours !== b.avgResponseHours) return a.avgResponseHours - b.avgResponseHours;
        return b.performanceScore - a.performanceScore;
      }
      if (aHas !== bHas) return bHas - aHas;
      if (sortBy === "sla") {
        if (b.onTimePercent !== a.onTimePercent) return b.onTimePercent - a.onTimePercent;
        return a.avgResponseHours - b.avgResponseHours;
      }
      if (sortBy === "resolution") {
        if (b.resolutionRate !== a.resolutionRate) return b.resolutionRate - a.resolutionRate;
        return b.selesai - a.selesai;
      }
      if (sortBy === "volume") {
        if (b.total !== a.total) return b.total - a.total;
        return b.performanceScore - a.performanceScore;
      }
      if (b.performanceScore !== a.performanceScore) return b.performanceScore - a.performanceScore;
      if (b.onTimePercent !== a.onTimePercent) return b.onTimePercent - a.onTimePercent;
      return a.avgResponseHours - b.avgResponseHours;
    });
    return copy.map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [branches, sortBy, limited]);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedBranches;
    return sortedBranches.filter(
      (b) =>
        b.nama.toLowerCase().includes(q) ||
        b.kode.toLowerCase().includes(q) ||
        b.wilayah.toLowerCase().includes(q)
    );
  }, [sortedBranches, search]);

  const summary = useMemo(() => {
    const active = branches.filter((b) => b.total > 0);
    const topBranch = sortedBranches[0] || null;
    const avgScore =
      active.length > 0
        ? Math.round(active.reduce((s, b) => s + b.performanceScore, 0) / active.length)
        : 0;
    const avgSla =
      active.length > 0
        ? Math.round(active.reduce((s, b) => s + b.onTimePercent, 0) / active.length)
        : 100;
    const withResp = active.filter((b) => b.avgResponseText !== "-");
    const avgRespHrs =
      withResp.length > 0
        ? Math.round(
            (withResp.reduce((s, b) => s + b.avgResponseHours, 0) / withResp.length) * 10
          ) / 10
        : 0;
    const onlineCount = branches.filter((b) => b.isOnline).length;
    return { topBranch, avgScore, avgSla, avgRespHrs, onlineCount, activeCount: active.length };
  }, [branches, sortedBranches]);

  const topThree = sortedBranches.slice(0, 3);
  const podiumMeta = [
    {
      label: "Peringkat #1",
      accent: "#F59E0B",
      barClass: "bg-amber-400",
      badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      Icon: Crown,
    },
    {
      label: "Peringkat #2",
      accent: "#94A3B8",
      barClass: "bg-slate-400",
      badgeClass: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
      Icon: Medal,
    },
    {
      label: "Peringkat #3",
      accent: "#FB923C",
      barClass: "bg-orange-400",
      badgeClass: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
      Icon: Award,
    },
  ];

  const chartData = sortedBranches.slice(0, 12).map((b) => ({
    name: b.kode,
    fullName: b.nama,
    value: b[chartMetric],
    total: b.total,
    avgResp: b.avgResponseText,
  }));

  return (
    <div className="space-y-4">
      {/* Compact Period Switcher Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-fg-3">
          Peringkat berdasarkan bobot kepatuhan SLA, kecepatan respons awal, dan rasio penyelesaian
          {limited && ". Angka cabang lain tidak ditampilkan."}
        </div>

        <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5 overflow-x-auto max-w-full">
          {PERIOD_PILLS.map((opt) => {
            const active =
              period === opt.key || (opt.key === "last_30_days" && period === "this_month");
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onPeriodChange(opt.key)}
                className={`relative px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                  active ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ranking-period-pill"
                    transition={{ type: "spring", stiffness: 520, damping: 38 }}
                    className="absolute inset-0 rounded-md bg-surface border border-line shadow-card"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Precision Bento Summary Cards */}
      {!limited && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="card relative overflow-hidden p-4 flex flex-col justify-between"
        >
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
            style={{ background: "#F59E0B" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-fg-2">Cabang Terbaik</span>
            <Crown className="w-4 h-4 text-amber-400 shrink-0" />
          </div>
          <div className="relative mt-2.5">
            <div className="text-[15px] font-semibold text-fg truncate">
              {summary.topBranch?.total ? summary.topBranch.nama : "Belum Ada Data"}
            </div>
            <div className="text-[11px] text-amber-400 font-medium mt-1 tabular">
              {summary.topBranch?.total
                ? `Skor ${summary.topBranch.performanceScore}/100 • SLA ${summary.topBranch.onTimePercent}%`
                : "Menunggu aduan masuk"}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.04 }}
          className="card relative overflow-hidden p-4 flex flex-col justify-between"
        >
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
            style={{ background: "#38BDF8" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-fg-2">Rata-rata Skor PDAM</span>
            <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
          </div>
          <div className="relative mt-2.5">
            <div className="text-[26px] font-semibold text-fg leading-none">
              <AnimatedNumber value={summary.avgScore} />
              <span className="text-xs font-normal text-fg-3 ml-1">/ 100</span>
            </div>
            <div className="text-[11px] text-fg-3 mt-1.5">
              Dari {summary.activeCount} cabang aktif
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.08 }}
          className="card relative overflow-hidden p-4 flex flex-col justify-between"
        >
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
            style={{ background: "#6366F1" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-fg-2">Rata-rata Respons</span>
            <Timer className="w-4 h-4 text-indigo-400 shrink-0" />
          </div>
          <div className="relative mt-2.5">
            <div className="text-[26px] font-semibold text-fg tabular leading-none">
              {summary.avgRespHrs > 0 ? `${summary.avgRespHrs} jam` : "-"}
            </div>
            <div className="text-[11px] text-emerald-400 font-medium mt-1.5">
              Target SLA 24 jam
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.12 }}
          className="card relative overflow-hidden p-4 flex flex-col justify-between"
        >
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
            style={{ background: "#10B981" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-fg-2">Kepatuhan SLA Global</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <div className="relative mt-2.5">
            <div className="text-[26px] font-semibold text-emerald-500 leading-none">
              <AnimatedNumber value={summary.avgSla} suffix="%" />
            </div>
            <div className="text-[11px] text-fg-3 mt-1.5 tabular">
              {summary.onlineCount} cabang sedang online
            </div>
          </div>
        </motion.div>
      </div>
      )}

      {/* Top 3 Podium Showcase */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((branch, idx) => {
            const meta = podiumMeta[idx];
            const Icon = meta.Icon;
            const isOwn = Boolean(userCabangId && branch.id === userCabangId);

            return (
              <motion.div
                key={branch.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.28, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                className="group relative isolate overflow-hidden rounded-2xl bg-surface shadow-[0_1px_2px_rgba(12,12,15,0.04),0_14px_32px_-20px_rgba(12,12,15,0.22)] transition-shadow duration-300 hover:shadow-[0_1px_2px_rgba(12,12,15,0.05),0_26px_48px_-22px_rgba(12,12,15,0.32)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_18px_40px_-22px_rgba(0,0,0,0.9)]"
              >
                <div
                  className="pointer-events-none absolute inset-0 -z-10 opacity-70 transition-opacity duration-300 group-hover:opacity-100"
                  style={{
                    background: `radial-gradient(120% 90% at 100% 0%, ${meta.accent}26 0%, ${meta.accent}0A 38%, transparent 68%)`,
                  }}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-2 -bottom-8 -z-10 select-none text-[128px] font-black leading-none tracking-tighter opacity-[0.05] transition-transform duration-500 group-hover:-translate-y-1"
                  style={{ color: meta.accent }}
                >
                  {idx + 1}
                </span>

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-2">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                        style={{ background: `linear-gradient(145deg, ${meta.accent}, ${meta.accent}B3)` }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      {meta.label}
                    </span>

                    <div className="flex items-center gap-2">
                      {isOwn && (
                        <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Cabang Anda
                        </span>
                      )}
                      {!branch.restricted && (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                            branch.isOnline ? "text-emerald-600 dark:text-emerald-400" : "text-fg-3"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              branch.isOnline ? "bg-emerald-500" : "bg-fg-3/50"
                            }`}
                          />
                          {branch.isOnline ? "Online" : "Offline"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-xl font-bold leading-tight tracking-tight text-fg">
                        {branch.nama}
                      </h3>
                      <div className="mt-1 text-xs text-fg-3">
                        Cabang <span className="font-mono">{branch.kode}</span>
                      </div>
                    </div>

                    {!branch.restricted && (
                      <ScoreRing score={branch.performanceScore} color={meta.accent} size={60} />
                    )}
                  </div>

                  {!branch.restricted && (
                    <div className="mt-5 grid grid-cols-3 divide-x divide-[color:var(--c-line)]">
                      <div className="pr-3">
                        <div className="text-[10.5px] text-fg-3">Respon</div>
                        <div className="mt-1 text-[13px] font-semibold leading-tight text-fg tabular">
                          {branch.avgResponseText}
                        </div>
                      </div>
                      <div className="px-3">
                        <div className="text-[10.5px] text-fg-3">Tepat SLA</div>
                        <div className="mt-1 text-[13px] font-semibold text-fg tabular">
                          {branch.total > 0 ? `${branch.onTimePercent}%` : "-"}
                        </div>
                      </div>
                      <div className="pl-3">
                        <div className="text-[10.5px] text-fg-3">Tuntas</div>
                        <div className="mt-1 text-[13px] font-semibold text-fg tabular">
                          {branch.selesai}
                          <span className="font-normal text-fg-3">/{branch.total}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Comparison Bar Chart */}
      {!limited && (
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-fg flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              Perbandingan Performa Seluruh Cabang
            </h3>
            <p className="text-xs text-fg-3 mt-0.5">
              Skor komposit (30% Kepatuhan SLA + 35% Penyelesaian + 25% Kecepatan Respons + 10% Rating Pelanggan)
            </p>
          </div>

          <div className="flex items-center bg-surface-2 rounded-xl p-1">
            {[
              { key: "performanceScore" as const, label: "Skor Performa" },
              { key: "onTimePercent" as const, label: "Tepat SLA %" },
              { key: "resolutionRate" as const, label: "Tuntas %" },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setChartMetric(m.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  chartMetric === m.key
                    ? "bg-surface text-fg shadow-card font-semibold"
                    : "text-fg-3 hover:text-fg-2"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[225px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.05)"}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: isLight ? "#64748B" : "#8891A1", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: isLight ? "#64748B" : "#8891A1", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: isLight ? "rgba(15,23,42,0.04)" : "rgba(255,255,255,0.04)" }}
                contentStyle={{
                  backgroundColor: isLight ? "#FFFFFF" : "#161920",
                  border: "none",
                  boxShadow: "0 10px 30px -10px rgba(0,0,0,0.22)",
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: isLight ? "#0E121B" : "#EFF1F5",
                }}
                formatter={(value: unknown, _name: unknown, props: { payload?: { fullName?: string; total?: number; avgResp?: string } }) => [
                  `${value}% (${props?.payload?.total ?? 0} aduan • Respon ${props?.payload?.avgResp ?? "-"})`,
                  props?.payload?.fullName || "Cabang",
                ]}
              />
              <ReferenceLine y={85} stroke="#22C55E" strokeDasharray="4 4" strokeOpacity={0.55} />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={38}>
                {chartData.map((entry, idx) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.total === 0
                        ? isLight
                          ? "#CBD5E1"
                          : "#282D37"
                        : idx === 0
                        ? "#F59E0B"
                        : entry.value >= 85
                        ? "#22C55E"
                        : entry.value >= 70
                        ? "#3B82F6"
                        : "#6366F1"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      )}

      {/* Complete 12-Branch Leaderboard */}
      <div className="card overflow-hidden">
        <div className="p-5 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">
              Papan Peringkat Lengkap ({filteredBranches.length} Cabang)
            </h3>
            <p className="text-xs text-fg-3 mt-0.5">
              {limited
                ? "Urutan peringkat seluruh cabang; rincian hanya tampil untuk cabang Anda"
                : "Klik baris cabang untuk melihat rincian aduan, gangguan dominan, dan status login"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari cabang..."
                className="h-9 pl-9 pr-3 rounded-xl bg-surface-2 text-xs text-fg placeholder:text-fg-3 outline-none focus:bg-surface focus:ring-2 focus:ring-primary/40 w-48 transition"
              />
            </div>

            {!limited && <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="h-9 px-3 rounded-xl bg-surface-2 text-xs font-medium text-fg outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Urutkan: {opt.label}
                </option>
              ))}
            </select>}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-[52px_minmax(145px,1.4fr)_minmax(115px,1fr)_82px_96px_88px_72px_108px] items-center bg-surface-2 text-[10px] font-semibold uppercase tracking-wider text-fg-3">
              <div className="py-3 px-3">Rank</div>
              <div className="py-3 px-2.5">Unit Cabang</div>
              <div className="py-3 px-2.5">Skor</div>
              <div className="py-3 px-2 text-right">Tuntas</div>
              <div className="py-3 px-2 text-right">Respon</div>
              <div className="py-3 px-2 text-right">Selesai</div>
              <div className="py-3 px-2 text-right">SLA</div>
              <div className="py-3 px-3 text-right">Predikat</div>
            </div>

            <div className="divide-y divide-[color:var(--c-line)]">
              {filteredBranches.map((branch) => {
                const isExpanded = expandedId === branch.id && !branch.restricted;
                const isOwn = Boolean(userCabangId && branch.id === userCabangId);
                const tone = getScoreTone(branch.performanceScore, branch.total);

                if (branch.restricted) {
                  return (
                    <div key={branch.id} className="flex items-center text-xs">
                      <div className="w-[52px] shrink-0 py-3 px-3">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-mono text-xs font-bold ${
                            branch.displayRank === 1
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : branch.displayRank === 2
                              ? "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                              : branch.displayRank === 3
                              ? "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                              : "bg-surface-2 text-fg-2"
                          }`}
                        >
                          #{branch.displayRank}
                        </span>
                      </div>
                      <div className="py-3 px-2.5 flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-fg truncate">{branch.nama}</span>
                        <span className="font-mono text-[10px] text-fg-3 shrink-0">{branch.kode}</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <motion.div
                    key={branch.id}
                    layout
                    className={`transition-colors ${
                      isExpanded ? "bg-surface-2/80" : "hover:bg-surface-2/50"
                    }`}
                  >
                    <div
                      onClick={() => setExpandedId(isExpanded ? null : branch.id)}
                      className="grid grid-cols-[52px_minmax(145px,1.4fr)_minmax(115px,1fr)_82px_96px_88px_72px_108px] items-center cursor-pointer text-xs"
                    >
                      <div className="py-3 px-3">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-mono text-xs font-bold ${
                            branch.displayRank === 1
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : branch.displayRank === 2
                              ? "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                              : branch.displayRank === 3
                              ? "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                              : "bg-surface-2 text-fg-2"
                          }`}
                        >
                          #{branch.displayRank}
                        </span>
                      </div>

                      <div className="py-3 px-2.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              branch.isOnline ? "bg-emerald-500" : "bg-fg-3/40"
                            }`}
                          />
                          <span className="font-semibold text-fg truncate">{branch.nama}</span>
                          <span className="font-mono text-[10px] text-fg-3 shrink-0">
                            {branch.kode}
                          </span>
                          {isOwn && (
                            <span className="px-1.5 py-0.5 rounded-md bg-primary/12 text-primary text-[9px] font-bold shrink-0">
                              Anda
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-fg-3 mt-0.5 pl-3.5 truncate">
                          {branch.aktif > 0 ? `${branch.aktif} aktif` : "0 antrean"}
                          {branch.lewatSla > 0 && (
                            <span className="text-rose-500 font-medium ml-1">
                              • {branch.lewatSla} lewat SLA
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="py-3 px-2.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-surface-3 overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, branch.performanceScore)}%` }}
                              transition={{ duration: 0.55, ease: "easeOut" }}
                              style={{ backgroundColor: tone.color }}
                              className="h-full rounded-full"
                            />
                          </div>
                          <span className="font-mono font-bold text-fg tabular w-7 text-right">
                            {branch.performanceScore}
                          </span>
                        </div>
                      </div>

                      <div className="py-3 px-2 text-right tabular">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {branch.selesai}
                        </span>
                        <span className="text-fg-3">/{branch.total}</span>
                        <div className="text-[10px] text-fg-3">{branch.resolutionRate}%</div>
                      </div>

                      <div className="py-3 px-2 text-right tabular whitespace-nowrap">
                        <span className="font-medium text-fg text-[11px] inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-fg-3 shrink-0" />
                          {branch.avgResponseText}
                        </span>
                      </div>

                      <div className="py-3 px-2 text-right tabular whitespace-nowrap text-[11px] text-fg-2">
                        {branch.avgResolutionText}
                      </div>

                      <div className="py-3 px-2 text-right tabular">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            branch.total === 0
                              ? "bg-surface-2 text-fg-3"
                              : branch.onTimePercent >= 85
                              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                              : branch.onTimePercent >= 65
                              ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                              : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {branch.total > 0 ? `${branch.onTimePercent}%` : "-"}
                        </span>
                      </div>

                      <div className="py-3 px-3 flex items-center justify-end gap-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${tone.badge}`}>
                          {tone.label}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-fg-3 shrink-0 transition-transform ${
                            isExpanded ? "rotate-180 text-fg" : ""
                          }`}
                        />
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden border-t border-line bg-surface-2/60"
                        >
                          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3">Aduan Baru</div>
                              <div className="text-sm font-bold text-primary tabular mt-0.5">
                                {branch.baru}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3">Dalam Penanganan</div>
                              <div className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular mt-0.5">
                                {Math.max(0, branch.aktif - branch.baru)}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3">Lewat SLA (&gt;24j)</div>
                              <div className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular mt-0.5">
                                {branch.lewatSla}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3 flex items-center gap-1">
                                <Flame className="w-3 h-3 text-rose-500" />
                                Kasus Darurat
                              </div>
                              <div className="text-sm font-bold text-fg tabular mt-0.5">
                                {branch.darurat}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3">Gangguan Dominan</div>
                              <div className="text-xs font-bold text-fg truncate mt-1">
                                {branch.topDisturbance}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface shadow-card">
                              <div className="text-[10px] text-fg-3 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                Terakhir Online
                              </div>
                              <div className="text-xs font-semibold text-fg truncate mt-1">
                                {branch.isOnline
                                  ? "Sedang online"
                                  : branch.lastLoginAt
                                  ? formatRelative(branch.lastLoginAt)
                                  : "Belum login"}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
