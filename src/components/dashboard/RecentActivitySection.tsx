"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatRelative } from "@/lib/utils";
import type { DashboardPayload } from "./types";

interface RecentActivitySectionProps {
  items?: DashboardPayload["recentActivity"];
  loading?: boolean;
  isAdmin?: boolean;
  onSelectAduan?: (aduanId: string) => void;
  onViewAll?: () => void;
}

const BADGE_STYLES: Record<string, string> = {
  blue: "bg-blue-500/12 text-blue-400 border-blue-500/20",
  emerald: "bg-emerald-500/12 text-emerald-400 border-emerald-500/20",
  amber: "bg-amber-500/12 text-amber-400 border-amber-500/20",
  rose: "bg-red-500/12 text-red-400 border-red-500/20",
  violet: "bg-violet-500/12 text-violet-400 border-violet-500/20",
  zinc: "bg-[#23252E] text-[#9CA3AF] border-[#2E313E]",
};

const DOT_STYLES: Record<string, string> = {
  blue: "bg-blue-400",
  emerald: "bg-emerald-400",
  amber: "bg-amber-400",
  rose: "bg-red-400",
  violet: "bg-violet-400",
  zinc: "bg-[#9CA3AF]",
};

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function RecentActivitySection({
  items,
  loading,
  isAdmin = false,
  onSelectAduan,
  onViewAll,
}: RecentActivitySectionProps) {
  const [filter, setFilter] = useState<"all" | "aduan" | "petugas" | "chat">("all");

  if (loading || !items) {
    return <div className="h-[220px] rounded-xl border border-[#24262F] skeleton-dark" />;
  }

  const scopedItems = isAdmin ? items : items.filter((item) => item.category !== "chat");
  const filtered =
    filter === "all" ? scopedItems : scopedItems.filter((item) => item.category === filter);

  const tabs = [
    { key: "all" as const, label: "Semua" },
    { key: "aduan" as const, label: "Aduan" },
    { key: "petugas" as const, label: "Petugas" },
    ...(isAdmin ? [{ key: "chat" as const, label: "Chat" }] : []),
  ];

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-[#F3F4F6]">Aktivitas Terbaru</h2>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#121317] border border-[#24262F] rounded-lg p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  filter === tab.key
                    ? "bg-[#23252E] text-[#F3F4F6]"
                    : "text-[#6B7280] hover:text-[#D1D5DB]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-[11px] font-medium text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center gap-0.5 transition-colors"
            >
              Lihat semua
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Flat Row Feed */}
      <div className="bg-[#17181D] border border-[#252730] rounded-xl divide-y divide-[#23252E] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[#6B7280]">
            Belum ada aktivitas tercatat untuk kategori ini.
          </div>
        ) : (
          filtered.slice(0, 8).map((item) => (
            <div
              key={item.id}
              onClick={() => item.aduanId && onSelectAduan?.(item.aduanId)}
              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                item.aduanId ? "hover:bg-[#1D1F26] cursor-pointer" : ""
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-full bg-[#23252E] border border-[#303340] text-[10px] font-semibold text-[#D1D5DB] flex items-center justify-center shrink-0">
                  {getInitials(item.actor)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#E5E7EB] truncate">
                    <span className="font-medium text-[#F3F4F6]">{item.actor}</span>{" "}
                    <span className="text-[#9CA3AF]">{item.description}</span>
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6B7280] truncate">
                    <span>{formatRelative(item.timestamp)}</span>
                    <span>•</span>
                    <span className="truncate">{item.meta}</span>
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                  BADGE_STYLES[item.badgeTone] || BADGE_STYLES.zinc
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    DOT_STYLES[item.badgeTone] || DOT_STYLES.zinc
                  }`}
                />
                {item.badge}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
