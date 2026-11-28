"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  Download,
  Menu,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { AduanBaru } from "@/hooks/useAduanBaru";
import type { DashboardSectionKey, DashboardUser } from "./types";

interface DashboardTopbarProps {
  user?: DashboardUser;
  activeSection: DashboardSectionKey;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenMobileMenu: () => void;
  rightPanelMinimized: boolean;
  onToggleRightPanelDesktop: () => void;
  onOpenRightPanelMobile: () => void;
  onOpenReports: () => void;
  onOpenInputAduan: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  notifications: AduanBaru[];
  onSelectNotification: (aduanId: string) => void;
}

const SECTION_LABELS: Record<DashboardSectionKey, string> = {
  dashboard: "Dashboard",
  ticketing: "Daftar Aduan",
  ranking: "Ranking Cabang",
  reports: "Laporan & Ekspor",
  integrations: "Integrasi API",
  automation: "Otomatisasi",
  settings: "Pengaturan Sistem",
};

export function DashboardTopbar({
  user,
  activeSection,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  rightPanelMinimized,
  onToggleRightPanelDesktop,
  onOpenRightPanelMobile,
  onOpenReports,
  onOpenInputAduan,
  onRefresh,
  refreshing,
  notifications,
  onSelectNotification,
}: DashboardTopbarProps) {
  const { theme, toggleTheme } = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    if (notifOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [notifOpen]);

  const initials = (user?.nama || "OP")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <header className="sticky top-0 z-30 h-16 bg-surface/85 backdrop-blur-md border-b border-line px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-5 shrink-0">
      {/* Left: Mobile drawer + Breadcrumb */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm whitespace-nowrap">
          <span className="text-fg-3 hidden 2xl:inline font-medium">SIAGA TIARA</span>
          <span className="text-fg-3/50 hidden 2xl:inline">/</span>
          <span className="font-semibold text-fg">
            {SECTION_LABELS[activeSection] || "Dashboard"}
          </span>
        </div>
      </div>

      {/* Center: Spacious Pill Search Input */}
      <div className="flex-1 min-w-[200px] max-w-md hidden md:block">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-fg-3 absolute left-3.5 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari tiket, pelanggan, atau cabang..."
            className="w-full h-10 pl-10 pr-14 rounded-xl bg-surface-2 text-[13px] text-fg placeholder:text-fg-3 outline-none ring-1 ring-inset ring-transparent focus:bg-surface focus:ring-2 focus:ring-primary/40 transition"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 p-1 rounded-lg text-fg-3 hover:text-fg hover:bg-surface-3"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 px-2 py-0.5 rounded-md bg-surface text-[11px] font-mono text-fg-3 shadow-card pointer-events-none">
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Right: Clean Tonal Action Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"}
          className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
        >
          {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Muat ulang data"
          className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
        >
          <RefreshCw className={`w-[18px] h-[18px] ${refreshing ? "animate-spin text-primary" : ""}`} />
        </button>

        {/* Notification Center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            title="Notifikasi Aduan Masuk"
            className="relative h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
          >
            <Bell className="w-[18px] h-[18px]" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular">
                {notifications.length > 9 ? "9+" : notifications.length}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-surface shadow-pop overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-line flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-fg">
                    Notifikasi Aduan Masuk
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-2 text-fg-2 tabular">
                    {notifications.length} baru
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[color:var(--c-line)]">
                  {notifications.length === 0 ? (
                    <div className="py-8 px-4 text-center text-xs text-fg-3">
                      Semua aduan masuk telah ditangani.
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectNotification(n.id);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-surface-2 transition-colors flex items-start gap-2.5"
                      >
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            n.prioritas === "DARURAT"
                              ? "bg-rose-500"
                              : n.prioritas === "TINGGI"
                              ? "bg-amber-500"
                              : "bg-primary"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-fg truncate">
                            {n.id} • {n.namaPelanggan}
                          </div>
                          <p className="text-[11px] text-fg-2 truncate mt-0.5">
                            {n.cabangNama} — {n.keterangan}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Reports Shortcut */}
        <button
          type="button"
          onClick={onOpenReports}
          title="Laporan & Ekspor"
          className="h-9 px-2.5 2xl:px-3.5 rounded-xl bg-surface-2 hover:bg-surface-3 text-[13px] font-medium text-fg flex items-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4 text-fg-2" />
          <span className="hidden 2xl:inline">Laporan</span>
        </button>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onOpenInputAduan}
          className="h-9 px-3.5 sm:px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-[13px] font-semibold flex items-center gap-1.5 shadow-card transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Aduan Baru</span>
        </button>

        {/* Desktop Right Panel Minimize / Expand */}
        <button
          type="button"
          onClick={onToggleRightPanelDesktop}
          title={rightPanelMinimized ? "Tampilkan Panel Kanan" : "Sembunyikan Panel Kanan"}
          className="hidden xl:flex h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg items-center justify-center transition-colors"
        >
          {rightPanelMinimized ? (
            <PanelRightOpen className="w-[18px] h-[18px]" />
          ) : (
            <PanelRightClose className="w-[18px] h-[18px]" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenRightPanelMobile}
          title="Buka Panel Informasi"
          className="xl:hidden h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
        >
          <PanelRightOpen className="w-[18px] h-[18px]" />
        </button>

        <div
          title={user?.nama || "Operator"}
          className="hidden sm:flex h-9 w-9 rounded-full bg-surface-2 text-xs font-bold text-fg items-center justify-center shrink-0"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
