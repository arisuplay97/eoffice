"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  Download,
  Menu,
  Moon,
  PanelRight,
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
  onToggleRightPanel: () => void;
  onOpenExport: () => void;
  onOpenInputAduan: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  notifications: AduanBaru[];
  onSelectNotification: (aduanId: string) => void;
}

const SECTION_LABELS: Record<DashboardSectionKey, string> = {
  dashboard: "Dashboard",
  conversations: "Conversations",
  customers: "Customers",
  ticketing: "Ticketing / Aduan",
  agents: "Agents",
  reports: "Reports & Analytics",
  integrations: "Integrations",
  automation: "Automation",
};

export function DashboardTopbar({
  user,
  activeSection,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onToggleRightPanel,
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
    <header className="sticky top-0 z-30 h-[52px] bg-[#121317]/95 backdrop-blur-sm border-b border-[#24262F] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
      {/* Left: Mobile drawer + Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-1.5 rounded-md text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027] transition-colors"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 text-[13px] min-w-0">
          <span className="text-[#6B7280] hidden sm:inline truncate">SIAGA TIARA</span>
          <span className="text-[#4B5563] hidden sm:inline">/</span>
          <span className="font-medium text-[#F3F4F6] truncate">
            {SECTION_LABELS[activeSection] || "Dashboard"}
          </span>
        </div>
      </div>

      {/* Center: Global Search (Tessera-style crisp centered input) */}
      <div className="flex-1 max-w-md hidden md:block">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tickets, customers, phone, or branch..."
            className="w-full h-8 pl-8 pr-14 rounded-md bg-[#0D0E11] border border-[#24262F] hover:border-[#323542] focus:border-[#3B82F6] text-xs text-[#F3F4F6] placeholder:text-[#6B7280] outline-none transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2 p-0.5 text-[#6B7280] hover:text-[#F3F4F6]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2 px-1.5 py-0.5 rounded bg-[#1B1D24] border border-[#2A2D38] text-[10px] font-mono text-[#6B7280] pointer-events-none">
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Right: Status, Refresh, Notifications, Export, Primary CTA, Right Panel toggle */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Live System Status Pill */}
        <div className="hidden sm:flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[#17181D] border border-[#24262F] text-[11px] font-medium text-[#D1D5DB]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-live-dot" />
          <span>Online</span>
        </div>

        {/* Theme Switcher (Dark Graphite <-> Light SaaS) */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Beralih ke Light Mode" : "Beralih ke Dark Mode"}
          className="h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#24262F] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Muat ulang data"
          className="h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#24262F] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#3B82F6]" : ""}`} />
        </button>

        {/* Notification Center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            title="Pusat Notifikasi Aduan Baru"
            className="relative h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#24262F] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
          >
            <Bell className="w-3.5 h-3.5" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-[9px] font-semibold text-white flex items-center justify-center tabular-nums">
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
                className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden z-50"
              >
                <div className="px-3.5 py-2.5 border-b border-[#24262F] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F3F4F6]">
                    Pending Notifications
                  </span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#23252E] text-[#9CA3AF] tabular-nums">
                    {notifications.length} open
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#24262F]">
                  {notifications.length === 0 ? (
                    <div className="py-8 px-4 text-center text-xs text-[#6B7280]">
                      All incoming tickets have been handled.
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
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#1E2027] transition-colors flex items-start gap-2.5"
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
                            <span className="text-xs font-medium text-[#F3F4F6] truncate">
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

        {/* Export Button (Tessera top-right flat outlined button) */}
        <button
          type="button"
          onClick={onOpenExport}
          className="h-7 px-2.5 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#24262F] text-xs font-medium text-[#D1D5DB] hover:text-[#F3F4F6] flex items-center gap-1.5 transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[#9CA3AF]" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {/* Primary High-Contrast CTA (Tessera white top-right button) */}
        <button
          type="button"
          onClick={onOpenInputAduan}
          className="h-7 px-2.5 sm:px-3 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden xs:inline sm:inline">New Ticket</span>
        </button>

        {/* Toggle Right Panel on < xl screens */}
        <button
          type="button"
          onClick={onToggleRightPanel}
          title="Panel Informasi"
          className="xl:hidden h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#24262F] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>

        {/* Compact User Avatar */}
        <div
          title={user?.nama || "Operator"}
          className="hidden sm:flex w-7 h-7 rounded-full bg-[#24262F] border border-[#323542] text-[10px] font-semibold text-[#F3F4F6] items-center justify-center shrink-0"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
