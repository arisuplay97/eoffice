"use client";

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
  { key: "last_7_days", label: "7 Hari" },
  { key: "last_30_days", label: "30 Hari" },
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

  if (loading || !trends || !channels) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 h-[310px] skeleton rounded-2xl" />
        <div className="lg:col-span-5 h-[310px] skeleton rounded-2xl" />
      </div>
    );
  }

  const totalChannels = Math.max(1, channels.total);
  const digitalCount = channels.channels
    .filter((c) => c.key !== "langsung")
    .reduce((sum, c) => sum + c.count, 0);
  const langsungCount =
    channels.channels.find((c) => c.key === "langsung")?.count ?? channels.otherChannels.langsung;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* A. Tren Pengaduan */}
      <div className="lg:col-span-7 card p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-fg">Tren Pengaduan</h3>
            <p className="text-xs text-fg-3 mt-0.5">
              Aduan masuk, tindak lanjut respons &amp; penyelesaian tiket
            </p>
          </div>

          <div className="flex items-center bg-surface-2 rounded-xl p-1">
            {PERIOD_OPTIONS.map((opt) => {
              const active =
                period === opt.key || (opt.key === "last_30_days" && period === "this_month");
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? "bg-surface text-fg shadow-card font-semibold"
                      : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {period === "custom" && (
          <div className="mb-3 flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-surface-2 text-xs">
            <Calendar className="w-4 h-4 text-fg-3" />
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
              className="h-8 rounded-lg bg-surface px-2.5 text-xs text-fg outline-none shadow-card"
            />
            <span className="text-fg-3">s/d</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomDateChange(customStart, e.target.value)}
              className="h-8 rounded-lg bg-surface px-2.5 text-xs text-fg outline-none shadow-card"
            />
          </div>
        )}

        <div className="flex-1 min-h-[205px] w-full">
          {trends.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-fg-3">
              Belum ada data pengaduan pada rentang tanggal ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={210}>
              <AreaChart data={trends} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillIncoming" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="fillResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22C55E" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#22C55E" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.05)"}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: isLight ? "#64748B" : "#8891A1", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isLight ? "#64748B" : "#8891A1", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? "#FFFFFF" : "#161920",
                    border: "none",
                    boxShadow: "0 10px 30px -10px rgba(0,0,0,0.22)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: isLight ? "#0E121B" : "#EFF1F5",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="incoming"
                  name="Aduan Masuk"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#fillIncoming)"
                  activeDot={{ r: 4, fill: "#3B82F6" }}
                />
                <Area
                  type="monotone"
                  dataKey="outgoing"
                  name="Direspons"
                  stroke="#F59E0B"
                  strokeWidth={1.75}
                  fill="none"
                  strokeDasharray="4 3"
                  activeDot={{ r: 3.5, fill: "#F59E0B" }}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Selesai"
                  stroke="#22C55E"
                  strokeWidth={2}
                  fill="url(#fillResolved)"
                  activeDot={{ r: 4, fill: "#22C55E" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-line flex flex-wrap items-center gap-5 text-xs text-fg-2">
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
            Aduan Masuk
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
            Direspons
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
            Selesai
          </span>
        </div>
      </div>

      {/* B. Distribusi Sumber Aduan */}
      <div className="lg:col-span-5 card p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-fg">Distribusi Sumber Aduan</h3>
              <p className="text-xs text-fg-3 mt-0.5">
                Proporsi saluran masuk laporan pelanggan
              </p>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-surface-2 text-fg-2">
              {channels.channels.length} Sumber
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-fg tabular">
              {channels.total.toLocaleString("id-ID")}
            </span>
            <span className="text-xs text-fg-3">total aduan</span>
          </div>

          {/* Segmented Capacity Bar */}
          <div className="mt-4">
            <div className="h-3 w-full rounded-full bg-surface-2 overflow-hidden flex gap-1 p-0.5">
              {channels.channels.map((ch, idx) => {
                const pct = (ch.count / totalChannels) * 100;
                if (pct <= 0) return null;
                return (
                  <motion.div
                    key={ch.key}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, pct)}%` }}
                    transition={{ duration: 0.55, delay: idx * 0.06 }}
                    style={{ backgroundColor: ch.color }}
                    className="h-full rounded-full"
                    title={`${ch.label}: ${ch.count}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Channel Rows */}
          <div className="mt-5 space-y-2.5">
            {channels.channels.map((ch) => {
              const pct = Math.round((ch.count / totalChannels) * 100);
              return (
                <div
                  key={ch.key}
                  className="flex items-center justify-between text-xs py-1.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ch.color }}
                    />
                    <span className="text-fg font-medium truncate">{ch.label}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular">
                    <span className="text-fg-3 text-[11px]">{pct}%</span>
                    <span className="font-semibold text-fg w-9 text-right">
                      {ch.count}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs text-fg-3">
          <span>Rasio Kanal</span>
          <span className="text-fg-2 font-semibold tabular">
            Digital {digitalCount} ({Math.round((digitalCount / totalChannels) * 100)}%) • Langsung {langsungCount}
          </span>
        </div>
      </div>
    </div>
  );
}
