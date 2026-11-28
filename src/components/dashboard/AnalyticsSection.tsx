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
  { key: "today", label: "Today" },
  { key: "last_7_days", label: "7D" },
  { key: "last_30_days", label: "30D" },
  { key: "all", label: "All" },
  { key: "custom", label: "Custom" },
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 h-[290px] rounded-lg border border-[#24262F] skeleton-dark" />
        <div className="lg:col-span-5 h-[290px] rounded-lg border border-[#24262F] skeleton-dark" />
      </div>
    );
  }

  const totalChannels = Math.max(1, channels.total);
  const trackedSum = channels.channels.reduce((sum, c) => sum + c.count, 0);
  const otherTotal = channels.otherChannels.callCenter + channels.otherChannels.langsung;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* A. Conversation Trends */}
      <div className="lg:col-span-7 bg-[#17181D] border border-[#252730] rounded-lg p-4 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-[13px] font-semibold text-[#F3F4F6]">Conversation Trends</h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Incoming messages, outgoing replies &amp; resolved conversations
            </p>
          </div>

          {/* Date Filter Pills */}
          <div className="flex items-center bg-[#111216] border border-[#24262F] rounded-md p-0.5">
            {PERIOD_OPTIONS.map((opt) => {
              const active =
                period === opt.key || (opt.key === "last_30_days" && period === "this_month");
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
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

        {/* Custom Date Range Inline Inputs */}
        {period === "custom" && (
          <div className="mb-3 flex flex-wrap items-center gap-2 p-2 rounded-md bg-[#111216] border border-[#24262F] text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#6B7280]" />
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
              className="bg-[#17181D] border border-[#2B2E3A] rounded px-2 py-1 text-[11px] text-[#F3F4F6] outline-none focus:border-[#3B82F6]"
            />
            <span className="text-[#6B7280]">s/d</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomDateChange(customStart, e.target.value)}
              className="bg-[#17181D] border border-[#2B2E3A] rounded px-2 py-1 text-[11px] text-[#F3F4F6] outline-none focus:border-[#3B82F6]"
            />
          </div>
        )}

        {/* Chart Area */}
        <div className="flex-1 min-h-[195px] w-full">
          {trends.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
              Belum ada data percakapan pada rentang tanggal ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={205}>
              <AreaChart data={trends} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillIncoming" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="fillResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22C55E" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#22C55E" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isLight ? "#E5E7EB" : "#23252F"}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#6B7280", fontSize: 10 }}
                  axisLine={{ stroke: isLight ? "#E5E7EB" : "#24262F" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#6B7280", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? "#FFFFFF" : "#131418",
                    borderColor: isLight ? "#E2E5EC" : "#2B2E3A",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: isLight ? "#111827" : "#F3F4F6",
                  }}
                  labelStyle={{
                    color: isLight ? "#4B5563" : "#9CA3AF",
                    marginBottom: "4px",
                    fontSize: "11px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="incoming"
                  name="Incoming"
                  stroke="#3B82F6"
                  strokeWidth={1.8}
                  fill="url(#fillIncoming)"
                  activeDot={{ r: 4, fill: "#3B82F6" }}
                />
                <Area
                  type="monotone"
                  dataKey="outgoing"
                  name="Outgoing"
                  stroke="#F59E0B"
                  strokeWidth={1.6}
                  fill="none"
                  strokeDasharray="4 3"
                  activeDot={{ r: 3.5, fill: "#F59E0B" }}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Resolved"
                  stroke="#22C55E"
                  strokeWidth={1.8}
                  fill="url(#fillResolved)"
                  activeDot={{ r: 4, fill: "#22C55E" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Crisp Flat Legend */}
        <div className="mt-2 pt-2.5 border-t border-[#24262F] flex flex-wrap items-center gap-4 text-[11px] text-[#9CA3AF]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
            Incoming
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Outgoing
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            Resolved
          </span>
        </div>
      </div>

      {/* B. Channel Distribution (Tessera Cycle Capacity visual craft) */}
      <div className="lg:col-span-5 bg-[#17181D] border border-[#252730] rounded-lg p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#F3F4F6]">Channel Distribution</h3>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                Omnichannel customer intake breakdown
              </p>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#1E2027] border border-[#2A2D38] text-[#9CA3AF]">
              4 Channels
            </span>
          </div>

          {/* Large Hero Metric (echoing Tessera "240h Team capacity") */}
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums">
              {channels.total.toLocaleString("id-ID")}
            </span>
            <span className="text-xs text-[#6B7280]">total interactions</span>
          </div>

          {/* Tessera Segmented Capacity Bar with Diagonal Hatch Unfilled Track */}
          <div className="mt-4">
            <div className="h-3 w-full rounded-full bg-[#111216] border border-[#252730] tessera-hatch-dense overflow-hidden flex gap-0.5 p-0.5">
              {channels.channels.map((ch, idx) => {
                const pct = (ch.count / totalChannels) * 100;
                if (pct <= 0) return null;
                return (
                  <motion.div
                    key={ch.key}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(3, pct)}%` }}
                    transition={{ duration: 0.55, delay: idx * 0.06 }}
                    style={{ backgroundColor: ch.color }}
                    className="h-full rounded-full"
                    title={`${ch.label}: ${ch.count}`}
                  />
                );
              })}
              {otherTotal > 0 && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(otherTotal / totalChannels) * 100}%` }}
                  transition={{ duration: 0.55, delay: 0.25 }}
                  className="h-full rounded-full bg-[#4B5563]"
                  title={`Call Center & Loket: ${otherTotal}`}
                />
              )}
            </div>
          </div>

          {/* Channel Rows */}
          <div className="mt-4 space-y-2.5">
            {channels.channels.map((ch) => {
              const pct = Math.round((ch.count / totalChannels) * 100);
              return (
                <div
                  key={ch.key}
                  className="flex items-center justify-between text-xs py-1 border-b border-[#22242D] last:border-b-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: ch.color }}
                    />
                    <span className="text-[#D1D5DB] truncate">{ch.label}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span className="text-[#6B7280] text-[11px]">{pct}%</span>
                    <span className="font-medium text-[#F3F4F6] w-9 text-right">
                      {ch.count}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Subtle Footer for Call Center / Walk-in */}
        <div className="mt-3 pt-2.5 border-t border-[#24262F] flex items-center justify-between text-[11px] text-[#6B7280]">
          <span>Call Center &amp; Walk-in</span>
          <span className="text-[#9CA3AF] font-medium tabular-nums">
            {otherTotal} ({Math.round((otherTotal / totalChannels) * 100)}%) • Digital {trackedSum}
          </span>
        </div>
      </div>
    </div>
  );
}
