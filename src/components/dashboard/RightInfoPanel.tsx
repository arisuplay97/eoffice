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
  onOpenReports: () => void;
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
  onOpenReports,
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
        <div className="p-4 space-y-4 h-full bg-surface border-l border-line">
          <div className="h-36 skeleton rounded-2xl" />
          <div className="h-64 skeleton rounded-2xl" />
          <div className="h-36 skeleton rounded-2xl" />
        </div>
      );
    }

    const sessions = data.branchSessions || [];
    const visibleSessions =
      sessionFilter === "online" ? sessions.filter((s) => s.online) : sessions;

    return (
      <div className="flex flex-col h-full bg-surface border-l border-line overflow-y-auto">
        {/* Top Bar with Minimize Button */}
        <div className="h-16 px-4 border-b border-line flex items-center justify-between shrink-0">
          <span className="text-[13px] font-semibold text-fg truncate">
            Panel Informasi
          </span>
          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseDrawer}
              title="Tutup panel"
              className="h-8 w-8 rounded-lg bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Ciutkan panel kanan"
              className="h-8 px-2.5 rounded-lg text-fg-2 hover:text-fg hover:bg-surface-2 flex items-center gap-1.5 text-xs font-medium transition-colors"
            >
              <PanelRightClose className="w-4 h-4" />
              <span>Ciutkan</span>
            </button>
          )}
        </div>

        <div className="p-4 space-y-5 flex-1">
          {/* Operator Card */}
          <div className="inset-panel overflow-hidden">
            <div className="h-11 bg-surface-3/70 dot-grid px-3 flex items-center justify-end">
              <span className="text-[10px] font-semibold text-fg-2">WITA (UTC+8)</span>
            </div>
            <div className="px-3.5 pb-3.5 -mt-5">
              <div className="flex items-end justify-between">
                <div className="w-11 h-11 rounded-full bg-surface text-xs font-bold text-fg flex items-center justify-center shadow-card">
                  {getInitials(user?.nama)}
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Aktif
                </span>
              </div>

              <div className="mt-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-bold text-fg truncate">
                    {user?.nama || "Operator"}
                  </span>
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                </div>
                <div className="text-[11px] text-fg-3 truncate">
                  @{user?.username || "admin"} •{" "}
                  {user?.cabangNama ||
                    (user?.role
                      ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role
                      : "Pusat")}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenInputAduan}
                  className="h-8 rounded-lg bg-surface hover:bg-surface-3 text-[11px] font-semibold text-fg flex items-center justify-center gap-1 shadow-card transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Baru
                </button>
                <Link
                  href="/tv"
                  className="h-8 rounded-lg bg-surface hover:bg-surface-3 text-[11px] font-semibold text-fg flex items-center justify-center gap-1 shadow-card transition-colors"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  TV
                </Link>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="h-8 rounded-lg bg-surface hover:bg-surface-3 text-[11px] font-semibold text-fg flex items-center justify-center gap-1 shadow-card transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync
                </button>
              </div>
            </div>
          </div>

          {/* REAL ONLINE LOGIN PRESENCE */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 flex items-center gap-1.5">
                {isAdmin ? (
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-primary" />
                )}
                {isAdmin ? "Status Login Cabang" : "Operator Cabang"}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular">
                {isAdmin
                  ? `${data.onlineBranchCount} cabang online`
                  : `${data.onlineTotalCount} online`}
              </span>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-2">
                <button
                  type="button"
                  onClick={() => setSessionFilter("online")}
                  className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
                    sessionFilter === "online"
                      ? "bg-surface text-fg shadow-card font-semibold"
                      : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  Online ({data.onlineTotalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSessionFilter("all")}
                  className={`h-7 rounded-lg text-[11px] font-medium transition-all ${
                    sessionFilter === "all"
                      ? "bg-surface text-fg shadow-card font-semibold"
                      : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  Semua ({sessions.length})
                </button>
              </div>
            )}

            <div className="inset-panel divide-y divide-[color:var(--c-line)] max-h-[340px] overflow-y-auto">
              {visibleSessions.length === 0 ? (
                <div className="p-4 text-center text-xs text-fg-3">
                  {sessionFilter === "online"
                    ? "Belum ada cabang lain yang sedang login saat ini."
                    : "Belum ada akun operator aktif."}
                </div>
              ) : (
                visibleSessions.map((acc) => {
                  const statusSub = acc.online
                    ? acc.isSelf
                      ? "Aktif sekarang (Anda)"
                      : "Sedang online"
                    : acc.lastLoginAt
                    ? `Login ${formatRelative(acc.lastLoginAt)}`
                    : "Belum pernah login";

                  return (
                    <div
                      key={acc.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-surface-3/50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`w-8 h-8 rounded-full text-[10px] font-bold flex items-center justify-center ${
                              acc.online
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : "bg-surface text-fg-2"
                            }`}
                          >
                            {getInitials(acc.isBranchAccount ? acc.cabang : acc.name)}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-surface-2 ${
                              acc.online ? "bg-emerald-500" : "bg-fg-3/50"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-fg truncate">
                            {acc.isBranchAccount ? `Cabang ${acc.cabang}` : acc.name}
                          </div>
                          <div
                            className={`text-[10px] truncate ${
                              acc.online
                                ? "text-emerald-600 dark:text-emerald-400 font-medium"
                                : "text-fg-3"
                            }`}
                          >
                            {statusSub}
                          </div>
                        </div>
                      </div>
                      {acc.isBranchAccount ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface text-fg-2 tabular shrink-0">
                          {acc.activeTickets} aktif
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/12 text-primary shrink-0">
                          Pusat
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Ringkasan Cepat */}
          <div className="inset-panel p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>Ringkasan Cepat</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-surface shadow-card">
                <div className="text-sm font-bold text-fg tabular">
                  {data.quickInsights.totalCustomersServed}
                </div>
                <div className="text-[10px] text-fg-3 mt-0.5">Pelanggan</div>
              </div>
              <div className="p-2.5 rounded-xl bg-surface shadow-card">
                <div className="text-sm font-bold text-fg tabular">
                  {data.quickInsights.aduanToday}
                </div>
                <div className="text-[10px] text-fg-3 mt-0.5">Hari Ini</div>
              </div>
              <div className="p-2.5 rounded-xl bg-surface shadow-card">
                <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular">
                  {data.quickInsights.resolutionPercent}%
                </div>
                <div className="text-[10px] text-fg-3 mt-0.5">Tuntas</div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenReports}
              className="w-full h-9 rounded-xl bg-fg hover:opacity-90 text-canvas text-xs font-semibold flex items-center justify-center gap-1.5 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" />
              Buka Laporan &amp; Ekspor
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden xl:block shrink-0 h-screen sticky top-0 overflow-hidden transition-[width] duration-250 ease-out ${
          minimized ? "w-0" : "w-[288px]"
        }`}
      >
        {!minimized && renderPanelContent(false)}
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseDrawer}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: 300 }}
              animate={{ x: 0 }}
              exit={{ x: 300 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[300px] max-w-[88vw] h-full"
            >
              {renderPanelContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
