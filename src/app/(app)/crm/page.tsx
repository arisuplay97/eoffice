"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  FileText,
  Info,
  LayoutDashboard,
  MessageSquare,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Phone,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Sun,
  Ticket,
  Trophy,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import ModalDetailAduan from "@/components/ModalDetailAduan";

type ChannelKey = "ALL" | "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE";
type StatusFilterKey = "ALL" | "OPEN" | "IN_PROGRESS" | "RESOLVED";

interface CrmQueueItem {
  id: string;
  phone: string;
  nama: string;
  aduanId: string | null;
  channel: "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE";
  status: string;
  assignedTo: string | null;
  unreadCount: number;
  context: string | null;
  lastCustomerMessage: string | null;
  lastCustomerAt: string | null;
  lastAdminMessage: string | null;
  lastAdminAt: string | null;
  windowExpiresAt: string | null;
  updatedAt: string;
  messages?: Array<{
    id: string;
    sender: string;
    message: string;
    createdAt: string;
  }>;
}

interface CrmMessageItem {
  id: string;
  queueId: string;
  sender: string;
  isOutgoing?: boolean;
  message: string;
  mediaUrl: string | null;
  createdAt: string;
}

interface LinkedAduanInfo {
  id: string;
  status: string;
  prioritas: string;
  jenisGangguan: string;
  noPelanggan: string;
  wilayah: string;
  waktuMasuk: string;
  cabang: { nama: string; kode: string };
}

/* Authentic, crisp channel glyph icons (zero generic slop) */
function ChannelGlyph({
  channel,
  className = "w-3.5 h-3.5",
}: {
  channel: "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE";
  className?: string;
}) {
  if (channel === "WHATSAPP") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 13.97c-.24.68-1.41 1.31-1.95 1.39-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.83 2.02.9 2.17.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.26 1.64 2.04 1.13 1 2.08 1.31 2.38 1.46.29.15.46.12.63-.07.17-.2.73-.85.93-1.14.19-.29.39-.24.66-.15.27.1 1.7.8 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
      </svg>
    );
  }
  if (channel === "INSTAGRAM") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
      </svg>
    );
  }
  if (channel === "FACEBOOK") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 2C6.48 2 2 6.14 2 11.25c0 2.91 1.46 5.51 3.74 7.21V22l3.42-1.88c.91.25 1.86.38 2.84.38 5.52 0 10-4.14 10-9.25S17.52 2 12 2m1 12.45-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8Z" />
      </svg>
    );
  }
  return <Smartphone className={className} />;
}

const CHANNEL_META: Record<
  "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE",
  {
    label: string;
    shortLabel: string;
    badgeBg: string;
    softPill: string;
    senderText: string;
  }
> = {
  WHATSAPP: {
    label: "WhatsApp",
    shortLabel: "WA",
    badgeBg: "bg-[#22C55E] text-white",
    softPill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
    senderText: "text-emerald-600 dark:text-emerald-400",
  },
  INSTAGRAM: {
    label: "Instagram DM",
    shortLabel: "IG",
    badgeBg: "bg-[#E1306C] text-white",
    softPill: "bg-pink-50 text-pink-700 dark:bg-pink-500/15 dark:text-pink-400",
    senderText: "text-pink-600 dark:text-pink-400",
  },
  FACEBOOK: {
    label: "Facebook Messenger",
    shortLabel: "FB",
    badgeBg: "bg-[#0084FF] text-white",
    softPill: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
    senderText: "text-blue-600 dark:text-blue-400",
  },
  MOBILE: {
    label: "Tiara Mobile",
    shortLabel: "App",
    badgeBg: "bg-[#0EA5E9] text-white",
    softPill: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
    senderText: "text-sky-600 dark:text-sky-400",
  },
};

const AVATAR_PALETTES = [
  "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
];

