"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Inbox,
  LayoutDashboard,
  LogOut,
  Monitor,
  Plug,
  Plus,
  Settings,
  Ticket,
  Trophy,
  X,
} from "lucide-react";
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
  const isAdmin =
    Boolean(user?.isAdmin) ||
    user?.role === "ADMIN_PUSAT" ||
    user?.role === "SUPER_ADMIN";

  const navGroups = [
    {
      label: "Utama",
      items: [
        {
          id: "dashboard" as const,
          label: "Dashboard",
          icon: LayoutDashboard,
          type: "section" as const,
        },
        {
          id: "ticketing" as const,
          label: "Daftar Aduan",
          icon: Ticket,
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
                type: "link" as const,
                href: "/crm",
                badge: openInboxCount > 0 ? openInboxCount : undefined,
              },
            ]
          : []),
      ],
    },
    {
      label: "Operasional",
      items: [
        {
          id: "ranking" as const,
          label: "Ranking Cabang",
          icon: Trophy,
          type: "section" as const,
        },
        {
          id: "reports" as const,
          label: "Laporan & Ekspor",
          icon: BarChart3,
          type: "section" as const,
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
                type: "section" as const,
              },
              {
                id: "automation" as const,
                label: "Otomatisasi",
                icon: Bot,
                type: "section" as const,
              },
              {
                id: "settings" as const,
                label: "Pengaturan",
                icon: Settings,
                type: "section" as const,
              },
            ],
          },
        ]
      : []),
    {
      label: "Tampilan",
      items: [
        {
          id: "tv" as const,
          label: "Mode Layar TV",
          icon: Monitor,
          type: "link" as const,
          href: "/tv",
        },
      ],
    },
  ];

  const renderNavBody = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-surface border-r border-line select-none">
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-line shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-fg flex items-center justify-center shrink-0 shadow-card">
              <Droplets className="w-5 h-5" />
            </div>
            {!compact && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-fg truncate">
                  SIAGA TIARA
                </div>
                <div className="text-[11px] text-fg-3 truncate">
                  PDAM Lombok Tengah
                </div>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              onClick={onCloseMobile}
              aria-label="Tutup navigasi"
              className="h-8 w-8 rounded-lg text-fg-2 hover:text-fg hover:bg-surface-2 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onToggleCollapse}
              title={compact ? "Perluas sidebar" : "Ciutkan sidebar"}
              className="h-8 w-8 rounded-lg text-fg-3 hover:text-fg hover:bg-surface-2 flex items-center justify-center transition-colors"
            >
              {compact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Quick Create Action */}
        <div className="px-3 pt-4 pb-2 shrink-0">
          <button
            onClick={() => {
              onOpenInputAduan();
              if (isMobileDrawer) onCloseMobile();
            }}
            title="Catat Aduan Baru"
            className={`w-full h-10 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-[13px] font-semibold flex items-center transition-colors shadow-card ${
              compact ? "justify-center px-0" : "justify-center gap-2 px-3.5"
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!compact && <span>Aduan Baru</span>}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!compact && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-fg-3">
                  {group.label}
                </div>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.type === "section" && activeSection === item.id;

                  const inner = (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId={isMobileDrawer ? "sidebar-active-mobile" : "sidebar-active-desktop"}
                          transition={{ type: "spring", stiffness: 450, damping: 36 }}
                          className="absolute inset-0 rounded-xl bg-primary/10"
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors ${
                          isActive ? "text-primary" : "text-fg-3 group-hover:text-fg-2"
                        }`}
                      />
                      {!compact && (
                        <span
                          className={`relative z-10 flex-1 text-left truncate text-[13px] ${
                            isActive ? "text-primary font-semibold" : "text-fg-2 group-hover:text-fg font-medium"
                          }`}
                        >
                          {item.label}
                        </span>
                      )}
                      {!compact && "badge" in item && item.badge !== undefined && (
                        <span
                          className={`relative z-10 text-[11px] font-semibold px-2 py-0.5 rounded-full tabular ${
                            "badgeTone" in item && item.badgeTone === "danger"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              : isActive
                              ? "bg-primary/15 text-primary"
                              : "bg-surface-2 text-fg-2"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  );

                  const baseClass = `group relative w-full h-10 rounded-xl flex items-center transition-colors ${
                    compact ? "justify-center px-0" : "gap-3 px-3"
                  } ${isActive ? "" : "hover:bg-surface-2"}`;

                  if (item.type === "link") {
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        title={compact ? item.label : undefined}
                        onClick={() => isMobileDrawer && onCloseMobile()}
                        className={baseClass}
                      >
                        {inner}
                      </Link>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={compact ? item.label : undefined}
                      onClick={() => {
                        onSelectSection(item.id);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      className={baseClass}
                    >
                      {inner}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Operator Profile */}
        <div className="p-3 border-t border-line shrink-0">
          <div
            className={`flex items-center rounded-xl p-2 bg-surface-2 ${
              compact ? "justify-center" : "gap-2.5"
            }`}
          >
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-surface text-xs font-bold text-fg flex items-center justify-center shadow-card">
                {getInitials(user?.nama)}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-surface-2" />
            </div>
            {!compact && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-fg truncate">
                  {user?.nama || "Operator"}
                </div>
                <div className="text-[11px] text-fg-3 truncate">
                  {user?.cabangNama ||
                    (user?.role
                      ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role
                      : "PDAM")}
                </div>
              </div>
            )}
            {!compact && (
              <button
                onClick={onLogout}
                title="Keluar sesi"
                className="h-8 w-8 rounded-lg text-fg-3 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ease-out ${
          collapsed ? "w-[74px]" : "w-[252px]"
        }`}
      >
        {renderNavBody(false)}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[268px] max-w-[85vw] h-full"
            >
              {renderNavBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
