"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Bot,
  Droplets,
  Inbox,
  LayoutDashboard,
  LogOut,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Settings,
  Sun,
  Moon,
  Ticket,
  Trophy,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { DashboardSectionKey, DashboardUser } from "./types";
import { ROLE_LABELS } from "@/lib/constants";

interface DashboardSidebarProps {
  user?: DashboardUser;
  activeSection: DashboardSectionKey;
  onSelectSection: (section: DashboardSectionKey) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  openInboxCount: number;
  activeTicketsCount: number;
  overdueCount: number;
  onOpenInputAduan: () => void;
  onLogout: () => void;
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

export function DashboardSidebar({
  user,
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  openInboxCount,
  activeTicketsCount,
  overdueCount,
  onOpenInputAduan,
  onLogout,
}: DashboardSidebarProps) {
  const { theme, toggleTheme } = useTheme();
  const isAdmin =
    Boolean(user?.isAdmin) ||
    user?.role === "ADMIN_PUSAT" ||
    user?.role === "SUPER_ADMIN";

  const navGroups = [
    {
      label: "Workspace",
      items: [
        {
          id: "dashboard" as const,
          label: "Ringkasan",
          icon: LayoutDashboard,
          iconTone: "text-amber-500",
          type: "section" as const,
        },
        {
          id: "ticketing" as const,
          label: "Daftar Aduan",
          icon: Ticket,
          iconTone: "text-emerald-500",
          type: "section" as const,
          badge: activeTicketsCount > 0 ? activeTicketsCount : undefined,
          badgeTone: overdueCount > 0 ? ("danger" as const) : ("default" as const),
        },
        ...(isAdmin
          ? [
              {
                id: "inbox" as const,
                label: "Chat Pelanggan",
                icon: Inbox,
                iconTone: "text-sky-500",
                type: "link" as const,
                href: "/crm",
                badge: openInboxCount > 0 ? openInboxCount : undefined,
              },
            ]
          : []),
      ],
    },
    {
      label: "Analitik & Cabang",
      items: [
        {
          id: "ranking" as const,
          label: "Ranking Cabang",
          icon: Trophy,
          iconTone: "text-amber-400",
          type: "section" as const,
        },
        {
          id: "reports" as const,
          label: "Laporan & Ekspor",
          icon: BarChart3,
          iconTone: "text-violet-400",
          type: "section" as const,
        },
        {
          id: "tv" as const,
          label: "Mode Layar TV",
          icon: Monitor,
          iconTone: "text-pink-400",
          type: "link" as const,
          href: "/tv",
        },
      ],
    },
    ...(isAdmin
      ? [
          {
            label: "Admin & API",
            items: [
              {
                id: "integrations" as const,
                label: "Integrasi API",
                icon: Plug,
                iconTone: "text-cyan-400",
                type: "section" as const,
              },
              {
                id: "automation" as const,
                label: "Otomatisasi SLA",
                icon: Bot,
                iconTone: "text-rose-400",
                type: "section" as const,
              },
              {
                id: "settings" as const,
                label: "Pengaturan",
                icon: Settings,
                iconTone: "text-zinc-400",
                type: "section" as const,
              },
            ],
          },
        ]
      : []),
  ];

  const railShortcuts = [
    { id: "dashboard" as const, label: "Dashboard", icon: LayoutDashboard, type: "section" as const },
    { id: "ticketing" as const, label: "Daftar Aduan", icon: Ticket, type: "section" as const },
    ...(isAdmin
      ? [{ id: "inbox" as const, label: "Chat Pelanggan", icon: Inbox, type: "link" as const, href: "/crm" }]
      : []),
    { id: "ranking" as const, label: "Ranking Cabang", icon: Trophy, type: "section" as const },
    { id: "reports" as const, label: "Laporan & Ekspor", icon: BarChart3, type: "section" as const },
    { id: "tv" as const, label: "Mode Layar TV", icon: Monitor, type: "link" as const, href: "/tv" },
  ];

  const renderPanelColumn = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-surface border-r border-line select-none w-full">
      {/* Header matching 54px Topbar */}
      <div className="h-[54px] px-3.5 flex items-center justify-between border-b border-line shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {isMobileDrawer && (
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-tight text-fg truncate">
              SIAGA TIARA
            </div>
          </div>
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup navigasi"
            className="btn-ghost h-7 w-7 p-0"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Sembunyikan menu teks"
            className="btn-ghost h-7 w-7 p-0 text-fg-3 hover:text-fg"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Sleek Outlined Quick Action (Tessera "+ New work item" style) */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenInputAduan();
            if (isMobileDrawer) onCloseMobile();
          }}
          className="btn-outline w-full h-8 justify-start px-2.5 text-[12px] font-medium text-fg"
        >
          <Plus className="w-3.5 h-3.5 text-fg-2 shrink-0" />
          <span>Catat aduan baru</span>
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-3">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.type === "section" && activeSection === item.id;

                const inner = (
                  <>
                    <Icon
                      className={`w-[15px] h-[15px] shrink-0 transition-colors ${
                        isActive ? item.iconTone : `${item.iconTone} opacity-75 group-hover:opacity-100`
                      }`}
                    />
                    <span
                      className={`flex-1 text-left truncate text-[12.5px] ${
                        isActive ? "text-fg font-semibold" : "text-fg-2 group-hover:text-fg font-medium"
                      }`}
                    >
                      {item.label}
                    </span>
                    {"badge" in item && item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular ${
                          "badgeTone" in item && item.badgeTone === "danger"
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-surface-3/80 text-fg-2"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                );

                const itemClass = `group w-full h-8 rounded-lg flex items-center gap-2.5 px-2.5 transition-colors border ${
                  isActive
                    ? "bg-surface-2 border-line shadow-card"
                    : "border-transparent hover:bg-surface-2/60"
                }`;

                if (item.type === "link") {
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => isMobileDrawer && onCloseMobile()}
                      className={itemClass}
                    >
                      {inner}
                    </Link>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    className={itemClass}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Operator Strip */}
      <div className="p-2.5 border-t border-line shrink-0">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 bg-surface-2/70 border border-line">
          <div className="relative shrink-0">
            <div className="w-7 h-7 rounded-full bg-surface text-[11px] font-bold text-fg flex items-center justify-center border border-line">
              {getInitials(user?.nama)}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-surface" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold text-fg truncate leading-tight">
              {user?.nama || "Operator"}
            </div>
            <div className="text-[10px] text-fg-3 truncate mt-0.5">
              {user?.cabangNama ||
                (user?.role
                  ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role
                  : "PDAM")}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Keluar sesi"
            className="btn-ghost h-7 w-7 p-0 text-fg-3 hover:text-rose-500 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP DUAL-RAIL SHELL (52px Obsidian Icon Rail + 224px Collapsible Nav) */}
      <aside className="hidden lg:flex shrink-0 h-screen sticky top-0 z-30">
        {/* Far-Left Executive Obsidian Icon Rail */}
        <div className="w-[52px] shrink-0 h-full bg-rail border-r border-white/[0.08] flex flex-col items-center justify-between py-3 select-none">
          <div className="flex flex-col items-center gap-3">
            {/* Brand Mark */}
            <button
              type="button"
              onClick={() => onSelectSection("dashboard")}
              title="SIAGA TIARA — Beranda"
              className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.3)] hover:opacity-95 transition"
            >
              <Droplets className="w-[17px] h-[17px]" />
            </button>

            <div className="w-5 h-px bg-white/[0.08]" />

            {/* Core Shortcuts */}
            <div className="flex flex-col items-center gap-1.5">
              {railShortcuts.map((s) => {
                const Icon = s.icon;
                const active = s.type === "section" && activeSection === s.id;
                const cls = `relative w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                  active
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                }`;

                if (s.type === "link") {
                  return (
                    <Link key={s.id} href={s.href} title={s.label} className={cls}>
                      <Icon className="w-[17px] h-[17px]" />
                    </Link>
                  );
                }

                return (
                  <button
                    key={s.id}
                    type="button"
                    title={s.label}
                    onClick={() => onSelectSection(s.id)}
                    className={cls}
                  >
                    {active && (
                      <span className="absolute -left-[6px] top-2 bottom-2 w-[3px] rounded-r-full bg-sky-400" />
                    )}
                    <Icon className="w-[17px] h-[17px]" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Rail Controls */}
          <div className="flex flex-col items-center gap-1.5">
            {collapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Perluas sidebar menu"
                className="w-9 h-9 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
              >
                <PanelLeftOpen className="w-[17px] h-[17px]" />
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => onSelectSection("settings")}
                title="Pengaturan Sistem"
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                  activeSection === "settings"
                    ? "bg-white/[0.12] text-white"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                <Settings className="w-[17px] h-[17px]" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
              className="w-9 h-9 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
            >
              {theme === "dark" ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar sesi"
              className="w-9 h-9 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
            >
              <LogOut className="w-[16px] h-[16px]" />
            </button>
          </div>
        </div>

        {/* Collapsible Text Navigation Column */}
        <div
          className={`h-full overflow-hidden transition-[width] duration-200 ease-out ${
            collapsed ? "w-0" : "w-[224px]"
          }`}
        >
          {!collapsed && renderPanelColumn(false)}
        </div>
      </aside>

      {/* MOBILE DRAWER */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[264px] max-w-[84vw] h-full"
            >
              {renderPanelColumn(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
