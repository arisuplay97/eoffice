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
  automation: "Otomatisasi SLA",
  settings: "Pengaturan Sistem",
};

export function DashboardTopbar({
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

  return (
    <header className="sticky top-0 z-20 h-[54px] bg-surface/90 backdrop-blur-md border-b border-line px-4 sm:px-5 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Mobile Trigger + Clean Breadcrumb */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden btn-outline h-8 w-8 p-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 text-[13px] whitespace-nowrap">
          <span className="text-fg-3 hidden sm:inline">SIAGA TIARA</span>
          <span className="text-fg-3/50 hidden sm:inline">/</span>
          <span className="font-semibold text-fg">
            {SECTION_LABELS[activeSection] || "Dashboard"}
          </span>
        </div>
      </div>

      {/* Center: Compact Command Search Input (Tessera style) */}
      <div className="flex-1 min-w-[180px] max-w-[380px] hidden md:block">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-fg-3 absolute left-3 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari tiket, pelanggan, cabang..."
            className="w-full h-8 pl-8 pr-12 rounded-lg bg-surface-2/80 border border-line text-[12.5px] text-fg placeholder:text-fg-3 outline-none transition-all hover:border-line-strong focus:bg-surface focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 p-0.5 rounded text-fg-3 hover:text-fg"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2 px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-mono text-fg-3 pointer-events-none">
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Right: Crisp Hairline Outline Controls + 1 Monochrome Solid CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenReports}
          title="Laporan & Ekspor"
          className="btn-outline h-8 px-2.5 hidden sm:inline-flex"
        >
          <Download className="w-3.5 h-3.5 text-fg-2" />
          <span className="hidden xl:inline">Ekspor</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Muat ulang data"
          className="btn-outline h-8 w-8 p-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-fg-2 ${refreshing ? "animate-spin text-primary" : ""}`} />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          className="lg:hidden btn-outline h-8 w-8 p-0"
        >
          {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-fg-2" /> : <Moon className="w-3.5 h-3.5 text-fg-2" />}
        </button>

        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            title="Notifikasi Aduan Masuk"
            className="relative btn-outline h-8 w-8 p-0"
          >
            <Bell className="w-3.5 h-3.5 text-fg-2" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[9px] font-bold text-white flex items-center justify-center tabular">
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
                className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-surface border border-line-strong shadow-pop overflow-hidden z-50"
              >
                <div className="px-4 py-2.5 border-b border-line flex items-center justify-between">
                  <span className="text-xs font-semibold text-fg">Aduan Baru Masuk</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface-2 text-fg-2 tabular">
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
                        className="w-full text-left px-4 py-2.5 hover:bg-surface-2/80 transition-colors flex items-start gap-2.5"
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                            n.prioritas === "DARURAT"
                              ? "bg-rose-500"
                              : n.prioritas === "TINGGI"
                              ? "bg-amber-500"
                              : "bg-sky-500"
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

        {/* High-Contrast Monochrome Primary CTA (White in Dark / Obsidian in Light) */}
        <button
          type="button"
          onClick={onOpenInputAduan}
          className="btn-solid h-8 px-3"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Aduan Baru</span>
        </button>

        {/* Right Panel Toggle */}
        <button
          type="button"
          onClick={onToggleRightPanelDesktop}
          title={rightPanelMinimized ? "Tampilkan Panel Kanan" : "Sembunyikan Panel Kanan"}
          className="hidden xl:inline-flex btn-outline h-8 w-8 p-0"
        >
          {rightPanelMinimized ? (
            <PanelRightOpen className="w-3.5 h-3.5 text-fg-2" />
          ) : (
            <PanelRightClose className="w-3.5 h-3.5 text-fg-2" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenRightPanelMobile}
          title="Buka Panel Informasi"
          className="xl:hidden btn-outline h-8 w-8 p-0"
        >
          <PanelRightOpen className="w-3.5 h-3.5 text-fg-2" />
        </button>
      </div>
    </header>
  );
}
