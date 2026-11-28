"use client";

import { motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Hourglass,
  MessageSquare,
  MessageSquareDot,
  Sparkles,
} from "lucide-react";
import type { DashboardPayload } from "./types";

interface KpiGridProps {
  kpis?: DashboardPayload["kpis"];
  loading?: boolean;
}

function MiniSparkline({ data, color }: { data: number[]; color: string }) {
  const safe = data.length >= 2 ? data : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(...safe, 1);
  const w = 68;
  const h = 24;
  const points = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * w;
      const y = h - 3 - (v / max) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function DeltaPill({ value, invertGood = false }: { value: number; invertGood?: boolean }) {
  const isPos = value >= 0;
  const isGood = invertGood ? !isPos : isPos;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums ${
        isGood ? "text-emerald-400" : "text-amber-400"
      }`}
    >
      {isPos ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {isPos ? `+${value}%` : `${value}%`}
    </span>
  );
}

export function KpiGrid({ kpis, loading }: KpiGridProps) {
  if (loading || !kpis) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[104px] rounded-lg border border-[#24262F] skeleton-dark"
          />
        ))}
      </div>
    );
  }

  const cardMotion = (idx: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.24, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] as const },
  });

  // 5-segment CSAT quality bars
  const filledBars = Math.max(1, Math.min(5, Math.round(kpis.customerSatisfaction.percent / 20)));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {/* Card 1: Total Conversations (with mini sparkline) */}
      <motion.div
        {...cardMotion(0)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Total Conversations</span>
          <span className="w-6 h-6 rounded-md bg-blue-500/10 text-blue-400 flex items-center justify-center">
            <MessageSquare className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <div className="text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none">
              {kpis.totalConversations.value.toLocaleString("id-ID")}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <DeltaPill value={kpis.totalConversations.delta} />
              <span className="text-[11px] text-[#6B7280]">vs previous period</span>
            </div>
          </div>
          <MiniSparkline data={kpis.totalConversations.sparkline} color="#3B82F6" />
        </div>
      </motion.div>

      {/* Card 2: Open Conversations (active indicator + delta) */}
      <motion.div
        {...cardMotion(1)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Open Conversations</span>
          <span className="w-6 h-6 rounded-md bg-amber-500/10 text-amber-400 flex items-center justify-center">
            <MessageSquareDot className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <div className="text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none">
              {kpis.openConversations.value.toLocaleString("id-ID")}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <DeltaPill value={kpis.openConversations.delta} invertGood />
              <span className="text-[11px] text-[#6B7280]">active threads</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1E2027] border border-[#2A2D38] text-[10px] font-medium text-[#D1D5DB]">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Active
          </span>
        </div>
      </motion.div>

      {/* Card 3: Waiting for Response (urgency breakdown pills) */}
      <motion.div
        {...cardMotion(2)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Waiting for Response</span>
          <span className="w-6 h-6 rounded-md bg-red-500/10 text-red-400 flex items-center justify-center">
            <Hourglass className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <div className="text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none">
              {kpis.waitingForResponse.value.toLocaleString("id-ID")}
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[11px]">
              <span className={kpis.waitingForResponse.overdueCount > 0 ? "text-red-400 font-medium" : "text-[#6B7280]"}>
                {kpis.waitingForResponse.overdueCount} overdue SLA
              </span>
              <span className="text-[#343746]">•</span>
              <span className="text-amber-400">
                {kpis.waitingForResponse.nearSlaCount} at risk
              </span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Card 4: Resolved Conversations (with resolution progress bar) */}
      <motion.div
        {...cardMotion(3)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Resolved Conversations</span>
          <span className="w-6 h-6 rounded-md bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none">
              {kpis.resolvedConversations.value.toLocaleString("id-ID")}
            </span>
            <DeltaPill value={kpis.resolvedConversations.delta} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-[#24262F] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, kpis.resolvedConversations.resolutionRate)}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="h-full rounded-full bg-emerald-500"
              />
            </div>
            <span className="text-[11px] font-medium text-[#9CA3AF] tabular-nums">
              {kpis.resolvedConversations.resolutionRate}%
            </span>
          </div>
        </div>
      </motion.div>

      {/* Card 5: Average Response Time (with SLA target benchmark) */}
      <motion.div
        {...cardMotion(4)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Average Response Time</span>
          <span className="w-6 h-6 rounded-md bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
            <Clock className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none truncate">
              {kpis.avgResponseTime.label}
            </div>
            <div className="mt-1.5 text-[11px] text-[#6B7280] flex items-center gap-1.5">
              <span className="text-emerald-400 font-medium tabular-nums">
                {kpis.avgResponseTime.onTimePercent}% within SLA
              </span>
              <span>({kpis.avgResponseTime.targetHours}h target)</span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Card 6: Customer Satisfaction (segmented 5-step quality bar) */}
      <motion.div
        {...cardMotion(5)}
        className="bg-[#17181D] border border-[#252730] hover:border-[#343746] rounded-lg p-3.5 transition-colors flex flex-col justify-between min-h-[104px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#9CA3AF]">Customer Satisfaction</span>
          <span className="w-6 h-6 rounded-md bg-violet-500/10 text-violet-400 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <div className="text-2xl font-semibold tracking-tight text-[#F3F4F6] tabular-nums leading-none">
              {kpis.customerSatisfaction.percent}%
            </div>
            <div className="mt-1.5 text-[11px] text-[#6B7280]">
              {kpis.customerSatisfaction.ratedCount > 0
                ? `${kpis.customerSatisfaction.ratedCount} customer ratings`
                : "SLA compliance score"}
            </div>
          </div>
          <div className="flex items-end gap-1 pb-0.5">
            {[1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                style={{ height: `${8 + bar * 3}px` }}
                className={`w-1.5 rounded-sm transition-colors ${
                  bar <= filledBars ? "bg-emerald-500" : "bg-[#262833]"
                }`}
              />
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
