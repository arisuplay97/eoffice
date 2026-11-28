"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, CheckCircle2, Clock } from "lucide-react";
import type { DashboardPayload } from "./types";

interface AgentPerformanceSectionProps {
  agents?: DashboardPayload["agentPerformance"];
  dominantDisturbances?: DashboardPayload["dominantDisturbances"];
  loading?: boolean;
  onOpenRanking?: () => void;
}

const BAR_COLORS = ["#22C55E", "#F97316", "#3B82F6", "#52525B", "#06B6D4", "#A855F7"];

function shortBranchLabel(name: string) {
  const clean = name.replace(/^Cabang\s+/i, "").trim();
  if (/^Praya Barat Daya$/i.test(clean)) return "P.B. Daya";
  if (/^Praya Tengah$/i.test(clean)) return "P. Tengah";
  if (/^Praya Barat$/i.test(clean)) return "P. Barat";
  if (/^Praya Timur$/i.test(clean)) return "P. Timur";
  if (/^Batukliang Utara$/i.test(clean)) return "B. Utara";
  return clean;
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function AgentPerformanceSection({
  agents,
  dominantDisturbances,
  loading,
  onOpenRanking,
}: AgentPerformanceSectionProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (loading || !agents) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-7 h-[296px] skeleton rounded-xl" />
        <div className="lg:col-span-5 h-[296px] skeleton rounded-xl" />
      </div>
    );
  }

  const displayBranches = agents.slice(0, 6);
  const topRate = Math.max(
    ...displayBranches.map((a) => a.performanceScore ?? a.resolutionRate),
    1
  );
  const topBranchId = displayBranches.find(
    (a) => (a.performanceScore ?? a.resolutionRate) === topRate
  )?.id;
  const activeBranch = displayBranches.find((a) => a.id === hoveredId) || displayBranches[0];

  const topDisturbances = (dominantDisturbances || []).slice(0, 5);
  const maxDist = Math.max(...topDisturbances.map((d) => d.count), 1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
      {/* Left: Performa Cabang — Exact Tessera Hatched Backdrop + Floating Pill Callout */}
      <div className="lg:col-span-7 card p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-fg">Performa Cabang</h3>
              {onOpenRanking && (
                <button
                  type="button"
                  onClick={onOpenRanking}
                  className="text-[11px] font-medium text-fg-3 hover:text-fg inline-flex items-center gap-0.5 transition-colors"
                >
                  Ranking lengkap
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-fg-3 mt-0.5">
              Skor penyelesaian &amp; kecepatan respons antar unit pelayanan
            </p>
          </div>
          {activeBranch && (
            <div className="flex items-center gap-2.5 text-[11px] bg-surface-2/80 border border-line rounded-lg px-2.5 py-1">
              <span className="text-fg font-medium truncate max-w-[110px]">
                {activeBranch.name}
              </span>
              <span className="text-emerald-500 font-semibold tabular inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {activeBranch.resolved}/{activeBranch.handled}
              </span>
              <span className="text-fg-2 tabular inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-fg-3" />
                {activeBranch.avgResponseText}
              </span>
            </div>
          )}
        </div>

        {displayBranches.length === 0 ? (
          <div className="h-[195px] flex items-center justify-center text-xs text-fg-3 rounded-lg bg-surface-2/60 border border-line">
            Belum ada data performa cabang pada periode ini.
          </div>
        ) : (
          <div className="relative rounded-xl bg-surface-2/40 border border-line hatch-grid px-4 pt-9 pb-3">
            {/* Target 85% Dashed Reference Line */}
            <div
              className="pointer-events-none absolute left-4 right-4 border-t border-dashed border-fg-3/35 flex justify-end"
              style={{ top: "28%" }}
            >
              <span className="-mt-4 text-[10px] font-medium text-fg-3 bg-surface px-1.5 py-0.5 rounded border border-line">
                Target 85%
              </span>
            </div>

            {/* Vivid Rounded-Top Bars */}
            <div className="h-[150px] flex items-end justify-around gap-2.5 sm:gap-3.5 relative z-10">
              {displayBranches.map((branch, idx) => {
                const metricVal = branch.performanceScore ?? branch.resolutionRate;
                const pct = Math.max(18, Math.min(100, metricVal));
                const color = BAR_COLORS[idx % BAR_COLORS.length];
                const isTop = branch.id === topBranchId && metricVal > 0;

                return (
                  <div
                    key={branch.id}
                    onMouseEnter={() => setHoveredId(branch.id)}
                    onFocus={() => setHoveredId(branch.id)}
                    onClick={onOpenRanking}
                    className="flex-1 max-w-[82px] h-full flex flex-col justify-end items-center group cursor-pointer"
                  >
                    {isTop && (
                      <div className="mb-1.5 px-2 py-0.5 rounded-full bg-solid text-solid-fg text-[10px] font-semibold tabular shadow-btn whitespace-nowrap">
                        ↑ {metricVal}%
                      </div>
                    )}

                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${pct}%` }}
                      transition={{ duration: 0.58, delay: idx * 0.055, ease: [0.16, 1, 0.3, 1] }}
                      style={{ backgroundColor: color }}
                      className="w-full rounded-t-lg relative flex items-end justify-start px-2 pb-1.5 transition-opacity group-hover:opacity-90"
                    >
                      <span className="text-[11px] font-semibold text-white tabular drop-shadow-sm">
                        {metricVal}%
                      </span>
                    </motion.div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Branch Pills */}
            <div className="mt-2.5 pt-2.5 border-t border-line flex items-center justify-around gap-2 sm:gap-3">
              {displayBranches.map((branch, idx) => (
                <div
                  key={branch.id}
                  onMouseEnter={() => setHoveredId(branch.id)}
                  onClick={onOpenRanking}
                  className="flex-1 max-w-[82px] flex items-center justify-center gap-1.5 min-w-0 cursor-pointer"
                >
                  <span
                    className="w-4 h-4 rounded-full text-[8.5px] font-bold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                  >
                    {getInitials(branch.name)}
                  </span>
                  <span className="text-[11px] font-medium text-fg-2 truncate" title={branch.name}>
                    {shortBranchLabel(branch.name)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Kategori Gangguan (Clean Hairline Telemetry) */}
      <div className="lg:col-span-5 card p-5 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-[13px] font-semibold text-fg">Kategori Gangguan</h3>
            <p className="text-[11px] text-fg-3 mt-0.5">
              Jenis gangguan layanan paling sering dilaporkan
            </p>
          </div>

          {topDisturbances.length === 0 ? (
            <div className="py-12 text-center text-xs text-fg-3">
              Belum ada data kategori gangguan pada periode ini.
            </div>
          ) : (
            <div className="space-y-3 mt-2">
              {topDisturbances.map((item, idx) => {
                const widthPct = Math.round((item.count / maxDist) * 100);
                const barTone =
                  idx === 0
                    ? "#F97316"
                    : idx === 1
                    ? "#38BDF8"
                    : idx === 2
                    ? "#10B981"
                    : idx === 3
                    ? "#A855F7"
                    : "#71717A";
                return (
                  <div key={item.jenis} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-fg-2 font-medium truncate">{item.label}</span>
                      <span className="text-fg font-semibold tabular ml-2">{item.count}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.55, delay: idx * 0.05 }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: barTone }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 pt-3.5 border-t border-line grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="text-[10.5px] text-fg-3">Cabang Terbaik</div>
            <div className="text-[13px] font-semibold text-fg truncate mt-0.5">
              {displayBranches[0]?.name || "-"}
            </div>
          </div>
          <div className="border-l border-line pl-3">
            <div className="text-[10.5px] text-fg-3">Rata-rata Respons</div>
            <div className="text-[13px] font-semibold text-emerald-500 tabular mt-0.5">
              {displayBranches[0]?.avgResponseText || "-"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
