"use client";

import { motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Hourglass,
  Layers,
  Sparkles,
} from "lucide-react";
import { AnimatedNumber } from "@/components/ui/Controls";
import type { DashboardPayload } from "./types";

interface KpiGridProps {
  kpis?: DashboardPayload["kpis"];
  loading?: boolean;
}

function GlowSparkline({ data, color }: { data: number[]; color: string }) {
  const safe = data.length >= 2 ? data : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(...safe, 1);
  const w = 48;
  const h = 20;
  const points = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * w;
      const y = h - 2 - (v / max) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="min-w-0 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
        style={{ filter: `drop-shadow(0 0 5px ${color}66)` }}
      />
    </svg>
  );
}

function DeltaMicro({ metric }: { metric: DashboardPayload["kpis"]["totalConversations"] }) {
  const { delta, previous } = metric;
  if (previous == null || delta == null || delta === 0) {
    return (
      <span className="text-[10px] text-fg-3 tabular">
        {previous == null ? "Semua periode" : `Sebelumnya ${previous.toLocaleString("id-ID")}`}
      </span>
    );
  }
  const up = delta > 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] text-fg-3 tabular"
      title={`Periode sebelumnya: ${previous.toLocaleString("id-ID")}`}
    >
      <span className={`inline-flex items-center gap-0.5 font-medium ${up ? "text-emerald-500" : "text-amber-500"}`}>
        <Arrow className="w-3 h-3" />
        {up ? "+" : ""}{delta.toLocaleString("id-ID")}%
      </span>
      <span>dari {previous.toLocaleString("id-ID")}</span>
    </span>
  );
}

