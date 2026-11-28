"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calendar } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { AnimatedNumber } from "@/components/ui/Controls";
import type { DashboardPayload } from "./types";

interface AnalyticsSectionProps {
  trends?: DashboardPayload["conversationTrends"];
  channels?: DashboardPayload["channelDistribution"];
  period: string;
  onPeriodChange: (period: string) => void;
  customStart: string;
  customEnd: string;
  onCustomDateChange: (start: string, end: string) => void;
  loading?: boolean;
}

const PERIOD_OPTIONS = [
  { key: "today", label: "Hari Ini" },
  { key: "last_7_days", label: "7H" },
  { key: "last_30_days", label: "30H" },
  { key: "all", label: "Semua" },
  { key: "custom", label: "Kustom" },
];

export function AnalyticsSection({
  trends,
  channels,
  period,
  onPeriodChange,
  customStart,
  customEnd,
  onCustomDateChange,
  loading,
}: AnalyticsSectionProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  // Interactive Time-Window Scrubber
  const [windowStart, setWindowStart] = useState(0);
  const [windowEnd, setWindowEnd] = useState(100);

  const safeTrends = useMemo(() => trends || [], [trends]);

  useEffect(() => {
    setWindowStart(0);
    setWindowEnd(Math.max(0, safeTrends.length - 1));
  }, [safeTrends.length, period]);

  const slicedTrends = useMemo(() => {
    if (safeTrends.length <= 2) return safeTrends;
    const s = Math.max(0, Math.min(windowStart, safeTrends.length - 2));
    const e = Math.max(s + 1, Math.min(windowEnd, safeTrends.length - 1));
    return safeTrends.slice(s, e + 1);
  }, [safeTrends, windowStart, windowEnd]);

  const windowStats = useMemo(() => {
    const incoming = slicedTrends.reduce((sum, t) => sum + (t.incoming || 0), 0);
    const outgoing = slicedTrends.reduce((sum, t) => sum + (t.outgoing || 0), 0);
    const resolved = slicedTrends.reduce((sum, t) => sum + (t.resolved || 0), 0);
    return { incoming, outgoing, resolved };
  }, [slicedTrends]);

  if (loading || !trends || !channels) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-7 h-[330px] skeleton rounded-xl" />
        <div className="lg:col-span-5 h-[330px] skeleton rounded-xl" />
      </div>
    );
  }

  const totalChannels = Math.max(1, channels.total);
  const digitalCount = channels.channels
    .filter((c) => c.key !== "langsung")
    .reduce((sum, c) => sum + c.count, 0);
  const digitalPct = Math.round((digitalCount / totalChannels) * 100);

  // True Multi-Segment Donut Arcs — each channel renders in ITS EXACT matching color!
  const gaugeSize = 148;
  const strokeW = 11;
  const radius = (gaugeSize - strokeW) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeSegments = channels.channels.filter((c) => c.count > 0);
  const gapPx = activeSegments.length > 1 ? 5 : 0;
  let cumulativeLen = 0;
  const donutSegments = activeSegments.map((ch) => {
    const rawLen = (ch.count / totalChannels) * circumference;
    const segLen = Math.max(4, rawLen - gapPx);
    const offset = -cumulativeLen;
    cumulativeLen += rawLen;
    return {
      key: ch.key,
      label: ch.label,
      color: ch.color,
      count: ch.count,
      segLen,
      offset,
    };
  });

  const dominantChannel = [...activeSegments].sort((a, b) => b.count - a.count)[0] || null;
  const canScrub = safeTrends.length >= 4;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
      {/* A. Tren Pengaduan — Glowing Line Chart + Interactive Window Scrubber */}
      <div className="lg:col-span-7 card p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <div className="text-[11px] font-medium text-fg-3 uppercase tracking-wider">
              Volume Pengaduan
            </div>
            <div className="mt-1 flex items-baseline gap-3 flex-wrap">
              <span className="text-[28px] font-semibold tracking-tight text-fg leading-none">
                <AnimatedNumber value={windowStats.incoming} />
              </span>
              <div className="flex items-center gap-3 text-[11px] tabular">
                <span className="inline-flex items-center gap-1.5 text-fg-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  Masuk <strong className="text-fg font-semibold">{windowStats.incoming}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-fg-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Selesai <strong className="text-fg font-semibold">{windowStats.resolved}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Spring-Animated Segmented Period Control */}
          <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5">
            {PERIOD_OPTIONS.map((opt) => {
              const active =
                period === opt.key || (opt.key === "last_30_days" && period === "this_month");
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  className={`relative px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    active ? "text-fg" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="analytics-period-pill"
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

        {period === "custom" && (
          <div className="mb-3 flex flex-wrap items-center gap-2 p-2 rounded-lg bg-surface-2/70 border border-line text-xs">
            <Calendar className="w-3.5 h-3.5 text-fg-3" />
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
              className="field h-7 w-auto px-2 text-xs"
            />
            <span className="text-fg-3">s/d</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomDateChange(customStart, e.target.value)}
              className="field h-7 w-auto px-2 text-xs"
            />
          </div>
        )}

        <div className="flex-1 min-h-[205px] w-full">
          {slicedTrends.length === 0 ? (
            <div className="h-[205px] flex items-center justify-center text-xs text-fg-3">
              Belum ada data pengaduan pada rentang tanggal ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={205}>
              <AreaChart data={slicedTrends} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="glowIncomingFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F97316" stopOpacity={isLight ? 0.16 : 0.24} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="glowResolvedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={isLight ? 0.12 : 0.16} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <filter id="lineGlowOrange" x="-10%" y="-20%" width="120%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid
                  strokeDasharray="2 4"
                  stroke={isLight ? "rgba(12,12,15,0.06)" : "rgba(255,255,255,0.055)"}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#71717A", fontSize: 10.5 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#71717A", fontSize: 10.5 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{
                    stroke: isLight ? "rgba(12,12,15,0.18)" : "rgba(255,255,255,0.18)",
                    strokeWidth: 1,
                    strokeDasharray: "3 3",
                  }}
                  contentStyle={{
                    backgroundColor: isLight ? "rgba(255,255,255,0.96)" : "rgba(16,16,20,0.95)",
                    border: isLight
                      ? "1px solid rgba(12,12,15,0.1)"
                      : "1px solid rgba(255,255,255,0.1)",
                    boxShadow: "0 14px 36px -10px rgba(0,0,0,0.45)",
                    borderRadius: "10px",
                    fontSize: "11.5px",
                    color: isLight ? "#0C0C0F" : "#F4F4F6",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="incoming"
                  name="Aduan Masuk"
                  stroke="#F97316"
                  strokeWidth={2}
                  fill="url(#glowIncomingFill)"
                  filter={isLight ? undefined : "url(#lineGlowOrange)"}
                  activeDot={{
                    r: 4,
                    fill: "#F97316",
                    stroke: isLight ? "#fff" : "#101014",
                    strokeWidth: 2,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="outgoing"
                  name="Direspons"
                  stroke={isLight ? "#64748B" : "#94A3B8"}
                  strokeWidth={1.35}
                  fill="none"
                  strokeDasharray="3 3"
                  activeDot={{ r: 3, fill: "#94A3B8" }}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Selesai"
                  stroke="#10B981"
                  strokeWidth={1.75}
                  fill="url(#glowResolvedFill)"
                  activeDot={{
                    r: 3.5,
                    fill: "#10B981",
                    stroke: isLight ? "#fff" : "#101014",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Interactive Time-Range Scrubber */}
        {canScrub ? (
          <div className="mt-3 pt-3 border-t border-line flex items-center gap-3">
            <span className="text-[10.5px] font-mono text-fg-3 shrink-0 tabular">
              {slicedTrends[0]?.label}
            </span>
            <div className="relative flex-1 h-5 flex items-center">
              <div className="w-full h-1 rounded-full bg-surface-2 overflow-hidden relative">
                <div
                  className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-orange-500/80 to-sky-400/80"
                  style={{
                    left: `${(windowStart / Math.max(1, safeTrends.length - 1)) * 100}%`,
                    right: `${
                      100 - (windowEnd / Math.max(1, safeTrends.length - 1)) * 100
                    }%`,
                  }}
                />
              </div>
              <input
                type="range"
                aria-label="Awal rentang grafik"
                min={0}
                max={Math.max(0, windowEnd - 1)}
                value={windowStart}
                onChange={(e) => setWindowStart(Number(e.target.value))}
                className="absolute inset-0 w-full opacity-0 cursor-ew-resize z-10"
              />
            </div>
            <span className="text-[10.5px] font-mono text-fg-3 shrink-0 tabular">
              {slicedTrends[slicedTrends.length - 1]?.label}
            </span>
            {windowStart > 0 && (
              <button
                type="button"
                onClick={() => {
                  setWindowStart(0);
                  setWindowEnd(safeTrends.length - 1);
                }}
                className="text-[10.5px] font-medium text-fg-2 hover:text-fg shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-between text-[11px] text-fg-3">
            <span>Direspons: {windowStats.outgoing} tiket</span>
            <span>Grafik sinkron otomatis</span>
          </div>
        )}
      </div>

      {/* B. Distribusi Saluran — True Color-Matched Multi-Segment Donut Gauge */}
      <div className="lg:col-span-5 card p-5 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-fg">Distribusi Saluran</h3>
            <p className="text-[11px] text-fg-3 mt-0.5">Proporsi kanal masuk digital &amp; loket</p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-line text-[10.5px] font-medium text-fg-2 tabular">
            {digitalPct}% Digital
          </span>
        </div>

        {/* True Proportional Multi-Segment Radial Donut */}
        <div className="my-2.5 flex items-center justify-center">
          <div
            className="relative flex items-center justify-center"
            style={{ width: gaugeSize, height: gaugeSize }}
          >
            <svg width={gaugeSize} height={gaugeSize} className="-rotate-90 overflow-visible">
              {/* Background Track */}
              <circle
                cx={gaugeSize / 2}
                cy={gaugeSize / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                className="text-surface-2"
                strokeWidth={strokeW}
              />

              {/* Exact Color-Matched Proportional Arcs per Channel */}
              {donutSegments.map((seg, i) => {
                const isDominant = dominantChannel && seg.key === dominantChannel.key;
                return (
                  <motion.circle
                    key={seg.key}
                    cx={gaugeSize / 2}
                    cy={gaugeSize / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeDasharray={`${seg.segLen} ${circumference}`}
                    initial={{ strokeDashoffset: seg.offset + seg.segLen, opacity: 0 }}
                    animate={{ strokeDashoffset: seg.offset, opacity: 1 }}
                    transition={{
                      duration: 0.75,
                      delay: i * 0.08,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={
                      !isLight && isDominant
                        ? { filter: `drop-shadow(0 0 8px ${seg.color}66)` }
                        : undefined
                    }
                  />
                );
              })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="text-[26px] font-semibold tracking-tight text-fg leading-none">
                <AnimatedNumber value={channels.total} />
              </div>
              <div className="text-[10.5px] text-fg-3 mt-1">Total Aduan</div>
            </div>
          </div>
        </div>

        {/* Exact Color-Matched Channel Legend Rows */}
        <div className="divide-y divide-[color:var(--c-line)] border-t border-line">
          {channels.channels.map((ch) => {
            const pct = Math.round((ch.count / totalChannels) * 100);
            return (
              <div key={ch.key} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ch.color }}
                  />
                  <span className="text-fg-2 font-medium truncate">{ch.label}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 tabular">
                  <span className="text-[11px] text-fg-3 w-8 text-right">{pct}%</span>
                  <span className="font-semibold text-fg w-8 text-right">{ch.count}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
