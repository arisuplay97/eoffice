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
  size = 56,
}: {
  score: number;
  color: string;
  size?: number;
}) {
  const stroke = 4;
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
          className="text-[#252730]"
          style={{ color: "var(--border-subtle)" }}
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
        <span className="text-sm font-bold text-[#F3F4F6] tabular-nums leading-none">
          {score}
        </span>
        <span className="text-[9px] text-[#6B7280] mt-0.5">skor</span>
      </div>
    </div>
  );
}

function getScoreTone(score: number, total: number) {
  if (total === 0) return { color: "#6B7280", label: "Belum Ada Aduan", badge: "bg-[#23252E] text-[#9CA3AF]" };
  if (score >= 85) return { color: "#22C55E", label: "Sangat Baik", badge: "bg-emerald-500/12 text-emerald-400" };
  if (score >= 70) return { color: "#3B82F6", label: "Baik", badge: "bg-blue-500/12 text-blue-400" };
  if (score >= 55) return { color: "#F59E0B", label: "Cukup", badge: "bg-amber-500/12 text-amber-400" };
  return { color: "#EF4444", label: "Perlu Evaluasi", badge: "bg-red-500/12 text-red-400" };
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

  // Sorted branches with dynamic re-ranking
  const sortedBranches = useMemo(() => {
    const copy = [...branches];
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
      // default score
      if (b.performanceScore !== a.performanceScore) return b.performanceScore - a.performanceScore;
      if (b.onTimePercent !== a.onTimePercent) return b.onTimePercent - a.onTimePercent;
      return a.avgResponseHours - b.avgResponseHours;
    });
    return copy.map((item, idx) => ({ ...item, displayRank: idx + 1 }));
  }, [branches, sortBy]);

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

  // Global summary aggregates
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
      badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
      Icon: Crown,
    },
    {
      label: "Peringkat #2",
      accent: "#94A3B8",
      barClass: "bg-slate-400",
      badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/30",
      Icon: Medal,
    },
    {
      label: "Peringkat #3",
      accent: "#FB923C",
      barClass: "bg-orange-400",
      badgeClass: "bg-orange-500/15 text-orange-400 border-orange-500/30",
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
    <div className="space-y-5">
      {/* 1. HEADER & PERIOD CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[#F3F4F6]">
            Ranking Performa Cabang
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Evaluasi kepatuhan SLA 24 jam, kecepatan respons, dan efektivitas penyelesaian seluruh unit cabang
          </p>
        </div>

        <div className="flex items-center bg-[#121317] border border-[#24262F] rounded-lg p-1 overflow-x-auto max-w-full">
          {PERIOD_PILLS.map((opt) => {
            const active =
              period === opt.key || (opt.key === "last_30_days" && period === "this_month");
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onPeriodChange(opt.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#23252E] text-[#F3F4F6]"
                    : "text-[#6B7280] hover:text-[#D1D5DB]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. EXECUTIVE SUMMARY STRIP (4 Minimalist KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="bg-[#17181D] border border-[#252730] rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#9CA3AF]">Cabang Terbaik</div>
            <div className="text-base font-semibold text-[#F3F4F6] truncate mt-1">
              {summary.topBranch?.total ? summary.topBranch.nama : "Belum Ada Data"}
            </div>
            <div className="text-[11px] text-amber-400 mt-0.5 tabular-nums">
              {summary.topBranch?.total
                ? `Skor ${summary.topBranch.performanceScore}/100 • SLA ${summary.topBranch.onTimePercent}%`
                : "Menunggu aduan masuk"}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-400 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.05 }}
          className="bg-[#17181D] border border-[#252730] rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#9CA3AF]">Rata-rata Skor PDAM</div>
            <div className="text-2xl font-semibold text-[#F3F4F6] tabular-nums mt-0.5 leading-tight">
              {summary.avgScore}
              <span className="text-xs font-normal text-[#6B7280] ml-1">/ 100</span>
            </div>
            <div className="text-[11px] text-[#6B7280] mt-0.5">
              Dari {summary.activeCount} cabang aktif periode ini
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-500/12 text-blue-400 flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.1 }}
          className="bg-[#17181D] border border-[#252730] rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#9CA3AF]">Rata-rata Waktu Respons</div>
            <div className="text-2xl font-semibold text-[#F3F4F6] tabular-nums mt-0.5 leading-tight">
              {summary.avgRespHrs > 0 ? `${summary.avgRespHrs} jam` : "-"}
            </div>
            <div className="text-[11px] text-emerald-400 mt-0.5">
              Target SLA maksimal 24 jam
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/12 text-indigo-400 flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.15 }}
          className="bg-[#17181D] border border-[#252730] rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#9CA3AF]">Kepatuhan SLA Global</div>
            <div className="text-2xl font-semibold text-emerald-400 tabular-nums mt-0.5 leading-tight">
              {summary.avgSla}%
            </div>
            <div className="text-[11px] text-[#6B7280] mt-0.5 tabular-nums">
              {summary.onlineCount} cabang sedang online
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </motion.div>
      </div>

      {/* 3. TOP 3 PODIUM SHOWCASE */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {topThree.map((branch, idx) => {
            const meta = podiumMeta[idx];
            const Icon = meta.Icon;
            const isOwn = Boolean(userCabangId && branch.id === userCabangId);

            return (
              <motion.div
                key={branch.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-xl overflow-hidden transition-colors flex flex-col justify-between"
              >
                {/* Thin refined metallic accent line */}
                <div className={`h-1 w-full ${meta.barClass}`} />

                <div className="p-4 space-y-4">
                  {/* Top Row: Rank Badge + Online Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isOwn && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-400 text-[10px] font-semibold">
                          Cabang Anda
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                          branch.isOnline ? "text-emerald-400" : "text-[#6B7280]"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            branch.isOnline ? "bg-emerald-500" : "bg-[#4B5563]"
                          }`}
                        />
                        {branch.isOnline ? "Online" : "Offline"}
                      </span>
                    </div>
                  </div>

                  {/* Middle Row: Branch Name + Animated Score Gauge */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#F3F4F6] truncate">
                        Cabang {branch.nama}
                      </h3>
                      <div className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                        <span className="font-mono">{branch.kode}</span>
                        <span>•</span>
                        <span className="truncate">{branch.wilayah}</span>
                      </div>
                    </div>

                    <ScoreRing score={branch.performanceScore} color={meta.accent} size={58} />
                  </div>

                  {/* Bottom Metrics Grid */}
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#24262F] text-center">
                    <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                      <div className="text-[10px] text-[#6B7280]">Respon</div>
                      <div className="text-xs font-semibold text-[#F3F4F6] tabular-nums mt-0.5 truncate">
                        {branch.avgResponseText}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                      <div className="text-[10px] text-[#6B7280]">Tepat SLA</div>
                      <div className="text-xs font-semibold text-emerald-400 tabular-nums mt-0.5">
                        {branch.onTimePercent}%
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                      <div className="text-[10px] text-[#6B7280]">Tuntas</div>
                      <div className="text-xs font-semibold text-[#F3F4F6] tabular-nums mt-0.5">
                        {branch.selesai}/{branch.total}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* 4. INTERACTIVE COMPARISON BAR CHART */}
      <div className="bg-[#17181D] border border-[#252730] rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-[13px] font-semibold text-[#F3F4F6] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#3B82F6]" />
              Perbandingan Performa Seluruh Cabang
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Skor komposit (40% Kepatuhan SLA + 35% Penyelesaian + 25% Kecepatan Respons)
            </p>
          </div>

          <div className="flex items-center bg-[#111216] border border-[#24262F] rounded-lg p-0.5">
            {[
              { key: "performanceScore" as const, label: "Skor Performa" },
              { key: "onTimePercent" as const, label: "Tepat SLA %" },
              { key: "resolutionRate" as const, label: "Tuntas %" },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setChartMetric(m.key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  chartMetric === m.key
                    ? "bg-[#23252E] text-[#F3F4F6]"
                    : "text-[#6B7280] hover:text-[#D1D5DB]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isLight ? "#E5E7EB" : "#23252F"}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: "#6B7280", fontSize: 11 }}
                axisLine={{ stroke: isLight ? "#E5E7EB" : "#24262F" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "#6B7280", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: isLight ? "rgba(15,23,42,0.04)" : "rgba(255,255,255,0.03)" }}
                contentStyle={{
                  backgroundColor: isLight ? "#FFFFFF" : "#131418",
                  borderColor: isLight ? "#E2E5EC" : "#2B2E3A",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: isLight ? "#111827" : "#F3F4F6",
                }}
                formatter={(value: unknown, _name: unknown, props: { payload?: { fullName?: string; total?: number; avgResp?: string } }) => [
                  `${value}% (${props?.payload?.total ?? 0} aduan • Respon ${props?.payload?.avgResp ?? "-"})`,
                  props?.payload?.fullName || "Cabang",
                ]}
              />
              <ReferenceLine
                y={85}
                stroke="#22C55E"
                strokeDasharray="4 4"
                strokeOpacity={0.55}
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={38}>
                {chartData.map((entry, idx) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.total === 0
                        ? isLight
                          ? "#CBD5E1"
                          : "#2A2D38"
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

      {/* 5. COMPLETE LEADERBOARD TABLE WITH ANIMATED SORT & EXPANDABLE BREAKDOWN */}
      <div className="bg-[#17181D] border border-[#252730] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#24262F] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F3F4F6]">
              Papan Peringkat Lengkap ({filteredBranches.length} Cabang)
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Klik salah satu cabang untuk melihat rincian aduan, gangguan dominan, dan aktivitas login
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Cabang */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari cabang..."
                className="h-8 pl-8 pr-3 rounded-lg bg-[#111216] border border-[#252730] focus:border-[#3B82F6] text-xs text-[#F3F4F6] placeholder:text-[#6B7280] outline-none w-44"
              />
            </div>

            {/* Sort Metric */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="h-8 px-2.5 rounded-lg bg-[#111216] border border-[#252730] text-xs text-[#D1D5DB] outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key} className="bg-[#17181D]">
                  Urutkan: {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[880px]">
            {/* Grid Header (pixel-aligned with rows) */}
            <div className="grid grid-cols-[64px_minmax(190px,1.5fr)_minmax(160px,1.2fr)_110px_125px_125px_95px_136px] items-center bg-[#121317] border-b border-[#24262F] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <div className="py-3 px-4">Rank</div>
              <div className="py-3 px-3">Unit Cabang</div>
              <div className="py-3 px-3">Skor Performa</div>
              <div className="py-3 px-3 text-right">Selesai / Total</div>
              <div className="py-3 px-3 text-right">Rata-rata Respon</div>
              <div className="py-3 px-3 text-right">Rata-rata Selesai</div>
              <div className="py-3 px-3 text-right">Tepat SLA</div>
              <div className="py-3 px-4 text-right">Predikat</div>
            </div>

            <div className="divide-y divide-[#22242D]">
              {filteredBranches.map((branch) => {
                const isExpanded = expandedId === branch.id;
                const isOwn = Boolean(userCabangId && branch.id === userCabangId);
                const tone = getScoreTone(branch.performanceScore, branch.total);

                return (
                  <motion.div
                    key={branch.id}
                    layout
                    className={`transition-colors ${
                      isExpanded ? "bg-[#1C1E26]" : "hover:bg-[#1B1D24]"
                    }`}
                  >
                    <div
                      onClick={() => setExpandedId(isExpanded ? null : branch.id)}
                      className="grid grid-cols-[64px_minmax(190px,1.5fr)_minmax(160px,1.2fr)_110px_125px_125px_95px_136px] items-center cursor-pointer text-xs"
                    >
                      {/* Rank */}
                      <div className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-mono text-xs font-bold ${
                            branch.displayRank === 1
                              ? "bg-amber-500/15 text-amber-400"
                              : branch.displayRank === 2
                              ? "bg-slate-400/15 text-slate-300"
                              : branch.displayRank === 3
                              ? "bg-orange-500/15 text-orange-400"
                              : "bg-[#22242E] text-[#9CA3AF]"
                          }`}
                        >
                          #{branch.displayRank}
                        </span>
                      </div>

                      {/* Branch Name */}
                      <div className="py-3.5 px-3 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              branch.isOnline ? "bg-emerald-500" : "bg-[#4B5563]"
                            }`}
                            title={branch.isOnline ? "Operator cabang sedang online" : "Offline"}
                          />
                          <span className="font-semibold text-[#F3F4F6] truncate">
                            {branch.nama}
                          </span>
                          <span className="font-mono text-[10px] text-[#6B7280] shrink-0">
                            {branch.kode}
                          </span>
                          {isOwn && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 text-[9px] font-semibold shrink-0">
                              Anda
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#6B7280] mt-0.5 pl-4 truncate">
                          {branch.aktif > 0 ? `${branch.aktif} tiket aktif` : "Tidak ada antrean aktif"}
                          {branch.lewatSla > 0 && (
                            <span className="text-red-400 ml-1.5">• {branch.lewatSla} lewat SLA</span>
                          )}
                        </div>
                      </div>

                      {/* Performance Score Bar */}
                      <div className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-2 rounded-full bg-[#111216] overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, branch.performanceScore)}%` }}
                              transition={{ duration: 0.55, ease: "easeOut" }}
                              style={{ backgroundColor: tone.color }}
                              className="h-full rounded-full"
                            />
                          </div>
                          <span className="font-mono font-semibold text-[#F3F4F6] tabular-nums w-8 text-right">
                            {branch.performanceScore}
                          </span>
                        </div>
                      </div>

                      {/* Selesai / Total */}
                      <div className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-semibold text-emerald-400">{branch.selesai}</span>
                        <span className="text-[#6B7280]"> / {branch.total}</span>
                        <div className="text-[10px] text-[#6B7280]">{branch.resolutionRate}%</div>
                      </div>

                      {/* Avg Response */}
                      <div className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-medium text-[#E5E7EB] inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#6B7280]" />
                          {branch.avgResponseText}
                        </span>
                      </div>

                      {/* Avg Resolution */}
                      <div className="py-3.5 px-3 text-right tabular-nums text-[#9CA3AF]">
                        {branch.avgResolutionText}
                      </div>

                      {/* SLA On-Time % */}
                      <div className="py-3.5 px-3 text-right tabular-nums">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            branch.total === 0
                              ? "bg-[#23252E] text-[#9CA3AF]"
                              : branch.onTimePercent >= 85
                              ? "bg-emerald-500/12 text-emerald-400"
                              : branch.onTimePercent >= 65
                              ? "bg-amber-500/12 text-amber-400"
                              : "bg-red-500/12 text-red-400"
                          }`}
                        >
                          {branch.total > 0 ? `${branch.onTimePercent}%` : "-"}
                        </span>
                      </div>

                      {/* Predikat + Chevron */}
                      <div className="py-3.5 px-4 flex items-center justify-end gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap ${tone.badge}`}>
                          {tone.label}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#6B7280] shrink-0 transition-transform ${
                            isExpanded ? "rotate-180 text-[#F3F4F6]" : ""
                          }`}
                        />
                      </div>
                    </div>

                    {/* Expandable Detail Breakdown */}
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden border-t border-[#24262F] bg-[#121317]"
                        >
                          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280]">Aduan Baru</div>
                              <div className="text-sm font-semibold text-blue-400 tabular-nums mt-0.5">
                                {branch.baru}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280]">Dalam Penanganan</div>
                              <div className="text-sm font-semibold text-amber-400 tabular-nums mt-0.5">
                                {Math.max(0, branch.aktif - branch.baru)}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280]">Lewat SLA (&gt;24j)</div>
                              <div className="text-sm font-semibold text-red-400 tabular-nums mt-0.5">
                                {branch.lewatSla}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280] flex items-center gap-1">
                                <Flame className="w-3 h-3 text-red-400" />
                                Kasus Darurat
                              </div>
                              <div className="text-sm font-semibold text-[#F3F4F6] tabular-nums mt-0.5">
                                {branch.darurat}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280]">Gangguan Dominan</div>
                              <div className="text-xs font-semibold text-[#F3F4F6] truncate mt-1">
                                {branch.topDisturbance}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#17181D] border border-[#24262F]">
                              <div className="text-[10px] text-[#6B7280] flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                Status Login
                              </div>
                              <div className="text-xs font-medium text-[#E5E7EB] truncate mt-1">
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
