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
  const w = 72;
  const h = 26;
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
        strokeWidth="2"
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
      className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular ${
        isGood ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
      }`}
    >
      {isPos ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
      {isPos ? `+${value}%` : `${value}%`}
    </span>
  );
}

export function KpiGrid({ kpis, loading }: KpiGridProps) {
  if (loading || !kpis) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[118px] skeleton rounded-2xl" />
        ))}
      </div>
    );
  }

  const cardMotion = (idx: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.24, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] as const },
  });

  const filledBars = Math.max(1, Math.min(5, Math.round(kpis.customerSatisfaction.percent / 20)));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {/* 1. Total Aduan */}
      <motion.div
        {...cardMotion(0)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Total Aduan</span>
          <span className="w-8 h-8 rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <div className="text-[28px] font-bold tracking-tight text-fg tabular leading-none">
              {kpis.totalConversations.value.toLocaleString("id-ID")}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <DeltaPill value={kpis.totalConversations.delta} />
              <span className="text-xs text-fg-3">vs periode lalu</span>
            </div>
          </div>
          <MiniSparkline data={kpis.totalConversations.sparkline} color="#3B82F6" />
        </div>
      </motion.div>

      {/* 2. Aduan Aktif */}
      <motion.div
        {...cardMotion(1)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Aduan Aktif</span>
          <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <MessageSquareDot className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <div className="text-[28px] font-bold tracking-tight text-fg tabular leading-none">
              {kpis.openConversations.value.toLocaleString("id-ID")}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <DeltaPill value={kpis.openConversations.delta} invertGood />
              <span className="text-xs text-fg-3">sedang ditangani</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-2 text-[11px] font-semibold text-fg-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            Aktif
          </span>
        </div>
      </motion.div>

      {/* 3. Menunggu Respons */}
      <motion.div
        {...cardMotion(2)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Menunggu Respons</span>
          <span className="w-8 h-8 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Hourglass className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3">
          <div className="text-[28px] font-bold tracking-tight text-fg tabular leading-none">
            {kpis.waitingForResponse.value.toLocaleString("id-ID")}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span
              className={
                kpis.waitingForResponse.overdueCount > 0
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : "text-fg-3"
              }
            >
              {kpis.waitingForResponse.overdueCount} lewat SLA
            </span>
            <span className="text-fg-3">•</span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              {kpis.waitingForResponse.nearSlaCount} mendekati SLA
            </span>
          </div>
        </div>
      </motion.div>

      {/* 4. Aduan Selesai */}
      <motion.div
        {...cardMotion(3)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Aduan Selesai</span>
          <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] font-bold tracking-tight text-fg tabular leading-none">
              {kpis.resolvedConversations.value.toLocaleString("id-ID")}
            </span>
            <DeltaPill value={kpis.resolvedConversations.delta} />
          </div>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="flex-1 h-2 rounded-full bg-surface-2 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, kpis.resolvedConversations.resolutionRate)}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="h-full rounded-full bg-emerald-500"
              />
            </div>
            <span className="text-xs font-semibold text-fg-2 tabular">
              {kpis.resolvedConversations.resolutionRate}%
            </span>
          </div>
        </div>
      </motion.div>

      {/* 5. Rata-rata Waktu Respons */}
      <motion.div
        {...cardMotion(4)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Rata-rata Waktu Respons</span>
          <span className="w-8 h-8 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3">
          <div className="text-2xl sm:text-[26px] font-bold tracking-tight text-fg tabular leading-none truncate">
            {kpis.avgResponseTime.label}
          </div>
          <div className="mt-2 text-xs text-fg-3 flex items-center gap-1.5">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular">
              {kpis.avgResponseTime.onTimePercent}% tepat SLA
            </span>
            <span>(target {kpis.avgResponseTime.targetHours} jam)</span>
          </div>
        </div>
      </motion.div>

      {/* 6. Kepuasan Pelanggan */}
      <motion.div
        {...cardMotion(5)}
        className="card-interactive p-5 flex flex-col justify-between min-h-[118px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-fg-2">Kepuasan Pelanggan</span>
          <span className="w-8 h-8 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <div className="text-[28px] font-bold tracking-tight text-fg tabular leading-none">
              {kpis.customerSatisfaction.percent}%
            </div>
            <div className="mt-2 text-xs text-fg-3">
              {kpis.customerSatisfaction.ratedCount > 0
                ? `${kpis.customerSatisfaction.ratedCount} ulasan pelanggan`
                : "Skor kepatuhan SLA"}
            </div>
          </div>
          <div className="flex items-end gap-1 pb-0.5">
            {[1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                style={{ height: `${8 + bar * 3.5}px` }}
                className={`w-1.5 rounded-full transition-colors ${
                  bar <= filledBars ? "bg-emerald-500" : "bg-surface-3"
                }`}
              />
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
