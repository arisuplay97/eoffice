"use client";

import { motion } from "framer-motion";
import type { DashboardPayload } from "./types";

interface WorkloadSectionProps {
  workload?: DashboardPayload["workload"];
  loading?: boolean;
  onSelectStatusFilter?: (statusKey: string) => void;
}

function RingBadge({ count, color, percent }: { count: number; color: string; percent: number }) {
  const r = 13;
  const circ = 2 * Math.PI * r;
  const dash = circ - (Math.min(100, Math.max(8, percent)) / 100) * circ;

  return (
    <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
      <svg width="36" height="36" className="-rotate-90">
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-surface-3"
          strokeWidth="2.6"
        />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.6"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-fg tabular">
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
    return <div className="h-[104px] skeleton rounded-2xl" />;
  }

  const items = [
    { key: "BARU", label: "Baru", count: workload.new, color: "#3B82F6", sub: "Menunggu respons" },
    { key: "NOT_ASSIGNED", label: "Belum Ditugaskan", count: workload.notAssigned, color: "#F97316", sub: "Tanpa petugas" },
    { key: "ASSIGNED", label: "Ditugaskan", count: workload.assigned, color: "#8B5CF6", sub: "Siap ditangani" },
    { key: "IN_PROGRESS", label: "Dalam Proses", count: workload.inProgress, color: "#06B6D4", sub: "Sedang dikerjakan" },
    { key: "PENDING", label: "Tertunda", count: workload.pending, color: "#F59E0B", sub: "Kendala lapangan" },
    { key: "SELESAI", label: "Selesai", count: workload.resolved, color: "#22C55E", sub: "Tuntas ditangani" },
  ];

  const totalForRatio = Math.max(
    1,
    workload.new + workload.inProgress + workload.pending + workload.resolved
  );
  const openItems = workload.new + workload.inProgress + workload.pending;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-sm font-semibold text-fg">Distribusi Beban Kerja</h2>
        <span className="text-xs font-medium text-fg-2 tabular">
          {openItems} tiket aktif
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
                className="p-4 text-left hover:bg-surface-2/70 transition-colors flex items-center gap-3 min-w-0"
              >
                <RingBadge count={item.count} color={item.color} percent={pct} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-fg truncate">{item.label}</div>
                  <div className="text-[11px] text-fg-3 truncate mt-0.5">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Multi-segment proportional bar */}
        <div className="h-1.5 w-full bg-surface-2 flex overflow-hidden">
          {[
            { val: workload.new, color: "#3B82F6" },
            { val: workload.inProgress, color: "#06B6D4" },
            { val: workload.pending, color: "#F59E0B" },
            { val: workload.resolved, color: "#22C55E" },
          ].map((seg, i) => {
            const widthPct = (seg.val / totalForRatio) * 100;
            if (widthPct <= 0) return null;
            return (
              <motion.div
                key={i}
                initial={{ width: 0 }}
                animate={{ width: `${widthPct}%` }}
                transition={{ duration: 0.55, delay: i * 0.05 }}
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
