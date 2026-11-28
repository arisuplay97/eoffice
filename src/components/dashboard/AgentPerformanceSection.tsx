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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 h-[270px] rounded-xl border border-[#24262F] skeleton-dark" />
        <div className="lg:col-span-5 h-[270px] rounded-xl border border-[#24262F] skeleton-dark" />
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Left: Performa Cabang Column Chart */}
      <div className="lg:col-span-7 bg-[#17181D] border border-[#252730] rounded-xl p-4 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-[#F3F4F6]">Performa Cabang</h3>
              {onOpenRanking && (
                <button
                  type="button"
                  onClick={onOpenRanking}
                  className="text-[11px] font-medium text-[#3B82F6] hover:underline flex items-center gap-0.5"
                >
                  Ranking Lengkap
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Skor performa, tingkat penyelesaian &amp; kecepatan respons antar cabang
            </p>
          </div>
          {activeBranch && (
            <div className="flex items-center gap-3 text-[11px] bg-[#111216] border border-[#24262F] rounded-lg px-2.5 py-1.5">
              <span className="text-[#F3F4F6] font-medium truncate max-w-[120px]">
                {activeBranch.name}
              </span>
              <span className="text-emerald-400 tabular-nums flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {activeBranch.resolved}/{activeBranch.handled}
              </span>
              <span className="text-[#9CA3AF] tabular-nums flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {activeBranch.avgResponseText}
              </span>
            </div>
          )}
        </div>

        {displayBranches.length === 0 ? (
          <div className="h-[190px] flex items-center justify-center text-xs text-[#6B7280] rounded-lg border border-dashed border-[#252730]">
            Belum ada data performa cabang pada periode ini.
          </div>
        ) : (
          <div className="relative rounded-lg bg-[#121317] border border-[#23252E] tessera-hatch px-3 pt-7 pb-3">
            {/* Target 85% Dashed Reference Line */}
            <div
              className="pointer-events-none absolute left-3 right-3 border-t border-dashed border-[#3B3E4F] flex justify-end"
              style={{ top: "28%" }}
            >
              <span className="-mt-4 text-[10px] font-medium text-[#6B7280] bg-[#121317] px-1">
                Target 85%
              </span>
            </div>

            {/* Bars Container */}
            <div className="h-[150px] flex items-end justify-around gap-2 sm:gap-3 relative z-10">
              {displayBranches.map((branch, idx) => {
                const metricVal = branch.performanceScore ?? branch.resolutionRate;
                const pct = Math.max(14, Math.min(100, metricVal));
                const color = BAR_COLORS[idx % BAR_COLORS.length];
                const isTop = branch.id === topBranchId && metricVal > 0;

                return (
                  <div
                    key={branch.id}
                    onMouseEnter={() => setHoveredId(branch.id)}
                    onFocus={() => setHoveredId(branch.id)}
                    onClick={onOpenRanking}
                    className="flex-1 max-w-[86px] h-full flex flex-col justify-end items-center group cursor-pointer"
                  >
                    {isTop && (
                      <div className="mb-1.5 px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#0D0E11] text-[10px] font-semibold tabular-nums shadow-subtle">
                        Terbaik {metricVal}
                      </div>
                    )}

                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${pct}%` }}
                      transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                      style={{ backgroundColor: color }}
                      className="w-full rounded-t-md relative flex items-end justify-start px-2 pb-1.5 transition-opacity group-hover:opacity-95"
                    >
                      <span className="text-[11px] font-semibold text-white/95 tabular-nums drop-shadow-sm">
                        {metricVal}%
                      </span>
                    </motion.div>
                  </div>
                );
              })}
            </div>

            {/* Branch Badge + Name Row */}
            <div className="mt-2.5 pt-2 border-t border-[#23252E] flex items-center justify-around gap-2 sm:gap-3">
              {displayBranches.map((branch, idx) => (
                <div
                  key={branch.id}
                  onMouseEnter={() => setHoveredId(branch.id)}
                  onClick={onOpenRanking}
                  className="flex-1 max-w-[86px] flex items-center justify-center gap-1.5 min-w-0 cursor-pointer"
                >
                  <span
                    className="w-5 h-5 rounded-full text-[9px] font-semibold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                  >
                    {getInitials(branch.name)}
                  </span>
                  <span className="text-[11px] text-[#D1D5DB] truncate">
                    {branch.name.split(" ")[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Kategori Gangguan Dominan */}
      <div className="lg:col-span-5 bg-[#17181D] border border-[#252730] rounded-xl p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[13px] font-semibold text-[#F3F4F6]">Kategori Gangguan</h3>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                Jenis gangguan layanan paling sering dilaporkan
              </p>
            </div>
          </div>

          {topDisturbances.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B7280]">
              Belum ada data kategori gangguan pada periode ini.
            </div>
          ) : (
            <div className="space-y-3 mt-2">
              {topDisturbances.map((item, idx) => {
                const widthPct = Math.round((item.count / maxDist) * 100);
                return (
                  <div key={item.jenis} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#D1D5DB] truncate">{item.label}</span>
                      <span className="text-[#F3F4F6] font-medium tabular-nums ml-2">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#111216] overflow-hidden">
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
                              : "#6B7280",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Compact Metrics Footer */}
        <div className="mt-4 pt-3 border-t border-[#24262F] grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-[#121317] border border-[#23252E]">
            <div className="text-[10px] text-[#6B7280]">Cabang Terbaik</div>
            <div className="text-xs font-semibold text-[#F3F4F6] truncate mt-0.5">
              {displayBranches[0]?.name || "-"}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#121317] border border-[#23252E]">
            <div className="text-[10px] text-[#6B7280]">Rata-rata Respons</div>
            <div className="text-xs font-semibold text-emerald-400 tabular-nums mt-0.5">
              {displayBranches[0]?.avgResponseText || "-"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
