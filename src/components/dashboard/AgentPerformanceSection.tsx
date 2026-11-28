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

const BAR_COLORS = ["#22C55E", "#3B82F6", "#F59E0B", "#6366F1", "#06B6D4", "#8B5CF6"];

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 h-[290px] skeleton rounded-2xl" />
        <div className="lg:col-span-5 h-[290px] skeleton rounded-2xl" />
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Performa Cabang */}
      <div className="lg:col-span-7 card p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-semibold text-fg">Performa Cabang</h3>
              {onOpenRanking && (
                <button
                  type="button"
                  onClick={onOpenRanking}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
                >
                  Ranking Lengkap
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-xs text-fg-3 mt-0.5">
              Skor performa, tingkat penyelesaian &amp; kecepatan respons antar cabang
            </p>
          </div>
          {activeBranch && (
            <div className="flex items-center gap-3 text-xs bg-surface-2 rounded-xl px-3 py-1.5">
              <span className="text-fg font-semibold truncate max-w-[120px]">
                {activeBranch.name}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {activeBranch.resolved}/{activeBranch.handled}
              </span>
              <span className="text-fg-2 tabular flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {activeBranch.avgResponseText}
              </span>
            </div>
          )}
        </div>

        {displayBranches.length === 0 ? (
          <div className="h-[195px] flex items-center justify-center text-xs text-fg-3 rounded-xl bg-surface-2">
            Belum ada data performa cabang pada periode ini.
          </div>
        ) : (
          <div className="relative rounded-2xl bg-surface-2 dot-grid px-4 pt-8 pb-3.5">
            {/* Target 85% Reference Line */}
            <div
              className="pointer-events-none absolute left-4 right-4 border-t border-dashed border-fg-3/40 flex justify-end"
              style={{ top: "28%" }}
            >
              <span className="-mt-4 text-[10px] font-semibold text-fg-3 bg-surface-2 px-1.5 rounded">
                Target 85%
              </span>
            </div>

            {/* Bars Container */}
            <div className="h-[152px] flex items-end justify-around gap-2.5 sm:gap-3.5 relative z-10">
              {displayBranches.map((branch, idx) => {
                const metricVal = branch.performanceScore ?? branch.resolutionRate;
                const pct = Math.max(16, Math.min(100, metricVal));
                const color = BAR_COLORS[idx % BAR_COLORS.length];
                const isTop = branch.id === topBranchId && metricVal > 0;

                return (
                  <div
                    key={branch.id}
                    onMouseEnter={() => setHoveredId(branch.id)}
                    onFocus={() => setHoveredId(branch.id)}
                    onClick={onOpenRanking}
                    className="flex-1 max-w-[84px] h-full flex flex-col justify-end items-center group cursor-pointer"
                  >
                    {isTop && (
                      <div className="mb-1.5 px-2.5 py-0.5 rounded-full bg-fg text-canvas text-[10px] font-bold tabular shadow-card">
                        Terbaik {metricVal}
                      </div>
                    )}

                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${pct}%` }}
                      transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                      style={{ backgroundColor: color }}
                      className="w-full rounded-t-xl relative flex items-end justify-start px-2.5 pb-2 transition-opacity group-hover:opacity-90"
                    >
                      <span className="text-xs font-bold text-white tabular">
                        {metricVal}%
                      </span>
                    </motion.div>
                  </div>
                );
              })}
            </div>

            {/* Branch Labels */}
            <div className="mt-3 pt-2.5 border-t border-line flex items-center justify-around gap-2 sm:gap-3">
              {displayBranches.map((branch, idx) => (
                <div
                  key={branch.id}
                  onMouseEnter={() => setHoveredId(branch.id)}
                  onClick={onOpenRanking}
                  className="flex-1 max-w-[84px] flex items-center justify-center gap-1.5 min-w-0 cursor-pointer"
                >
                  <span
                    className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                  >
                    {getInitials(branch.name)}
                  </span>
                  <span className="text-xs font-medium text-fg-2 truncate">
                    {branch.name.split(" ")[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Kategori Gangguan */}
      <div className="lg:col-span-5 card p-5 flex flex-col justify-between">
        <div>
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-fg">Kategori Gangguan</h3>
            <p className="text-xs text-fg-3 mt-0.5">
              Jenis gangguan layanan paling sering dilaporkan
            </p>
          </div>

          {topDisturbances.length === 0 ? (
            <div className="py-12 text-center text-xs text-fg-3">
              Belum ada data kategori gangguan pada periode ini.
            </div>
          ) : (
            <div className="space-y-3.5 mt-2">
              {topDisturbances.map((item, idx) => {
                const widthPct = Math.round((item.count / maxDist) * 100);
                return (
                  <div key={item.jenis} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-fg font-medium truncate">{item.label}</span>
                      <span className="text-fg font-semibold tabular ml-2">{item.count}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.5, delay: idx * 0.05 }}
                        className="h-full rounded-full"
                        style={{
                          backgroundColor:
                            idx === 0
                              ? "#3B82F6"
                              : idx === 1
                              ? "#F59E0B"
                              : idx === 2
                              ? "#22C55E"
                              : "#94A3B8",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-line grid grid-cols-2 gap-2.5">
          <div className="inset-panel p-3">
            <div className="text-[11px] text-fg-3">Cabang Terbaik</div>
            <div className="text-xs font-bold text-fg truncate mt-0.5">
              {displayBranches[0]?.name || "-"}
            </div>
          </div>
          <div className="inset-panel p-3">
            <div className="text-[11px] text-fg-3">Rata-rata Respons</div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular mt-0.5">
              {displayBranches[0]?.avgResponseText || "-"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
