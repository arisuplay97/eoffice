"use client";

import { motion } from "framer-motion";
import type { DashboardPayload } from "./types";

interface WorkloadSectionProps {
  workload?: DashboardPayload["workload"];
  loading?: boolean;
  onSelectStatusFilter?: (statusKey: string) => void;
}

function RingBadge({ count, color, percent }: { count: number; color: string; percent: number }) {
  const r = 11;
  const circ = 2 * Math.PI * r;
  const dash = circ - (Math.min(100, Math.max(6, percent)) / 100) * circ;

  return (
    <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
      <svg width="28" height="28" className="-rotate-90">
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-[#252730] dark:text-[#252730]"
          strokeWidth="2.2"
          style={{ color: "var(--border-subtle)" }}
        />
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[10px] font-semibold text-[#F3F4F6] tabular-nums">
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
    return <div className="h-[92px] rounded-xl border border-[#24262F] skeleton-dark" />;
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
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-[#F3F4F6]">Distribusi Beban Kerja</h2>
        <span className="text-[11px] text-[#9CA3AF] tabular-nums">
          {openItems} tiket aktif
        </span>
      </div>

      {/* Horizontal segmented compact row (3x2 on laptops, 6x1 on wide desktop) */}
      <div className="bg-[#17181D] border border-[#252730] rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#24262F]">
          {items.map((item) => {
            const pct = Math.round((item.count / totalForRatio) * 100);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectStatusFilter?.(item.key)}
                className="p-3.5 text-left hover:bg-[#1D1F26] transition-colors flex items-center gap-2.5 min-w-0"
              >
                <RingBadge count={item.count} color={item.color} percent={pct} />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#F3F4F6] truncate">{item.label}</div>
                  <div className="text-[10px] text-[#6B7280] truncate">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact multi-segment proportional workload progress strip */}
        <div className="h-1.5 w-full bg-[#111216] border-t border-[#24262F] flex overflow-hidden">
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
