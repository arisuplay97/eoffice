"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  Download,
  Monitor,
  PanelRightClose,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { DashboardPayload, DashboardUser } from "./types";
import { ROLE_LABELS } from "@/lib/constants";
import { formatRelative } from "@/lib/utils";

interface RightInfoPanelProps {
  user?: DashboardUser;
  data?: DashboardPayload["rightPanel"];
  loading?: boolean;
  minimized: boolean;
  onToggleMinimize: () => void;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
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
  minimized,
  onToggleMinimize,
  drawerOpen,
  onCloseDrawer,
  onOpenInputAduan,
  onOpenExport,
  onRefresh,
}: RightInfoPanelProps) {
  const [sessionFilter, setSessionFilter] = useState<"online" | "all">("all");
  const isAdmin =
    Boolean(user?.isAdmin) ||
    user?.role === "ADMIN_PUSAT" ||
    user?.role === "SUPER_ADMIN";

  const renderPanelContent = (isDrawer: boolean) => {
    if (loading || !data) {
      return (
        <div className="p-4 space-y-4 h-full bg-[#121317] border-l border-[#24262F]">
          <div className="h-36 rounded-lg skeleton-dark" />
          <div className="h-64 rounded-lg skeleton-dark" />
          <div className="h-36 rounded-lg skeleton-dark" />
        </div>
      );
    }

    const sessions = data.branchSessions || [];
    // For Admin, prioritize showing branch accounts (and online users); allow switching Online vs Semua
    const visibleSessions =
      sessionFilter === "online"
        ? sessions.filter((s) => s.online)
        : sessions;

    return (
      <div className="flex flex-col h-full bg-[#121317] border-l border-[#24262F] overflow-y-auto">
        {/* Top Bar with Minimize Button (Desktop) or Close Button (Mobile Drawer) */}
        <div className="h-16 px-4 border-b border-[#24262F] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[13px] font-semibold text-[#F3F4F6] truncate">
              Panel Informasi
            </span>
          </div>
          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseDrawer}
              title="Tutup panel"
              className="h-8 w-8 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Ciutkan panel kanan"
              className="h-8 px-2 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027] flex items-center gap-1.5 text-xs font-medium transition-colors"
            >
              <PanelRightClose className="w-4 h-4" />
              <span>Ciutkan</span>
            </button>
          )}
        </div>

        <div className="p-3.5 space-y-4 flex-1">
          {/* Top Operator Card */}
          <div className="bg-[#17181D] border border-[#252730] rounded-xl overflow-hidden">
            <div className="h-11 bg-[#1D2029] tessera-hatch border-b border-[#252730] px-3 flex items-center justify-end">
              <span className="text-[10px] font-medium text-[#9CA3AF]">WITA (UTC+8)</span>
            </div>
            <div className="px-3.5 pb-3.5 -mt-5">
              <div className="flex items-end justify-between">
                <div className="w-10 h-10 rounded-full bg-[#24262F] border-2 border-[#17181D] text-xs font-semibold text-[#F3F4F6] flex items-center justify-center">
                  {getInitials(user?.nama)}
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/20 text-[11px] font-medium text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Aktif
                </span>
              </div>

              <div className="mt-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-[#F3F4F6] truncate">
                    {user?.nama || "Operator"}
                  </span>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                </div>
                <div className="text-[11px] text-[#6B7280] truncate">
                  @{user?.username || "admin"} •{" "}
                  {user?.cabangNama ||
                    (user?.role
                      ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role
                      : "Pusat")}
                </div>
              </div>

              {/* 3 Clean Action Pills */}
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenInputAduan}
                  className="h-8 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Baru
                </button>
                <Link
                  href="/tv"
                  className="h-8 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Mode TV
                </Link>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="h-8 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[11px] font-medium text-[#D1D5DB] flex items-center justify-center gap-1 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Segarkan
                </button>
              </div>
            </div>
          </div>

          {/* REAL ONLINE LOGIN PRESENCE (Cabang & Operator Online — 100% Real DB Tracking) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
                {isAdmin ? (
                  <Building2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-[#3B82F6]" />
                )}
                {isAdmin ? "Status Login Cabang" : "Operator Cabang"}
              </span>
              <span className="text-[11px] font-medium text-emerald-400 tabular-nums">
                {isAdmin
                  ? `${data.onlineBranchCount} cabang online`
                  : `${data.onlineTotalCount} online`}
              </span>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#17181D] border border-[#252730]">
                <button
                  type="button"
                  onClick={() => setSessionFilter("online")}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                    sessionFilter === "online"
                      ? "bg-[#23252E] text-[#F3F4F6]"
                      : "text-[#6B7280] hover:text-[#D1D5DB]"
                  }`}
                >
                  Sedang Online ({data.onlineTotalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSessionFilter("all")}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                    sessionFilter === "all"
                      ? "bg-[#23252E] text-[#F3F4F6]"
                      : "text-[#6B7280] hover:text-[#D1D5DB]"
                  }`}
                >
                  Semua ({sessions.length})
                </button>
              </div>
            )}

            <div className="bg-[#17181D] border border-[#252730] rounded-xl divide-y divide-[#22242D] max-h-[340px] overflow-y-auto">
              {visibleSessions.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#6B7280]">
                  {sessionFilter === "online"
                    ? "Belum ada cabang lain yang sedang login saat ini."
                    : "Belum ada akun operator aktif."}
                </div>
              ) : (
                visibleSessions.map((acc) => {
                  const statusSub = acc.online
                    ? acc.isSelf
                      ? "Aktif sekarang (Anda)"
                      : "Sedang online di dashboard"
                    : acc.lastLoginAt
                    ? `Login ${formatRelative(acc.lastLoginAt)}`
                    : "Belum pernah login";

                  return (
                    <div
                      key={acc.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-[#1B1D24] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`w-7 h-7 rounded-full text-[10px] font-semibold flex items-center justify-center ${
                              acc.online
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-[#24262F] text-[#9CA3AF]"
                            }`}
                          >
                            {getInitials(acc.isBranchAccount ? acc.cabang : acc.name)}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#17181D] ${
                              acc.online ? "bg-emerald-500" : "bg-[#4B5563]"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#F3F4F6] truncate">
                              {acc.isBranchAccount ? `Cabang ${acc.cabang}` : acc.name}
                            </span>
                          </div>
                          <div
                            className={`text-[10px] truncate ${
                              acc.online ? "text-emerald-400" : "text-[#6B7280]"
                            }`}
                          >
                            {statusSub}
                          </div>
                        </div>
                      </div>
                      {acc.isBranchAccount ? (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#22242E] text-[#9CA3AF] tabular-nums shrink-0">
                          {acc.activeTickets} aktif
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-blue-500/12 text-blue-400 shrink-0">
                          Pusat
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* QUICK INSIGHTS (Ringkasan Cepat) */}
          <div className="bg-[#17181D] border border-[#252730] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F4F6]">
              <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Ringkasan Cepat</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {data.quickInsights.totalCustomersServed}
                </div>
                <div className="text-[10px] text-[#6B7280] mt-0.5">Pelanggan</div>
              </div>
              <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-[#F3F4F6] tabular-nums">
                  {data.quickInsights.aduanToday}
                </div>
                <div className="text-[10px] text-[#6B7280] mt-0.5">Hari Ini</div>
              </div>
              <div className="p-2 rounded-lg bg-[#121317] border border-[#22242D]">
                <div className="text-sm font-semibold text-emerald-400 tabular-nums">
                  {data.quickInsights.resolutionPercent}%
                </div>
                <div className="text-[10px] text-[#6B7280] mt-0.5">Tuntas</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={onOpenExport}
                className="flex-1 h-8 rounded-lg bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Rekap
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="h-8 px-3 rounded-lg bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-xs text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
              >
                Segarkan
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop xl+ Collapsible Docked Right Panel (280px <-> 0px smooth minimize) */}
      <aside
        className={`hidden xl:block shrink-0 h-screen sticky top-0 overflow-hidden transition-[width] duration-250 ease-out ${
          minimized ? "w-0" : "w-[280px]"
        }`}
      >
        {!minimized && renderPanelContent(false)}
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
              className="relative z-10 w-[296px] max-w-[88vw] h-full"
            >
              {renderPanelContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
