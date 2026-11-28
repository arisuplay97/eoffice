"use client";

import { useState } from "react";
import { motion } from "framer-motion";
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
  blue: "bg-sky-500/12 text-sky-500 border-sky-500/20",
  emerald: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
  amber: "bg-amber-500/12 text-amber-500 border-amber-500/20",
  rose: "bg-rose-500/12 text-rose-500 border-rose-500/20",
  violet: "bg-violet-500/12 text-violet-400 border-violet-500/20",
  zinc: "bg-surface-2 text-fg-2 border-line",
};

const DOT_STYLES: Record<string, string> = {
  blue: "bg-sky-400",
  emerald: "bg-emerald-400",
  amber: "bg-amber-400",
  rose: "bg-rose-400",
  violet: "bg-violet-400",
  zinc: "bg-fg-3",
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
    return <div className="h-[230px] skeleton rounded-xl" />;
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
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="text-[12.5px] font-semibold text-fg">Aktivitas Terbaru</h2>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5">
            {tabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`relative px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    active ? "text-fg" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="recent-activity-tab"
                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                      className="absolute inset-0 rounded-md bg-surface border border-line shadow-card"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-[11px] font-medium text-fg-3 hover:text-fg inline-flex items-center gap-0.5 transition-colors"
            >
              Lihat semua
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="card divide-y divide-[color:var(--c-line)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-fg-3">
            Belum ada aktivitas tercatat untuk kategori ini.
          </div>
        ) : (
          filtered.slice(0, 5).map((item) => (
            <div
              key={item.id}
              onClick={() => item.aduanId && onSelectAduan?.(item.aduanId)}
              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                item.aduanId ? "hover:bg-surface-2/60 cursor-pointer" : ""
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-7 h-7 rounded-full bg-surface-2 border border-line text-[10px] font-semibold text-fg-2 flex items-center justify-center shrink-0">
                  {getInitials(item.actor)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] text-fg truncate">
                    <span className="font-semibold">{item.actor}</span>{" "}
                    <span className="text-fg-2">{item.description}</span>
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-fg-3 truncate tabular">
                    <span>{formatRelative(item.timestamp)}</span>
                    <span>•</span>
                    <span className="truncate">{item.meta}</span>
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10.5px] font-medium shrink-0 ${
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
