"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  Monitor,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { DashboardPayload, DashboardUser } from "./types";
import { ROLE_LABELS } from "@/lib/constants";

interface RightInfoPanelProps {
  user?: DashboardUser;
  data?: DashboardPayload["rightPanel"];
  loading?: boolean;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  onSelectAduan: (aduanId: string) => void;
  onOpenInputAduan: () => void;
  onOpenExport: () => void;
  onRefresh: () => void;
}

function getInitials(name?: string) {
  if (!name) return "OP";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function RightInfoPanel({
  user,
  data,
  loading,
  drawerOpen,
  onCloseDrawer,
  onSelectAduan,
  onOpenInputAduan,
  onOpenExport,
  onRefresh,
}: RightInfoPanelProps) {
  const renderPanelContent = (isDrawer: boolean) => {
    if (loading || !data) {
      return (
        <div className="p-3.5 space-y-3 h-full bg-[#121317]">
          <div className="h-32 rounded-lg skeleton-dark" />
          <div className="h-36 rounded-lg skeleton-dark" />
          <div className="h-36 rounded-lg skeleton-dark" />
          <div className="h-32 rounded-lg skeleton-dark" />
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full bg-[#121317] border-l border-[#24262F] overflow-y-auto">
        {isDrawer && (
          <div className="h-[52px] px-4 border-b border-[#24262F] flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-[#F3F4F6]">Info Panel</span>
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1 rounded text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="p-3.5 space-y-4 flex-1">
          {/* Top Operator Card (subtle architectural header matching Tessera right panel top) */}
          <div className="bg-[#17181D] border border-[#252730] rounded-lg overflow-hidden">
            <div className="h-11 bg-[#1D2029] tessera-hatch border-b border-[#252730] px-3 flex items-center justify-end">
              <span className="text-[10px] font-medium text-[#9CA3AF]">WITA (UTC+8)</span>
            </div>
            <div className="px-3 pb-3 -mt-5">
              <div className="flex items-end justify-between">
                <div className="w-10 h-10 rounded-full bg-[#24262F] border-2 border-[#17181D] text-xs font-semibold text-[#F3F4F6] flex items-center justify-center">
                  {getInitials(user?.nama)}
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/20 text-[10px] font-medium text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Online
                </span>
              </div>

              <div className="mt-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#F3F4F6] truncate">
                    {user?.nama || "Operator"}
                  </span>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                </div>
                <div className="text-[11px] text-[#6B7280] truncate">
                  @{user?.username || "admin"} •{" "}
                  {user?.cabangNama || (user?.role ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role : "Pusat")}
                </div>
              </div>

              {/* 3 Compact Flat Action Pills */}
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenInputAduan}
                  className="h-7 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  New
                </button>
                <Link
                  href="/tv"
                  className="h-7 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <Monitor className="w-3 h-3" />
                  TV Mode
                </Link>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="h-7 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  Sync
                </button>
              </div>
            </div>
          </div>

          {/* 1. SYSTEM STATUS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                System Status
              </span>
              <span className="text-[10px] text-emerald-400">Live</span>
            </div>
            <div className="bg-[#17181D] border border-[#252730] rounded-lg divide-y divide-[#22242D]">
              {data.systemStatus.map((sys) => (
                <div key={sys.key} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#E5E7EB] truncate">{sys.label}</div>
                    <div className="text-[10px] text-[#6B7280] truncate">{sys.detail}</div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      sys.status === "online"
                        ? "bg-emerald-500"
                        : sys.status === "standby"
                        ? "bg-amber-500"
                        : "bg-red-500"
                    }`}
                    title={sys.status}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 2. AGENTS ONLINE */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Agents Online
              </span>
              <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                {data.agentsOnline.length} online
              </span>
            </div>
            <div className="bg-[#17181D] border border-[#252730] rounded-lg divide-y divide-[#22242D]">
              {data.agentsOnline.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-[#6B7280]">
                  No active agents registered.
                </div>
              ) : (
                data.agentsOnline.map((agent) => (
                  <div key={agent.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-6 h-6 rounded-full bg-[#24262F] text-[9px] font-semibold text-[#D1D5DB] flex items-center justify-center">
                          {getInitials(agent.name)}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#17181D] ${
                            agent.online ? "bg-emerald-500" : "bg-[#4B5563]"
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs text-[#E5E7EB] truncate">{agent.name}</div>
                        <div className="text-[10px] text-[#6B7280] truncate">{agent.cabang}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#22242E] text-[#9CA3AF] tabular-nums shrink-0">
                      {agent.activeChats} open
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 3. UPCOMING TASKS (SLA Risk, High Priority, Unanswered) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Upcoming Tasks
              </span>
              <span className="text-[10px] text-amber-400 tabular-nums">
                {data.upcomingTasks.length} priority
              </span>
            </div>
            <div className="space-y-1.5">
              {data.upcomingTasks.length === 0 ? (
                <div className="p-3 rounded-lg bg-[#17181D] border border-[#252730] text-[11px] text-[#6B7280] flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>No urgent tickets nearing SLA.</span>
                </div>
              ) : (
                data.upcomingTasks.map((task) => {
                  const iconStyle =
                    task.type === "sla_late"
                      ? "bg-red-500/15 text-red-400"
                      : task.type === "sla_near"
                      ? "bg-amber-500/15 text-amber-400"
                      : task.type === "high_priority"
                      ? "bg-orange-500/15 text-orange-400"
                      : "bg-blue-500/15 text-blue-400";

                  const Icon =
                    task.type === "unanswered_chat"
                      ? MessageSquare
                      : task.type === "sla_late" || task.type === "high_priority"
                      ? AlertTriangle
                      : Clock;

                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => task.aduanId && onSelectAduan(task.aduanId)}
                      className="w-full text-left p-2.5 rounded-lg bg-[#17181D] hover:bg-[#1D1F26] border border-[#252730] transition-colors flex items-start gap-2.5"
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${iconStyle}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#F3F4F6] truncate">
                          {task.title}
                        </div>
                        <div className="text-[10px] text-[#6B7280] truncate mt-0.5">
                          {task.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. QUICK INSIGHTS (Tessera bottom summary card) */}
          <div className="bg-[#17181D] border border-[#252730] rounded-lg p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F4F6]">
              <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Quick Insights</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="p-2 rounded bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {data.quickInsights.totalCustomersServed}
                </div>
                <div className="text-[9px] text-[#6B7280] mt-0.5">Customers</div>
              </div>
              <div className="p-2 rounded bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {data.quickInsights.aduanToday}
                </div>
                <div className="text-[9px] text-[#6B7280] mt-0.5">Today</div>
              </div>
              <div className="p-2 rounded bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-emerald-400 tabular-nums">
                  {data.quickInsights.resolutionPercent}%
                </div>
                <div className="text-[9px] text-[#6B7280] mt-0.5">Resolved</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={onOpenExport}
                className="flex-1 h-8 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-3 h-3" />
                Export Recap
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="h-8 px-2.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
              >
                Sync
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop xl+ Docked Right Panel (272px) */}
      <aside className="hidden xl:block w-[272px] shrink-0 h-screen sticky top-0">
        {renderPanelContent(false)}
      </aside>

      {/* Tablet/Mobile Slide-Over Drawer for < xl */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseDrawer}
              className="fixed inset-0 bg-black/70"
            />
            <motion.aside
              initial={{ x: 290 }}
              animate={{ x: 0 }}
              exit={{ x: 290 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[290px] max-w-[88vw] h-full"
            >
              {renderPanelContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
