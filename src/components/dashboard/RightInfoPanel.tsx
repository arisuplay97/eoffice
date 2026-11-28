"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BadgeCheck,
  Building2,
  Download,
  Monitor,
  PanelRightClose,
  Plus,
  RefreshCw,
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
  const [clockWita, setClockWita] = useState("");

  useEffect(() => {
    const tick = () => {
      try {
        setClockWita(
          new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Makassar",
            hour12: false,
          })
        );
      } catch {
        setClockWita(
          new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        );
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const isAdmin =
    Boolean(user?.isAdmin) ||
    user?.role === "ADMIN_PUSAT" ||
    user?.role === "SUPER_ADMIN";

  const renderPanelContent = (isDrawer: boolean) => {
    if (loading || !data) {
      return (
        <div className="p-4 space-y-4 h-full bg-surface border-l border-line">
          <div className="h-36 skeleton rounded-xl" />
          <div className="h-20 skeleton rounded-xl" />
          <div className="h-60 skeleton rounded-xl" />
        </div>
      );
    }

    const sessions = data.branchSessions || [];
    const visibleSessions =
      sessionFilter === "online" ? sessions.filter((s) => s.online) : sessions;
    const resPct = Math.min(100, Math.max(0, data.quickInsights.resolutionPercent));

    return (
      <div className="flex flex-col h-full bg-surface border-l border-line overflow-y-auto">
        {/* Compact 54px Top Strip */}
        <div className="h-[54px] px-4 border-b border-line flex items-center justify-between shrink-0">
          <span className="text-[12.5px] font-semibold text-fg">Profil &amp; Kehadiran</span>
          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Tutup panel"
              className="btn-ghost h-7 w-7 p-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Ciutkan panel kanan"
              className="btn-ghost h-7 px-2 text-[11px] text-fg-3 hover:text-fg"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
              <span>Ciutkan</span>
            </button>
          )}
        </div>

        <div className="p-3.5 space-y-3 flex-1 flex flex-col">
          {/* 1. Operator Hero (Exact Tessera Aurora Banner + Avatar Overlap) */}
          <div>
            <div className="h-[58px] w-full rounded-xl aurora-banner relative overflow-hidden" />
            <div className="px-1 -mt-5 relative z-10">
              <div className="w-11 h-11 rounded-full bg-surface-2 border-[3px] border-surface text-xs font-bold text-fg flex items-center justify-center shadow-card">
                {getInitials(user?.nama)}
              </div>

              <div className="mt-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-semibold text-fg truncate">
                    {user?.nama || "Operator"}
                  </span>
                  <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[11px] text-fg-3 truncate">
                    @{user?.username || "admin"}
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-[10px] font-semibold text-emerald-500">
                    Online
                  </span>
                </div>
              </div>

              {/* 3 Hairline Micro-Buttons (Tessera Message / Assign / Share style) */}
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenInputAduan}
                  className="btn-outline h-7 text-[11px] px-1.5"
                >
                  <Plus className="w-3 h-3 text-fg-2" />
                  <span>Aduan</span>
                </button>
                <Link
                  href="/tv"
                  className="btn-outline h-7 text-[11px] px-1.5"
                >
                  <Monitor className="w-3 h-3 text-fg-2" />
                  <span>TV</span>
                </Link>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="btn-outline h-7 text-[11px] px-1.5"
                >
                  <RefreshCw className="w-3 h-3 text-fg-2" />
                  <span>Sync</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Two Compact Stat Tiles + Gradient Progress Bar (Tessera Style) */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="inset-panel px-3 py-2.5">
                <div className="text-[10px] text-fg-3">Cabang Aktif</div>
                <div className="text-[13px] font-semibold text-fg tabular mt-0.5">
                  {isAdmin
                    ? `${data.onlineBranchCount} / 12`
                    : `${data.onlineTotalCount} online`}
                </div>
              </div>
              <div className="inset-panel px-3 py-2.5">
                <div className="text-[10px] text-fg-3">Waktu WITA</div>
                <div className="text-[13px] font-semibold text-fg tabular mt-0.5">
                  {clockWita ? `${clockWita} WITA` : "UTC+8"}
                </div>
              </div>
            </div>

            <div className="inset-panel px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-fg-2 font-medium">Rasio Tuntas Layanan</span>
                <span className="font-semibold text-fg tabular">{resPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-3 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${resPct}%` }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-blue-500 to-sky-400"
                />
              </div>
            </div>
          </div>

          {/* 3. REAL ONLINE LOGIN PRESENCE (Clean Hairline Rows) */}
          <div className="space-y-2 flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[12px] font-semibold text-fg flex items-center gap-1.5">
                {isAdmin ? (
                  <Building2 className="w-3.5 h-3.5 text-fg-3" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-fg-3" />
                )}
                {isAdmin ? "Status Login Cabang" : "Operator Cabang"}
              </span>
              {isAdmin && (
                <div className="flex items-center bg-surface-2 rounded-md p-0.5 border border-line text-[10px] shrink-0">
                  <button
                    type="button"
                    onClick={() => setSessionFilter("online")}
                    className={`px-2 py-0.5 rounded font-medium whitespace-nowrap transition-colors ${
                      sessionFilter === "online"
                        ? "bg-surface text-fg shadow-card"
                        : "text-fg-3 hover:text-fg-2"
                    }`}
                  >
                    Online ({data.onlineTotalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionFilter("all")}
                    className={`px-2 py-0.5 rounded font-medium whitespace-nowrap transition-colors ${
                      sessionFilter === "all"
                        ? "bg-surface text-fg shadow-card"
                        : "text-fg-3 hover:text-fg-2"
                    }`}
                  >
                    Semua
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-[color:var(--c-line)] max-h-[210px] overflow-y-auto pr-0.5">
              {visibleSessions.length === 0 ? (
                <div className="py-6 text-center text-xs text-fg-3">
                  {sessionFilter === "online"
                    ? "Belum ada cabang lain yang sedang online."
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
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`w-7 h-7 rounded-lg text-[10px] font-semibold flex items-center justify-center border ${
                              acc.online
                                ? "bg-emerald-500/12 border-emerald-500/25 text-emerald-500"
                                : "bg-surface-2 border-line text-fg-2"
                            }`}
                          >
                            {getInitials(acc.isBranchAccount ? acc.cabang : acc.name)}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-surface ${
                              acc.online ? "bg-emerald-500" : "bg-fg-3/50"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-fg truncate leading-tight">
                            {acc.isBranchAccount ? `Cabang ${acc.cabang}` : acc.name}
                          </div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              acc.online ? "text-emerald-500 font-medium" : "text-fg-3"
                            }`}
                          >
                            {statusSub}
                          </div>
                        </div>
                      </div>
                      {acc.isBranchAccount ? (
                        <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-surface-2 border border-line text-fg-2 tabular shrink-0">
                          {acc.activeTickets}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-500 shrink-0">
                          {ROLE_LABELS.ADMIN_PUSAT.split(" ")[0]}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. Bottom Ambient Recap Card (Exact Tessera "Your week, summarized" Signature) */}
          <div className="rounded-xl border border-line aurora-card p-3.5 space-y-3 mt-auto shrink-0">
            <div className="w-7 h-7 rounded-lg bg-surface/80 border border-line flex items-center justify-center text-fg">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[13px] font-semibold text-fg leading-snug">
                Ringkasan Layanan
              </div>
              <p className="text-[11px] text-fg-2 mt-1 leading-relaxed">
                <strong className="text-fg tabular">{data.quickInsights.aduanToday}</strong> aduan masuk hari ini dari{" "}
                <strong className="text-fg tabular">{data.quickInsights.totalCustomersServed}</strong> pelanggan terlayani.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenReports}
              className="btn-solid w-full h-8 text-[11.5px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Buat Laporan PDF / Excel</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden xl:block shrink-0 h-screen sticky top-0 overflow-hidden transition-[width] duration-200 ease-out ${
          minimized ? "w-0" : "w-[278px]"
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
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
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
