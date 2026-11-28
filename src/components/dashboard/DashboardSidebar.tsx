"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Headphones,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Monitor,
  Plug,
  Plus,
  Settings,
  Ticket,
  Users,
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
  onOpenExport: () => void;
  onOpenSettings: () => void;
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
  onOpenExport,
  onOpenSettings,
  onLogout,
}: DashboardSidebarProps) {
  const canManageSettings =
    user?.role === "ADMIN_PUSAT" || user?.role === "SUPER_ADMIN";

  const navGroups = [
    {
      label: "Main",
      items: [
        {
          id: "dashboard" as const,
          label: "Dashboard",
          icon: LayoutDashboard,
          type: "section" as const,
        },
        {
          id: "inbox" as const,
          label: "Inbox",
          icon: Inbox,
          type: "link" as const,
          href: "/crm",
          badge: openInboxCount > 0 ? openInboxCount : undefined,
        },
        {
          id: "conversations" as const,
          label: "Conversations",
          icon: MessageSquare,
          type: "section" as const,
        },
        {
          id: "customers" as const,
          label: "Customers",
          icon: Users,
          type: "section" as const,
        },
        {
          id: "ticketing" as const,
          label: "Ticketing",
          icon: Ticket,
          type: "section" as const,
          badge: activeTicketsCount > 0 ? activeTicketsCount : undefined,
          badgeTone: overdueCount > 0 ? ("danger" as const) : ("default" as const),
        },
      ],
    },
    {
      label: "Operations",
      items: [
        {
          id: "agents" as const,
          label: "Agents",
          icon: Headphones,
          type: "section" as const,
        },
        {
          id: "reports" as const,
          label: "Reports & Analytics",
          icon: BarChart3,
          type: "action" as const,
          onClick: onOpenExport,
        },
        {
          id: "integrations" as const,
          label: "Integrations",
          icon: Plug,
          type: "section" as const,
        },
        {
          id: "automation" as const,
          label: "Automation",
          icon: Bot,
          type: "section" as const,
        },
      ],
    },
    {
      label: "System",
      items: [
        {
          id: "tv" as const,
          label: "TV Display Mode",
          icon: Monitor,
          type: "link" as const,
          href: "/tv",
        },
        ...(canManageSettings
          ? [
              {
                id: "settings" as const,
                label: "Settings",
                icon: Settings,
                type: "action" as const,
                onClick: onOpenSettings,
              },
            ]
          : []),
      ],
    },
  ];

  const renderNavBody = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-[#121317] border-r border-[#24262F] select-none">
        {/* Brand Header */}
        <div className="h-[52px] px-3 flex items-center justify-between border-b border-[#24262F] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#3B82F6] flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4 text-white" />
            </div>
            {!compact && (
              <div className="min-w-0">
                <div className="text-[13px] font-semibold tracking-tight text-[#F3F4F6] truncate">
                  SIAGA TIARA
                </div>
                <div className="text-[10px] text-[#6B7280] truncate leading-snug">
                  PDAM Lombok Tengah
                </div>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              onClick={onCloseMobile}
              aria-label="Tutup navigasi"
              className="p-1.5 rounded-md text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onToggleCollapse}
              title={compact ? "Perluas sidebar" : "Ciutkan sidebar"}
              className="p-1 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027] transition-colors"
            >
              {compact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Quick Create Action (matching Tessera "+ New work item") */}
        <div className="px-2.5 pt-3 pb-2 shrink-0">
          <button
            onClick={() => {
              onOpenInputAduan();
              if (isMobileDrawer) onCloseMobile();
            }}
            title="Input Aduan Baru"
            className={`w-full h-8 rounded-md bg-[#1B1D24] hover:bg-[#23252E] border border-[#2B2D38] text-[#F3F4F6] text-xs font-medium flex items-center transition-colors ${
              compact ? "justify-center px-0" : "justify-start gap-2 px-2.5"
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
            {!compact && <span>New Ticket</span>}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!compact && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.type === "section" && activeSection === item.id;

                  const inner = (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId={isMobileDrawer ? "sidebar-active-mobile" : "sidebar-active-desktop"}
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-md bg-[#1E2027] border border-[#2B2E3A]"
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-4 h-4 shrink-0 transition-colors ${
                          isActive ? "text-[#3B82F6]" : "text-[#6B7280] group-hover:text-[#D1D5DB]"
                        }`}
                      />
                      {!compact && (
                        <span
                          className={`relative z-10 flex-1 text-left truncate text-[13px] ${
                            isActive ? "text-[#F3F4F6] font-medium" : "text-[#9CA3AF] group-hover:text-[#F3F4F6]"
                          }`}
                        >
                          {item.label}
                        </span>
                      )}
                      {!compact && "badge" in item && item.badge !== undefined && (
                        <span
                          className={`relative z-10 text-[11px] font-medium px-1.5 py-0.5 rounded tabular-nums ${
                            "badgeTone" in item && item.badgeTone === "danger"
                              ? "bg-red-500/15 text-red-400"
                              : "bg-[#24262F] text-[#9CA3AF]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  );

                  const baseClass = `group relative w-full h-8 rounded-md flex items-center transition-colors ${
                    compact ? "justify-center px-0" : "gap-2.5 px-2.5"
                  } ${isActive ? "" : "hover:bg-[#191B21]"}`;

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

                  if (item.type === "action") {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={compact ? item.label : undefined}
                        onClick={() => {
                          item.onClick();
                          if (isMobileDrawer) onCloseMobile();
                        }}
                        className={baseClass}
                      >
                        {inner}
                      </button>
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
        <div className="p-2.5 border-t border-[#24262F] shrink-0">
          <div
            className={`flex items-center rounded-md p-1.5 bg-[#17181D] border border-[#24262F] ${
              compact ? "justify-center" : "gap-2.5"
            }`}
          >
            <div className="relative shrink-0">
              <div className="w-7 h-7 rounded-full bg-[#24262F] border border-[#323542] text-[11px] font-semibold text-[#F3F4F6] flex items-center justify-center">
                {getInitials(user?.nama)}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[#17181D]" />
            </div>
            {!compact && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[#F3F4F6] truncate">
                  {user?.nama || "Operator"}
                </div>
                <div className="text-[10px] text-[#6B7280] truncate">
                  {user?.cabangNama || (user?.role ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role : "PDAM")}
                </div>
              </div>
            )}
            {!compact && (
              <button
                onClick={onLogout}
                title="Keluar sesi"
                className="p-1 rounded text-[#6B7280] hover:text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed-Width Collapsible Sidebar (236px or 64px) */}
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ease-out ${
          collapsed ? "w-[64px]" : "w-[236px]"
        }`}
      >
        {renderNavBody(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/70"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[256px] max-w-[85vw] h-full"
            >
              {renderNavBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
