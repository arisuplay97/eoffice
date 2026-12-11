"use client";

import { motion } from "framer-motion";
import type { DashboardPayload } from "./types";

interface WorkloadSectionProps {
  workload?: DashboardPayload["workload"];
  loading?: boolean;
  onSelectStatusFilter?: (statusKey: string) => void;
}

function RingBadge({ count, color, percent }: { count: number; color: string; percent: number }) {
  const r = 12.5;
  const circ = 2 * Math.PI * r;
  const dash = circ - (Math.min(100, Math.max(8, percent)) / 100) * circ;

  return (
    <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
      <svg width="32" height="32" className="-rotate-90">
        <circle
          cx="16"
          cy="16"
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-surface-3"
          strokeWidth="2.2"
        />
        <motion.circle
          cx="16"
          cy="16"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: dash }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[10px] font-semibold text-fg tabular">
        {count}
      </span>
    </div>
  );
}

export function WorkloadSection({
  workload,
  loading,
  onSelectStatusFilter,
}: WorkloadSectionProps) {
  if (loading || !workload) {
    return <div className="h-[88px] skeleton rounded-xl" />;
  }

  const openItems = workload.new + workload.inProgress + workload.pending;

  const items = [
    { key: "BARU", label: "Baru", count: workload.new, color: "#38BDF8", sub: "Belum direspons" },
    {
      key: "NOT_ASSIGNED",
      label: "Tanpa Petugas",
      count: workload.notAssigned,
      color: "#F97316",
      sub: `Dari ${openItems} tiket terbuka`,
    },
    { key: "ASSIGNED", label: "Ditugaskan", count: workload.assigned, color: "#A855F7", sub: "Teknisi siap" },
    { key: "IN_PROGRESS", label: "Dikerjakan", count: workload.inProgress, color: "#3B82F6", sub: "Dalam proses" },
    { key: "PENDING", label: "Kendala", count: workload.pending, color: "#F59E0B", sub: "Tertunda" },
    { key: "SELESAI", label: "Selesai", count: workload.resolved, color: "#10B981", sub: "Tuntas" },
  ];

  const totalForRatio = Math.max(
    1,
    workload.new + workload.inProgress + workload.pending + workload.resolved
  );
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[12.5px] font-semibold text-fg">Distribusi Beban Kerja</h2>
        <span className="text-[11px] font-medium text-fg-3 tabular">
          {openItems} tiket terbuka
        </span>
      </div>

      <div className="card overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[color:var(--c-line)]">
          {items.map((item) => {
            const pct = Math.round((item.count / totalForRatio) * 100);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectStatusFilter?.(item.key)}
                className="px-3.5 py-3 text-left hover:bg-surface-2/60 transition-colors flex items-center gap-2.5 min-w-0"
              >
                <RingBadge count={item.count} color={item.color} percent={pct} />
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-fg truncate">{item.label}</div>
                  <div className="text-[10.5px] text-fg-3 truncate mt-0.5">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Hairline Multi-Segment Progress Track */}
        <div className="h-[3px] w-full bg-surface-2 flex overflow-hidden">
          {[
            { val: workload.new, color: "#38BDF8" },
            { val: workload.inProgress, color: "#3B82F6" },
            { val: workload.pending, color: "#F59E0B" },
            { val: workload.resolved, color: "#10B981" },
          ].map((seg, i) => {
            const widthPct = (seg.val / totalForRatio) * 100;
            if (widthPct <= 0) return null;
            return (
              <motion.div
                key={i}
                initial={{ width: 0 }}
                animate={{ width: `${widthPct}%` }}
                transition={{ duration: 0.6, delay: i * 0.05 }}
                style={{ backgroundColor: seg.color }}
                className="h-full"
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
