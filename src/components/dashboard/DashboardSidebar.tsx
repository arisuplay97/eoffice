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
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Settings,
  Sun,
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
  onOpenInputAduan?: () => void;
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
                iconTone: "text-fg-2",
                type: "section" as const,
              },
            ],
          },
        ]
      : []),
  ];

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-surface border-r border-line select-none w-full">
        {/* Single Unified Header with Brand Logo (64px matching Topbar) */}
        <div
          className={`h-16 border-b border-line flex items-center shrink-0 ${
            isCompact ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelectSection("dashboard");
              if (isMobileDrawer) onCloseMobile();
            }}
            title="SIAGA TIARA"
            className="flex items-center gap-3 min-w-0 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-[0_2px_12px_rgba(56,189,248,0.28)]">
              <Droplets className="w-[18px] h-[18px]" />
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <div className="text-[14.5px] font-bold tracking-tight text-fg truncate leading-tight">
                  SIAGA TIARA
                </div>
                <div className="text-[11px] text-fg-3 truncate mt-0.5">
                  PDAM Lombok Tengah
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup navigasi"
              className="btn-ghost h-8 w-8 p-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Ciutkan sidebar"
                className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-fg shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Groups (Comfortable Proportions, Zero "+ Catat aduan baru" Duplication) */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {isCompact && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Perluas sidebar"
                className="btn-outline h-9 w-9 p-0 text-fg-2 hover:text-fg"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          {navGroups.map((group) => (
            <div key={group.label}>
              {!isCompact && (
                <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                  {group.label}
                </div>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.type === "section" && activeSection === item.id;

                  const inner = (
                    <>
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                          isActive
                            ? item.iconTone
                            : `${item.iconTone} opacity-80 group-hover:opacity-100`
                        }`}
                      />
                      {!isCompact && (
                        <span
                          className={`flex-1 text-left truncate text-[13.5px] ${
                            isActive
                              ? "text-fg font-semibold"
                              : "text-fg-2 group-hover:text-fg font-medium"
                          }`}
                        >
                          {item.label}
                        </span>
                      )}
                      {!isCompact && "badge" in item && item.badge !== undefined && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md tabular ${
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

                  const itemClass = `group w-full h-10 rounded-xl flex items-center transition-colors border ${
                    isCompact ? "justify-center px-0" : "gap-3 px-3.5"
                  } ${
                    isActive
                      ? "bg-surface-2 border-line shadow-card"
                      : "border-transparent hover:bg-surface-2/60"
                  }`;

                  if (item.type === "link") {
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        title={isCompact ? item.label : undefined}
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
                      title={isCompact ? item.label : undefined}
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

        {/* Bottom Operator Profile + Theme & Logout */}
        <div className="p-3 border-t border-line shrink-0">
          {isCompact ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
                className="btn-outline h-9 w-9 p-0"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4 text-fg-2" />
                ) : (
                  <Moon className="w-4 h-4 text-fg-2" />
                )}
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Keluar sesi"
                className="btn-ghost h-9 w-9 p-0 text-fg-3 hover:text-rose-500"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 bg-surface-2/70 border border-line">
              <div className="relative shrink-0">
                <div className="w-8 h-8 rounded-full bg-surface text-xs font-bold text-fg flex items-center justify-center border border-line">
                  {getInitials(user?.nama)}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-fg truncate leading-tight">
                  {user?.nama || "Operator"}
                </div>
                <div className="text-[11px] text-fg-3 truncate mt-0.5">
                  {user?.cabangNama ||
                    (user?.role
                      ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role
                      : "PDAM")}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
                className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-fg shrink-0"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Keluar sesi"
                className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-rose-500 shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 z-30 transition-[width] duration-200 ease-out ${
          collapsed ? "w-[74px]" : "w-[260px]"
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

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
              initial={{ x: -275 }}
              animate={{ x: 0 }}
              exit={{ x: -275 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[270px] max-w-[85vw] h-full"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
