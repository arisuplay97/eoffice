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
  onOpenExport: () => void;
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
  integrations: "Integrasi API",
  automation: "Otomatisasi",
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
  onOpenExport,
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

  // Cmd+K / Ctrl+K shortcut to focus Global Search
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

  // Close notification dropdown on outside click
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
    <header className="sticky top-0 z-30 h-16 bg-[#121317]/95 backdrop-blur-md border-b border-[#24262F] px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-5 shrink-0">
      {/* Left: Mobile drawer + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden h-9 w-9 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027] flex items-center justify-center transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-[#6B7280] hidden sm:inline font-medium truncate">SIAGA TIARA</span>
          <span className="text-[#4B5563] hidden sm:inline">/</span>
          <span className="font-semibold text-[#F3F4F6] truncate">
            {SECTION_LABELS[activeSection] || "Dashboard"}
          </span>
        </div>
      </div>

      {/* Center: Spacious Modern Global Search */}
      <div className="flex-1 max-w-lg hidden md:block">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari tiket, nama pelanggan, no HP, atau cabang..."
            className="w-full h-10 pl-10 pr-16 rounded-xl bg-[#0D0E11] border border-[#24262F] hover:border-[#323542] focus:border-[#3B82F6] text-[13px] text-[#F3F4F6] placeholder:text-[#6B7280] outline-none transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 p-1 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 px-2 py-0.5 rounded-md bg-[#1B1D24] border border-[#2A2D38] text-[11px] font-mono text-[#6B7280] pointer-events-none">
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Right: Comfortable Proportional Controls (36px buttons, 18px icons) */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"}
          className="h-9 w-9 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>

        {/* Manual Sync / Refresh */}
        <button
          type="button"
          onClick={onRefresh}
          title="Muat ulang data"
          className="h-9 w-9 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          <RefreshCw className={`w-[18px] h-[18px] ${refreshing ? "animate-spin text-[#3B82F6]" : ""}`} />
        </button>

        {/* Notification Center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            title="Notifikasi Aduan Masuk"
            className="relative h-9 w-9 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
          >
            <Bell className="w-[18px] h-[18px]" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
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
                className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-[#24262F] flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#F3F4F6]">
                    Notifikasi Aduan Masuk
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#23252E] text-[#9CA3AF] tabular-nums">
                    {notifications.length} baru
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#24262F]">
                  {notifications.length === 0 ? (
                    <div className="py-8 px-4 text-center text-xs text-[#6B7280]">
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
                        className="w-full text-left px-4 py-3 hover:bg-[#1E2027] transition-colors flex items-start gap-2.5"
                      >
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            n.prioritas === "DARURAT"
                              ? "bg-red-500"
                              : n.prioritas === "TINGGI"
                              ? "bg-amber-500"
                              : "bg-blue-500"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                              {n.id} • {n.namaPelanggan}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9CA3AF] truncate mt-0.5">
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

        {/* Export Button */}
        <button
          type="button"
          onClick={onOpenExport}
          className="h-9 px-3.5 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[13px] font-medium text-[#D1D5DB] hover:text-[#F3F4F6] flex items-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4 text-[#9CA3AF]" />
          <span className="hidden sm:inline">Ekspor</span>
        </button>

        {/* Primary High-Contrast CTA */}
        <button
          type="button"
          onClick={onOpenInputAduan}
          className="h-9 px-3.5 sm:px-4 rounded-lg bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-[13px] font-semibold flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Aduan Baru</span>
        </button>

        {/* Desktop Right Panel Minimize / Expand Toggle */}
        <button
          type="button"
          onClick={onToggleRightPanelDesktop}
          title={rightPanelMinimized ? "Tampilkan Panel Kanan" : "Sembunyikan Panel Kanan"}
          className="hidden xl:flex h-9 w-9 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] items-center justify-center transition-colors"
        >
          {rightPanelMinimized ? (
            <PanelRightOpen className="w-[18px] h-[18px]" />
          ) : (
            <PanelRightClose className="w-[18px] h-[18px]" />
          )}
        </button>

        {/* Mobile/Tablet Right Panel Drawer Toggle */}
        <button
          type="button"
          onClick={onOpenRightPanelMobile}
          title="Buka Panel Informasi"
          className="xl:hidden h-9 w-9 rounded-lg bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          <PanelRightOpen className="w-[18px] h-[18px]" />
        </button>

        {/* User Avatar */}
        <div
          title={user?.nama || "Operator"}
          className="hidden sm:flex h-9 w-9 rounded-full bg-[#24262F] border border-[#323542] text-xs font-semibold text-[#F3F4F6] items-center justify-center shrink-0"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
