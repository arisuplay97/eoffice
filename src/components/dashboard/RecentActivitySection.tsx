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
  blue: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  rose: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  violet: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  zinc: "bg-surface-2 text-fg-2",
};

const DOT_STYLES: Record<string, string> = {
  blue: "bg-blue-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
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
    return <div className="h-[240px] skeleton rounded-2xl" />;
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
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="text-sm font-semibold text-fg">Aktivitas Terbaru</h2>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-surface-2 rounded-xl p-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  filter === tab.key
                    ? "bg-surface text-fg shadow-card font-semibold"
                    : "text-fg-3 hover:text-fg-2"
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
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
            >
              Lihat semua
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="card divide-y divide-[color:var(--c-line)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-fg-3">
            Belum ada aktivitas tercatat untuk kategori ini.
          </div>
        ) : (
          filtered.slice(0, 8).map((item) => (
            <div
              key={item.id}
              onClick={() => item.aduanId && onSelectAduan?.(item.aduanId)}
              className={`px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                item.aduanId ? "hover:bg-surface-2/60 cursor-pointer" : ""
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-full bg-surface-2 text-[11px] font-bold text-fg-2 flex items-center justify-center shrink-0">
                  {getInitials(item.actor)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-fg truncate">
                    <span className="font-semibold">{item.actor}</span>{" "}
                    <span className="text-fg-2">{item.description}</span>
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-3 truncate">
                    <span>{formatRelative(item.timestamp)}</span>
                    <span>•</span>
                    <span className="truncate">{item.meta}</span>
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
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
