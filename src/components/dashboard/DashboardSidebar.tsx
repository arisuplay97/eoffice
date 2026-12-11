"use client";

import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MapPinned,
  Megaphone,
  Star,
  MessagesSquare,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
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
  onOpenMobile: () => void;
  openInboxCount: number;
  activeTicketsCount: number;
  overdueCount: number;
  coordinationUnread?: number;
  medsosCount?: number;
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
  onOpenMobile,
  openInboxCount,
  activeTicketsCount,
  overdueCount,
  coordinationUnread = 0,
  medsosCount = 0,
  onLogout,
}: DashboardSidebarProps) {
  const isAdmin =
    Boolean(user?.isAdmin) ||
    user?.role === "ADMIN_PUSAT" ||
    user?.role === "SUPER_ADMIN";
  const isSuper = user?.role === "ADMIN_PUSAT" || user?.role === "SUPER_ADMIN";

  const navGroups = [
    {
      label: "Operasional",
      items: [
        {
          id: "dashboard" as const,
          label: "Ringkasan",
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
        {
          id: "coordination" as const,
          label: "Koordinasi Internal",
          icon: MessagesSquare,
          type: "section" as const,
          badge: coordinationUnread > 0 ? coordinationUnread : undefined,
          badgeTone: "accent" as const,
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
        ...(isSuper
          ? [
              {
                id: "medsos" as const,
                label: "Medsos Center",
                icon: Radar,
                type: "section" as const,
                badge: medsosCount > 0 ? medsosCount : undefined,
                badgeTone: "danger" as const,
              },
            ]
          : []),
      ],
    },
    {
      label: "Analitik",
      items: [
        {
          id: "map" as const,
          label: "Peta Aduan",
          icon: MapPinned,
          type: "section" as const,
        },
        ...(isAdmin
          ? [
              {
                id: "feedback" as const,
                label: "Feedback Pelanggan",
                icon: Star,
                type: "section" as const,
              },
            ]
          : []),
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
        {
          id: "tv" as const,
          label: "Mode Layar TV",
          icon: Monitor,
          type: "link" as const,
          href: "/tv",
        },
      ],
    },
    ...(isAdmin
      ? [
          {
            label: "Administrasi",
            items: [
              {
                id: "announcements" as const,
                label: "Pengumuman",
                icon: Megaphone,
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
  ];

  // Bilah menu bawah (HP): empat menu utama + tombol Menu untuk sisanya.
  const operasional = navGroups[0].items;
  const bottomItems = [
    operasional.find((i) => i.id === "dashboard"),
    operasional.find((i) => i.id === "ticketing"),
    operasional.find((i) => i.id === "coordination"),
    operasional.find((i) => i.id === "inbox") ?? navGroups[1].items.find((i) => i.id === "map"),
  ].filter((i): i is NonNullable<typeof i> => Boolean(i));
  const BOTTOM_LABELS: Record<string, string> = {
    dashboard: "Ringkasan",
    ticketing: "Aduan",
    coordination: "Koordinasi",
    inbox: "Chat",
    map: "Peta",
  };
  const menuAktif =
    mobileOpen || !bottomItems.some((i) => i.type === "section" && i.id === activeSection);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-surface border-r border-line select-none w-full">
        {/* Single Unified Header with Brand Logo (64px matching Topbar) */}
        <div
          className={`h-14 border-b border-line flex items-center shrink-0 ${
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
            <span className="flex h-9 w-8 shrink-0 items-center justify-center">
              <Image src="/logo.png" alt="" width={31} height={44} className="h-9 w-auto object-contain dark:hidden" priority />
              <Image src="/logo-white.png" alt="" width={29} height={44} className="hidden h-9 w-auto object-contain dark:block" priority />
            </span>
            {!isCompact && (
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-tight text-fg truncate leading-tight">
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
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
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
                <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-fg-3">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.type === "section" && activeSection === item.id;

                  const inner = (
                    <>
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                          isActive ? "text-primary" : "text-fg-3 group-hover:text-fg-2"
                        }`}
                        strokeWidth={isActive ? 2.2 : 1.9}
                      />
                      {!isCompact && (
                        <span
                          className={`flex-1 text-left truncate text-[13px] ${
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
                          className={`text-[10.5px] font-semibold min-w-[20px] text-center px-1.5 py-0.5 rounded-md tabular ${
                            "badgeTone" in item && item.badgeTone === "danger"
                              ? "bg-rose-500/12 text-rose-500"
                              : "badgeTone" in item && item.badgeTone === "accent"
                              ? "bg-primary text-primary-fg"
                              : "bg-surface-3/80 text-fg-2"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  );

                  const itemClass = `group relative w-full h-9 rounded-lg flex items-center transition-colors ${
                    isCompact ? "justify-center px-0" : "gap-3 px-3"
                  } ${isActive ? "bg-surface-2" : "hover:bg-surface-2/60"}`;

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

        {/* Profil operator + keluar */}
        <div className="p-3 border-t border-line shrink-0">
          {isCompact ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={user?.nama || "Operator"}
                className="w-8 h-8 rounded-full bg-surface-2 text-[11px] font-semibold text-fg flex items-center justify-center border border-line"
              >
                {getInitials(user?.nama)}
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Keluar"
                className="btn-ghost h-9 w-9 p-0 text-fg-3 hover:text-rose-500"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <div className="w-8 h-8 rounded-full bg-surface-2 text-[11px] font-semibold text-fg flex items-center justify-center border border-line shrink-0">
                {getInitials(user?.nama)}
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
                onClick={onLogout}
                title="Keluar"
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
          collapsed ? "w-[68px]" : "w-[248px]"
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
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-x-0 bottom-0 z-10 h-[82dvh] rounded-t-2xl overflow-hidden border-t border-line shadow-2xl"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <nav
        aria-label="Menu utama"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-surface/95 backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = !mobileOpen && item.type === "section" && activeSection === item.id;
            const badge = "badge" in item ? item.badge : undefined;
            const danger = "badgeTone" in item && item.badgeTone === "danger";
            const inner = (
              <>
                <span className="relative">
                  <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.2 : 1.8} />
                  {badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 left-3 min-w-[16px] h-4 px-1 rounded-full text-[9.5px] font-semibold leading-4 text-center tabular ${
                        danger ? "bg-rose-500 text-white" : "bg-primary text-primary-fg"
                      }`}
                    >
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </span>
                <span className="text-[10.5px] font-medium leading-none">
                  {BOTTOM_LABELS[item.id] || item.label}
                </span>
              </>
            );
            const cls = `flex flex-col items-center justify-center gap-1.5 transition-colors ${
              isActive ? "text-primary" : "text-fg-3 active:text-fg"
            }`;
            return item.type === "link" ? (
              <Link key={item.id} href={item.href} className={cls}>
                {inner}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  onCloseMobile();
                  onSelectSection(item.id);
                }}
                className={cls}
              >
                {inner}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Buka semua menu"
            onClick={mobileOpen ? onCloseMobile : onOpenMobile}
            className={`flex flex-col items-center justify-center gap-1.5 transition-colors ${
              menuAktif ? "text-primary" : "text-fg-3 active:text-fg"
            }`}
          >
            <Menu className="w-[21px] h-[21px]" strokeWidth={menuAktif ? 2.2 : 1.8} />
            <span className="text-[10.5px] font-medium leading-none">Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
}