function getAvatarTone(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

function getInitials(name?: string) {
  if (!name) return "PL";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function formatShortTime(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "baru";
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}j`;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function formatBubbleTime(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDateDivider(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Hari ini";
  const now = new Date();
  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isSameDay) {
    return `Hari ini, ${d.toLocaleDateString("id-ID", { day: "numeric", month: "long" })}`;
  }
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
}

function cleanDisplayHandle(phone: string) {
  return phone.replace(/^(fb|ig|mobile|app):/i, "");
}

const QUICK_TEMPLATES = [
  {
    title: "Konfirmasi Diterima",
    text: "Halo, terima kasih telah menghubungi PERUMDAM Tirta Ardhia Rinjani. Laporan Anda sudah kami terima dan sedang diproses oleh tim terkait.",
  },
  {
    title: "Teknisi Menuju Lokasi",
    text: "Petugas teknisi cabang sedang menuju ke lokasi Anda untuk melakukan pemeriksaan dan penanganan gangguan.",
  },
  {
    title: "Minta No. Pelanggan",
    text: "Mohon bantuannya untuk menginformasikan Nomor Pelanggan (SR) dan patokan alamat lokasi agar tim kami dapat segera menindaklanjuti.",
  },
  {
    title: "Penanganan Selesai",
    text: "Penanganan gangguan telah selesai dilakukan dan aliran air sudah kembali normal. Terima kasih atas kesabaran Anda.",
  },
];

export default function CrmPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();

  const [queues, setQueues] = useState<CrmQueueItem[]>([]);
  const [channelCounts, setChannelCounts] = useState({
    ALL: 0,
    WHATSAPP: 0,
    INSTAGRAM: 0,
    FACEBOOK: 0,
    MOBILE: 0,
  });
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CrmMessageItem[]>([]);
  const [linkedAduan, setLinkedAduan] = useState<LinkedAduanInfo | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deliveryToast, setDeliveryToast] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<ChannelKey>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("ALL");
  const [showInfoPanel, setShowInfoPanel] = useState(true);
  const [showTemplates, setShowTemplates] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [detailAduanId, setDetailAduanId] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement>(null);

  const selectedQueue = useMemo(
    () => queues.find((q) => q.id === selectedQueueId) || null,
    [queues, selectedQueueId]
  );

  const fetchQueues = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch("/api/crm", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (res.status === 403) {
          router.push("/dashboard");
          return;
        }
        const json = await res.json();
        if (res.ok && json.ok) {
          const list = (json.queues || []) as CrmQueueItem[];
          setQueues(list);
          if (json.channelCounts) setChannelCounts(json.channelCounts);
          setSelectedQueueId((prev) => {
            if (prev && list.some((q) => q.id === prev)) return prev;
            return list.length > 0 ? list[0].id : null;
          });
        }
      } catch (e) {
        console.error(e);
      } finally {
        setRefreshing(false);
      }
    },
    [router]
  );

  const fetchMessages = useCallback(async (queueId: string) => {
    try {
      const res = await fetch(`/api/crm?queueId=${encodeURIComponent(queueId)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setMessages((json.messages || []) as CrmMessageItem[]);
        setLinkedAduan((json.linkedAduan || null) as LinkedAduanInfo | null);
        // Optimistically clear unread badge for selected queue
        setQueues((prev) =>
          prev.map((q) => (q.id === queueId ? { ...q, unreadCount: 0 } : q))
        );
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    fetchQueues(false);
    const interval = setInterval(() => fetchQueues(true), 12_000);
    return () => clearInterval(interval);
  }, [fetchQueues]);

  useEffect(() => {
    if (selectedQueueId) {
      fetchMessages(selectedQueueId);
    } else {
      setMessages([]);
      setLinkedAduan(null);
    }
  }, [selectedQueueId, fetchMessages]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedQueueId]);

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedQueue || !replyText.trim() || sending) return;

    setSending(true);
    try {
      const res = await fetch("/api/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queueId: selectedQueue.id,
          message: replyText.trim(),
          status: "IN_PROGRESS",
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReplyText("");
        setShowTemplates(false);
        if (json.deliveryStatus?.note) {
          setDeliveryToast(json.deliveryStatus.note);
          setTimeout(() => setDeliveryToast(null), 4000);
        }
        await Promise.all([fetchMessages(selectedQueue.id), fetchQueues(true)]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedQueue) return;
    try {
      await fetch("/api/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queueId: selectedQueue.id,
          status: newStatus,
        }),
      });
      setQueues((prev) =>
        prev.map((q) => (q.id === selectedQueue.id ? { ...q, status: newStatus } : q))
      );
    } catch (e) {
      console.error(e);
    }
  };

  const handleCopy = (val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const filteredQueues = useMemo(() => {
    return queues.filter((q) => {
      if (channelFilter !== "ALL" && q.channel !== channelFilter) return false;
      if (statusFilter !== "ALL" && q.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const s = search.toLowerCase();
      return (
        q.nama.toLowerCase().includes(s) ||
        q.phone.toLowerCase().includes(s) ||
        (q.aduanId && q.aduanId.toLowerCase().includes(s)) ||
        (q.lastCustomerMessage && q.lastCustomerMessage.toLowerCase().includes(s))
      );
    });
  }, [queues, channelFilter, statusFilter, search]);

  // Split unread/open priority threads vs others cleanly
  const activeChannelMeta = selectedQueue ? CHANNEL_META[selectedQueue.channel] : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F4F6F9] text-slate-900 dark:bg-[#0C0E12] dark:text-slate-100">
      {/* ================= 1. SLIM ICON RAIL (Inspired by Reference Photo 2) ================= */}
      <nav className="hidden sm:flex w-16 shrink-0 flex-col items-center justify-between py-4 bg-white dark:bg-[#13151A] border-r border-slate-200/70 dark:border-white/[0.06]">
        <div className="flex flex-col items-center gap-5">
          {/* Brand Emblem */}
          <Link
            href="/dashboard"
            title="Kembali ke Dashboard"
            className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-sm hover:opacity-90 transition"
          >
            <MessageSquare className="w-5 h-5" />
          </Link>

          {/* Rail Icons */}
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/dashboard"
              title="Dashboard Utama"
              className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              <LayoutDashboard className="w-5 h-5" />
            </Link>
            <Link
              href="/dashboard?section=ticketing"
              title="Daftar Aduan"
              className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              <Ticket className="w-5 h-5" />
            </Link>
            <div
              title="Chat Pelanggan (Aktif)"
              className="w-10 h-10 rounded-xl bg-slate-900 text-white dark:bg-[#2176FF] dark:text-white flex items-center justify-center shadow-sm"
            >
              <MessageSquare className="w-5 h-5" />
            </div>
            <Link
              href="/dashboard?section=ranking"
              title="Ranking Cabang"
              className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              <Trophy className="w-5 h-5" />
            </Link>
          </div>
        </div>

        {/* Bottom Rail Controls */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "light" ? "Mode Gelap" : "Mode Terang"}
            className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
          >
            {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </button>
          <Link
            href="/dashboard"
            title="Kembali ke Dashboard"
            className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
        </div>
      </nav>

      {/* ================= 2. CONVERSATION LIST COLUMN (Clean White / Deep Charcoal) ================= */}
      <aside
        className={`${
          selectedQueue ? "hidden md:flex" : "flex"
        } w-full md:w-[330px] lg:w-[350px] shrink-0 flex-col bg-white dark:bg-[#13151A] border-r border-slate-200/70 dark:border-white/[0.06]`}
      >
        {/* Header ("Messages") */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="sm:hidden w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Pesan Pelanggan
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fetchQueues(false)}
              title="Muat ulang percakapan"
              className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-[#2176FF]" : ""}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title="Ubah Tema"
              className="sm:hidden w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Clean Soft Search Input (Zero Harsh Borders) */}
        <div className="px-5 pb-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor, atau isi pesan..."
              className="w-full h-10 pl-10 pr-8 rounded-xl bg-[#F4F6F9] dark:bg-[#1B1E26] text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2176FF]/30 transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Omnichannel Filter Pills: All, WhatsApp, Instagram, Facebook, Tiara Mobile */}
        <div className="px-5 pb-3 shrink-0 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {(
              [
                { key: "ALL", label: "Semua", count: channelCounts.ALL },
                { key: "WHATSAPP", label: "WhatsApp", count: channelCounts.WHATSAPP },
                { key: "INSTAGRAM", label: "IG", count: channelCounts.INSTAGRAM },
                { key: "FACEBOOK", label: "FB", count: channelCounts.FACEBOOK },
                { key: "MOBILE", label: "Mobile", count: channelCounts.MOBILE },
              ] as const
            ).map((ch) => {
              const active = channelFilter === ch.key;
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => setChannelFilter(ch.key)}
                  className={`shrink-0 h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all ${
                    active
                      ? "bg-slate-900 text-white dark:bg-[#2176FF] dark:text-white shadow-sm"
                      : "bg-[#F4F6F9] text-slate-600 hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {ch.key !== "ALL" && (
                    <span
                      className={
                        active
                          ? "text-white"
                          : ch.key === "WHATSAPP"
                          ? "text-[#16A34A]"
                          : ch.key === "INSTAGRAM"
                          ? "text-[#E1306C]"
                          : ch.key === "FACEBOOK"
                          ? "text-[#0084FF]"
                          : "text-[#0EA5E9]"
                      }
                    >
                      <ChannelGlyph channel={ch.key} className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span>{ch.label}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      active ? "text-white/80" : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {ch.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Subtle Status Filter Row */}
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px]">
              Semua Percakapan ({filteredQueues.length})
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilterKey)}
              className="bg-transparent text-xs font-medium text-slate-500 dark:text-slate-400 outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-white dark:bg-[#1B1E26]">Semua Status</option>
              <option value="OPEN" className="bg-white dark:bg-[#1B1E26]">Belum Dibalas</option>
              <option value="IN_PROGRESS" className="bg-white dark:bg-[#1B1E26]">Diproses</option>
              <option value="RESOLVED" className="bg-white dark:bg-[#1B1E26]">Selesai</option>
            </select>
          </div>
        </div>

        {/* Thread List (Clean Airy Spacing, Zero Slop Borders) */}
        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
          {filteredQueues.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#F4F6F9] dark:bg-[#1B1E26] flex items-center justify-center mx-auto text-slate-400">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Belum ada pesan
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Pesan dari WhatsApp, Instagram, Facebook, dan Tiara Mobile akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            filteredQueues.map((item) => {
              const isSelected = selectedQueueId === item.id;
              const chMeta = CHANNEL_META[item.channel];
              const lastMsg =
                item.messages && item.messages.length > 0
                  ? item.messages[0]
                  : null;
              const previewText =
                lastMsg?.message || item.lastCustomerMessage || `Pesan baru via ${chMeta.label}`;
              const lastTime = lastMsg?.createdAt || item.updatedAt;
              const isRepliedByAdmin = lastMsg?.sender === "ADMIN" && item.unreadCount === 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedQueueId(item.id)}
                  className={`w-full text-left px-3 py-3 rounded-xl transition-colors flex items-center gap-3 ${
                    isSelected
                      ? "bg-[#EFF4FF] dark:bg-[#2176FF]/15"
                      : "hover:bg-[#F7F8FA] dark:hover:bg-white/[0.04]"
                  }`}
                >
                  {/* Circular Avatar + Crisp Authentic Channel Icon Badge (NO blinking dot!) */}
                  <div className="relative shrink-0">
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold ${getAvatarTone(
                        item.nama
                      )}`}
                    >
                      {getInitials(item.nama)}
                    </div>
                    <span
                      title={chMeta.label}
                      className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#13151A] ${chMeta.badgeBg}`}
                    >
                      <ChannelGlyph channel={item.channel} className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  {/* Text Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                        {item.nama}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                        {formatShortTime(lastTime)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {previewText}
                      </p>

                      {item.unreadCount > 0 ? (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {item.unreadCount > 99 ? "99+" : item.unreadCount}
                        </span>
                      ) : isRepliedByAdmin ? (
                        <CheckCheck className="w-4 h-4 text-[#2176FF] shrink-0" />
                      ) : null}
                    </div>

                    {/* Subtle Channel + Ticket Tag */}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium ${chMeta.softPill}`}
                      >
                        {chMeta.label}
                      </span>
                      {item.aduanId && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 font-mono text-[10px] font-medium">
                          #{item.aduanId}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ================= 3. ACTIVE CHAT CANVAS (Inspired by Reference Photo 2) ================= */}
      <main
        className={`${
          selectedQueue ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 flex-col bg-[#F4F6F9] dark:bg-[#0C0E12]`}
      >
        {selectedQueue && activeChannelMeta ? (
          <>
            {/* Top Conversation Header */}
            <header className="h-[68px] shrink-0 bg-white dark:bg-[#13151A] border-b border-slate-200/70 dark:border-white/[0.06] px-4 sm:px-6 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedQueueId(null)}
                  className="md:hidden w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="relative shrink-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold ${getAvatarTone(
                      selectedQueue.nama
                    )}`}
                  >
                    {getInitials(selectedQueue.nama)}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#13151A] ${activeChannelMeta.badgeBg}`}
                  >
                    <ChannelGlyph channel={selectedQueue.channel} className="w-2.5 h-2.5" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                      {selectedQueue.nama}
                    </h2>
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${activeChannelMeta.softPill}`}
                    >
                      <ChannelGlyph channel={selectedQueue.channel} className="w-3 h-3" />
                      {activeChannelMeta.label}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {cleanDisplayHandle(selectedQueue.phone)}
                    {selectedQueue.aduanId && ` • Tiket #${selectedQueue.aduanId}`}
                  </div>
                </div>
              </div>

              {/* Clean Header Controls */}
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={selectedQueue.status}
                  onChange={(e) => handleUpdateStatus(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#F4F6F9] dark:bg-[#1B1E26] text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                >
                  <option value="OPEN" className="bg-white dark:bg-[#1B1E26]">Baru / Terbuka</option>
                  <option value="IN_PROGRESS" className="bg-white dark:bg-[#1B1E26]">Sedang Ditangani</option>
                  <option value="RESOLVED" className="bg-white dark:bg-[#1B1E26]">Selesai</option>
                </select>

                <button
                  type="button"
                  onClick={() => handleCopy(cleanDisplayHandle(selectedQueue.phone))}
                  title="Salin Kontak"
                  className="w-9 h-9 rounded-xl bg-[#F4F6F9] hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition"
                >
                  {copiedId ? (
                    <Check className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowInfoPanel((v) => !v)}
                  title={showInfoPanel ? "Sembunyikan Info Pelanggan" : "Tampilkan Info Pelanggan"}
                  className="hidden xl:flex w-9 h-9 rounded-xl bg-[#F4F6F9] hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 items-center justify-center transition"
                >
                  {showInfoPanel ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </header>

            {/* Message Feed Canvas */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-6 space-y-5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#1B1E26] shadow-sm flex items-center justify-center text-slate-400 mb-3">
                    <ChannelGlyph channel={selectedQueue.channel} className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Mulai percakapan via {activeChannelMeta.label}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-xs">
                    Belum ada riwayat pesan pada percakapan ini. Tulis balasan resmi di kolom bawah.
                  </p>
                </div>
              ) : (
                <>
                  {/* Date Separator Pill (Exact Reference Photo 2 Aesthetic) */}
                  <div className="flex justify-center">
                    <span className="px-4 py-1.5 rounded-lg bg-white dark:bg-[#1B1E26] shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-none text-xs font-medium text-slate-500 dark:text-slate-400">
                      {formatDateDivider(messages[messages.length - 1].createdAt)}
                    </span>
                  </div>

                  {messages.map((msg) => {
                    const isOutgoing =
                      msg.isOutgoing ??
                      (msg.sender === "ADMIN" || msg.sender === "OUTBOUND" || msg.sender === "SYSTEM");

                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className={`flex items-end gap-3 ${
                          isOutgoing ? "justify-end" : "justify-start"
                        }`}
                      >
                        {/* Incoming Customer Avatar */}
                        {!isOutgoing && (
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mb-5 ${getAvatarTone(
                              selectedQueue.nama
                            )}`}
                          >
                            {getInitials(selectedQueue.nama)}
                          </div>
                        )}

                        <div
                          className={`max-w-[78%] sm:max-w-[65%] flex flex-col ${
                            isOutgoing ? "items-end" : "items-start"
                          }`}
                        >
                          {/* Bubble Card */}
                          <div
                            className={`px-4 py-3 text-[13.5px] leading-relaxed ${
                              isOutgoing
                                ? "rounded-2xl rounded-br-sm bg-[#2176FF] text-white shadow-[0_2px_10px_rgba(33,118,255,0.22)]"
                                : "rounded-2xl rounded-bl-sm bg-white dark:bg-[#1B1E26] text-slate-800 dark:text-slate-100 shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-none"
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold mb-1 ${
                                isOutgoing ? "text-blue-100" : activeChannelMeta.senderText
                              }`}
                            >
                              {isOutgoing ? "Anda (Admin)" : selectedQueue.nama}
                            </div>

                            {msg.mediaUrl && (
                              <a
                                href={msg.mediaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block mb-2 overflow-hidden rounded-xl"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={msg.mediaUrl}
                                  alt="Lampiran pelanggan"
                                  className="max-h-56 w-auto rounded-xl object-cover"
                                />
                              </a>
                            )}

                            <div className="whitespace-pre-wrap break-words">{msg.message}</div>
                          </div>

                          {/* Clean Timestamp tucked outside below bubble (Photo 2 style) */}
                          <div className="mt-1.5 px-1 flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            <span>{formatBubbleTime(msg.createdAt)}</span>
                            {isOutgoing && <CheckCheck className="w-3.5 h-3.5 text-[#2176FF]" />}
                          </div>
                        </div>

                        {/* Outgoing Admin Avatar */}
                        {isOutgoing && (
                          <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-[#2176FF] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mb-5">
                            AD
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                  <div ref={feedEndRef} />
                </>
              )}
            </div>

            {/* Delivery Feedback Toast */}
            <AnimatePresence>
              {deliveryToast && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="mx-6 mb-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-[#1B1E26] dark:text-slate-200 text-xs flex items-center justify-between gap-2 shadow-md"
                >
                  <span>{deliveryToast}</span>
                  <button
                    type="button"
                    onClick={() => setDeliveryToast(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Clean Modern Composer */}
            <div className="relative shrink-0 bg-white dark:bg-[#13151A] border-t border-slate-200/70 dark:border-white/[0.06] px-4 sm:px-6 py-3.5">
              {/* Quick Template Popover */}
              <AnimatePresence>
                {showTemplates && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute bottom-full left-4 sm:left-6 mb-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-[#1B1E26] shadow-xl ring-1 ring-slate-200/80 dark:ring-white/10 p-2 space-y-1 z-20"
                  >
                    <div className="px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Balasan Cepat Resmi
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTemplates(false)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {QUICK_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.title}
                        type="button"
                        onClick={() => {
                          setReplyText((prev) => (prev ? `${prev} ${tpl.text}` : tpl.text));
                          setShowTemplates(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#F4F6F9] dark:hover:bg-white/[0.06] transition"
                      >
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {tpl.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {tpl.text}
                        </div>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSendReply} className="flex items-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  title="Gunakan Template Balasan"
                  className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 transition ${
                    showTemplates
                      ? "bg-[#2176FF] text-white"
                      : "bg-[#F4F6F9] hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>

                <div className="flex-1 bg-[#F4F6F9] dark:bg-[#1B1E26] rounded-2xl px-4 py-2.5 focus-within:ring-2 focus-within:ring-[#2176FF]/30 transition">
                  <textarea
                    rows={1}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Tulis balasan ke ${selectedQueue.nama} via ${activeChannelMeta.label}...`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendReply();
                      }
                    }}
                    className="w-full max-h-28 resize-none bg-transparent text-[13.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none leading-relaxed"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="h-11 px-5 rounded-xl bg-[#2176FF] hover:bg-[#1A68E8] disabled:opacity-45 text-white text-[13px] font-semibold flex items-center gap-2 shrink-0 shadow-[0_2px_8px_rgba(33,118,255,0.28)] transition"
                >
                  <span className="hidden sm:inline">{sending ? "Mengirim..." : "Kirim"}</span>
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white dark:bg-[#1B1E26] shadow-sm flex items-center justify-center text-slate-400 mb-4">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white">
              Pusat Pesan Omnichannel PDAM
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm leading-relaxed">
              Pilih salah satu percakapan pelanggan di kolom kiri untuk membaca riwayat pesan dari WhatsApp, Instagram, Facebook, maupun Tiara Mobile.
            </p>
          </div>
        )}
      </main>

      {/* ================= 4. RIGHT INFO PANEL (Collapsible, Photo 2 "Group Info" Style) ================= */}
      {selectedQueue && activeChannelMeta && showInfoPanel && (
        <aside className="hidden xl:flex w-[300px] shrink-0 flex-col bg-white dark:bg-[#13151A] border-l border-slate-200/70 dark:border-white/[0.06] overflow-y-auto">
          <div className="h-[68px] px-5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.06] shrink-0">
            <span className="text-[15px] font-bold text-slate-900 dark:text-white">
              Info Pelanggan
            </span>
            <button
              type="button"
              onClick={() => setShowInfoPanel(false)}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/[0.06] flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Profile Hero */}
            <div className="text-center">
              <div className="relative inline-block">
                <div
                  className={`w-16 h-16 rounded-full flex items-center justify-center text-lg font-bold mx-auto ${getAvatarTone(
                    selectedQueue.nama
                  )}`}
                >
                  {getInitials(selectedQueue.nama)}
                </div>
                <span
                  className={`absolute bottom-0 right-0 w-6 h-6 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#13151A] ${activeChannelMeta.badgeBg}`}
                >
                  <ChannelGlyph channel={selectedQueue.channel} className="w-3.5 h-3.5" />
                </span>
              </div>
              <h3 className="mt-3 text-[15px] font-bold text-slate-900 dark:text-white">
                {selectedQueue.nama}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {cleanDisplayHandle(selectedQueue.phone)}
              </p>

              {/* Quick Actions */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(cleanDisplayHandle(selectedQueue.phone))}
                  className="h-9 rounded-xl bg-[#F4F6F9] hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Kontak
                </button>
                <a
                  href={`tel:${cleanDisplayHandle(selectedQueue.phone)}`}
                  className="h-9 rounded-xl bg-[#F4F6F9] hover:bg-slate-200/70 dark:bg-[#1B1E26] dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Telepon
                </a>
              </div>
            </div>

            {/* Channel & Session Details (Clean Tonal Surface, Zero Slop Borders) */}
            <div className="rounded-2xl bg-[#F7F8FA] dark:bg-[#1B1E26] p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Info className="w-4 h-4 text-slate-400" />
                <span>Detail Saluran</span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Sumber Pesan</span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${activeChannelMeta.softPill}`}
                  >
                    <ChannelGlyph channel={selectedQueue.channel} className="w-3 h-3" />
                    {activeChannelMeta.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Status</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedQueue.status === "RESOLVED"
                      ? "Selesai"
                      : selectedQueue.status === "IN_PROGRESS"
                      ? "Diproses"
                      : "Terbuka"}
                  </span>
                </div>

                {selectedQueue.assignedTo && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Ditangani oleh</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {selectedQueue.assignedTo}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Linked Aduan Ticket Card */}
            <div className="rounded-2xl bg-[#F7F8FA] dark:bg-[#1B1E26] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <FileText className="w-4 h-4 text-slate-400" />
                <span>Tiket Aduan Terkait</span>
              </div>

              {selectedQueue.aduanId ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-[#2176FF]">
                      #{selectedQueue.aduanId}
                    </span>
                    {linkedAduan && (
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#13151A] text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                        {linkedAduan.status}
                      </span>
                    )}
                  </div>
                  {linkedAduan && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                      <div>Cabang: {linkedAduan.cabang.nama}</div>
                      <div>No. Pelanggan: {linkedAduan.noPelanggan}</div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailAduanId(selectedQueue.aduanId)}
                    className="w-full h-9 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-white text-xs font-semibold transition"
                  >
                    Buka Detail Tiket
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Belum ada tiket aduan yang tertaut ke percakapan ini.
                </p>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Linked Ticket Detail Modal */}
      <ModalDetailAduan
        isOpen={Boolean(detailAduanId)}
        onClose={() => setDetailAduanId(null)}
        aduanId={detailAduanId}
        canRejectPhoto
      />
    </div>
  );
}