export function KpiGrid({ kpis, loading }: KpiGridProps) {
  if (loading || !kpis) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-[92px] skeleton rounded-xl" />
        ))}
      </div>
    );
  }

  const cardMotion = (idx: number) => ({
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.22, delay: idx * 0.035, ease: [0.16, 1, 0.3, 1] as const },
  });

  const filledBars = Math.max(1, Math.min(5, Math.round(kpis.customerSatisfaction.percent / 20)));

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
      {/* 1. Total Aduan */}
      <motion.div
        {...cardMotion(0)}
        className="card-interactive relative overflow-hidden p-3.5 flex flex-col justify-between min-h-[92px]"
      >
        <div
          className="pointer-events-none absolute -top-9 -right-9 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
          style={{ background: "#38BDF8" }}
        />
        <div className="relative flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium text-fg-2 truncate">Total Aduan</span>
          <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        </div>
        <div className="relative mt-2 flex items-end justify-between gap-1.5">
          <div className="shrink-0">
            <div className="text-[22px] xl:text-[24px] font-semibold tracking-tight text-fg leading-none">
              <AnimatedNumber value={kpis.totalConversations.value} />
            </div>
            <div className="mt-1.5 flex items-center">
              <DeltaMicro metric={kpis.totalConversations} />
            </div>
          </div>
          <GlowSparkline data={kpis.totalConversations.sparkline} color="#F97316" />
        </div>
      </motion.div>

      {/* 2. Menunggu Respons */}
      <motion.div
        {...cardMotion(1)}
        className="card-interactive relative overflow-hidden p-3.5 flex flex-col justify-between min-h-[92px]"
      >
        <div
          className="pointer-events-none absolute -top-9 -right-9 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
          style={{ background: "#F43F5E" }}
        />
        <div className="relative flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium text-fg-2 truncate">Menunggu Respons</span>
          <Hourglass className="w-3.5 h-3.5 text-rose-400 shrink-0" />
        </div>
        <div className="relative mt-2">
          <div className="text-[22px] xl:text-[24px] font-semibold tracking-tight text-fg leading-none">
            <AnimatedNumber value={kpis.waitingForResponse.value} />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] tabular truncate">
            <span
              className={
                kpis.waitingForResponse.overdueCount > 0
                  ? "text-rose-400 font-medium"
                  : "text-fg-3"
              }
            >
              {kpis.waitingForResponse.overdueCount} lewat SLA
            </span>
            <span className="text-fg-3/50">•</span>
            <span className="text-amber-400 font-medium">
              {kpis.waitingForResponse.nearSlaCount} dekat
            </span>
          </div>
        </div>
      </motion.div>

      {/* 3. Aduan Selesai */}
      <motion.div
        {...cardMotion(2)}
        className="card-interactive relative overflow-hidden p-3.5 flex flex-col justify-between min-h-[92px]"
      >
        <div
          className="pointer-events-none absolute -top-9 -right-9 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
          style={{ background: "#10B981" }}
        />
        <div className="relative flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium text-fg-2 truncate">Aduan Selesai</span>
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        </div>
        <div className="relative mt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
            <span
              className="text-[22px] xl:text-[24px] font-semibold tracking-tight text-fg leading-none"
              title="Semua aduan yang selesai pada periode ini, termasuk aduan dari periode sebelumnya"
            >
              <AnimatedNumber value={kpis.resolvedConversations.value} />
            </span>
            <DeltaMicro metric={kpis.resolvedConversations} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-surface-2 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, kpis.resolvedConversations.resolutionRate)}%` }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-emerald-500"
              />
            </div>
            <span
              className="text-[10px] font-medium text-fg-2 tabular"
              title="Bagian tiket yang masuk pada rentang ini dan sudah tuntas"
            >
              {kpis.totalConversations.value > 0
                ? `${kpis.resolvedConversations.resolvedFromIncoming} dari ${kpis.totalConversations.value} tuntas`
                : "Tidak ada aduan masuk"}
            </span>
          </div>
        </div>
      </motion.div>

      {/* 4. Rata-rata Respons */}
      <motion.div
        {...cardMotion(3)}
        className="card-interactive relative overflow-hidden p-3.5 flex flex-col justify-between min-h-[92px]"
      >
        <div
          className="pointer-events-none absolute -top-9 -right-9 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
          style={{ background: "#6366F1" }}
        />
        <div className="relative flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium text-fg-2 truncate">Rata-rata Respons</span>
          <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
        </div>
        <div className="relative mt-2">
          <div className="text-[20px] xl:text-[22px] font-semibold tracking-tight text-fg tabular leading-none truncate">
            {kpis.avgResponseTime.label}
          </div>
          <div className="mt-1.5 text-[10px] text-fg-3 flex items-center gap-1 tabular truncate">
            <span className="text-emerald-400 font-medium">
              {kpis.avgResponseTime.onTimePercent}% tepat SLA
            </span>
            <span>({kpis.avgResponseTime.targetHours}j)</span>
          </div>
        </div>
      </motion.div>

      {/* 5. Indeks Layanan */}
      <motion.div
        {...cardMotion(4)}
        className="card-interactive relative overflow-hidden p-3.5 flex flex-col justify-between min-h-[92px] col-span-2 sm:col-span-1"
      >
        <div
          className="pointer-events-none absolute -top-9 -right-9 w-24 h-24 rounded-full opacity-[0.12] dark:opacity-[0.18] blur-2xl"
          style={{ background: "#A855F7" }}
        />
        <div className="relative flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-medium text-fg-2 truncate">Indeks Layanan</span>
          <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
        </div>
        <div className="relative mt-2 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[22px] xl:text-[24px] font-semibold tracking-tight text-fg leading-none">
              <AnimatedNumber value={kpis.customerSatisfaction.percent} suffix="%" />
            </div>
            <div className="mt-1.5 text-[10px] text-fg-3 truncate">
              {kpis.customerSatisfaction.ratedCount > 0
                ? `${kpis.customerSatisfaction.ratedCount} ulasan`
                : "Kepatuhan SLA"}
            </div>
          </div>
          <div className="flex items-end gap-[3px] pb-0.5 shrink-0">
            {[1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                style={{ height: `${6 + bar * 3}px` }}
                className={`w-1 rounded-full transition-colors ${
                  bar <= filledBars ? "bg-violet-400" : "bg-surface-3"
                }`}
              />
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
