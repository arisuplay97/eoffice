"use client";

import { kompresFotoBilaBesar } from "@/lib/kompres-foto";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  MessageSquare,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  FilePlus2,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { splitChatGagal } from "@/lib/utils";
import { TicketDrawer } from "@/components/dashboard/TicketDrawer";
import AnnouncementPopup from "@/components/AnnouncementPopup";
import { useAduanBaru } from "@/hooks/useAduanBaru";
import { CreateTicketDrawer } from "@/components/dashboard/CreateTicketDrawer";

type ChannelKey = "ALL" | "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE";
type StatusFilterKey = "ALL" | "OPEN" | "IN_PROGRESS" | "RESOLVED";

function formatTunggu(ms: number): string {
  const menit = Math.max(0, Math.round(ms / 60_000));
  if (menit < 1) return "<1 mnt";
  if (menit < 60) return `${menit} mnt`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} j ${menit % 60} mnt`;
  return `${Math.floor(jam / 24)} hr ${jam % 24} j`;
}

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
  waitingSince: string | null;
  updatedAt: string;
  messages?: Array<{
    id: string;
    sender: string;
    message: string;
    mediaUrl?: string | null;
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

interface PendingAttachment {
  url: string;
  mediaType: "image" | "video";
  filename: string;
  size: number;
}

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
    iconColor: string;
  }
> = {
  WHATSAPP: {
    label: "WhatsApp",
    shortLabel: "WA",
    badgeBg: "bg-emerald-500 text-white",
    softPill: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
    senderText: "text-emerald-500",
    iconColor: "text-emerald-500",
  },
  INSTAGRAM: {
    label: "Instagram DM",
    shortLabel: "IG",
    badgeBg: "bg-pink-500 text-white",
    softPill: "bg-pink-500/12 text-pink-500 border-pink-500/20",
    senderText: "text-pink-500",
    iconColor: "text-pink-500",
  },
  FACEBOOK: {
    label: "Messenger",
    shortLabel: "FB",
    badgeBg: "bg-blue-500 text-white",
    softPill: "bg-blue-500/12 text-blue-500 border-blue-500/20",
    senderText: "text-blue-500",
    iconColor: "text-blue-500",
  },
  MOBILE: {
    label: "Tiara Mobile",
    shortLabel: "App",
    badgeBg: "bg-sky-500 text-white",
    softPill: "bg-sky-500/12 text-sky-500 border-sky-500/20",
    senderText: "text-sky-500",
    iconColor: "text-sky-500",
  },
};

const AVATAR_PALETTES = [
  "bg-sky-500/15 text-sky-500 border-sky-500/20",
  "bg-emerald-500/15 text-emerald-500 border-emerald-500/20",
  "bg-amber-500/15 text-amber-500 border-amber-500/20",
  "bg-violet-500/15 text-violet-400 border-violet-500/20",
  "bg-rose-500/15 text-rose-400 border-rose-500/20",
  "bg-cyan-500/15 text-cyan-400 border-cyan-500/20",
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

function getCalendarDayKey(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "unknown";
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isVideoMedia(url?: string | null, messageText?: string | null): boolean {
  if (!url) return false;
  if (/\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url)) return true;
  if (/mime=video|video_url|\/video\//i.test(url)) return true;
  if (messageText && /\[(VIDEO_WHATSAPP|Video|Video Pelanggan)\]/i.test(messageText)) {
    return true;
  }
  return false;
}

function cleanBubbleCaption(rawText: string, hasMedia: boolean): string {
  if (!rawText) return "";
  if (!hasMedia) return rawText;
  const cleaned = rawText
    .replace(
      /^\[(FOTO_WHATSAPP|VIDEO_WHATSAPP|Foto|Video|Foto Pelanggan|Video Pelanggan|Lampiran Media)\]\s*/i,
      ""
    )
    .trim();
  return cleaned;
}

/** Ubah URL di dalam teks pesan menjadi tautan yang bisa diklik. */
function renderMessageText(text: string, isOutgoing: boolean): React.ReactNode {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noreferrer"
        className={`underline underline-offset-2 break-all ${
          isOutgoing ? "decoration-white/50 hover:decoration-white" : "text-primary decoration-primary/40 hover:decoration-primary"
        }`}
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

const BUBBLE_GROUP_GAP_MS = 5 * 60 * 1000;

function formatThreadPreview(raw?: string | null, fallbackChannelLabel?: string): string {
  if (!raw) return fallbackChannelLabel ? `Pesan via ${fallbackChannelLabel}` : "Pesan baru";
  if (/^\[(VIDEO_WHATSAPP|Video|Video Pelanggan)\]$/i.test(raw.trim())) {
    return "🎬 Lampiran Video";
  }
  if (/^\[(FOTO_WHATSAPP|Foto|Foto Pelanggan|Lampiran Media)\]$/i.test(raw.trim())) {
    return "📷 Lampiran Foto";
  }
  return raw
    .replace(/^\[(VIDEO_WHATSAPP|Video|Video Pelanggan)\]\s*/i, "🎬 ")
    .replace(/^\[(FOTO_WHATSAPP|Foto|Foto Pelanggan|Lampiran Media)\]\s*/i, "📷 ");
}

const QUICK_TEMPLATES: Array<{ title: string; text: string; hanyaMeta?: boolean }> = [
  {
    title: "Konfirmasi Diterima",
    text: "Halo, terima kasih telah menghubungi PERUMDAM Tirta Ardhia Rinjani. Laporan Anda sudah kami terima dan sedang diproses oleh tim terkait.",
  },
  {
    title: "Teknisi Menuju Lokasi",
    text: "Petugas teknisi cabang sedang menuju ke lokasi Anda untuk melakukan pemeriksaan dan penanganan gangguan.",
  },
  {
    title: "Minta Data Pelanggan",
    text: [
      "Hallo {nama}, terima kasih telah menghubungi Perumdam Tirta Ardhia Rinjani. Agar aduan Bapak/Ibu dapat kami tindak lanjuti, mohon lengkapi data berikut:",
      "",
      "Nama:",
      "No. Pelanggan (SR):",
      "No. HP/WhatsApp:",
      "Alamat/Patokan Lokasi:",
      "Kecamatan:",
      "Keluhan:",
      "",
      "Terima kasih.",
    ].join("\n"),
  },
  {
    // Instagram/Facebook: nomor yang diketik pelanggan setelah templat ini dibalas otomatis dengan tagihannya.
    title: "Cek Tagihan",
    hanyaMeta: true,
    text: "Untuk cek tagihan air, silakan ketik Nomor ID Pelanggan Anda sesuai lembar tagihan (contoh: 010082341).",
  },
  {
    title: "Penanganan Selesai",
    text: "Penanganan gangguan telah selesai dilakukan dan aliran air sudah kembali normal. Terima kasih atas kesabaran Anda.",
  },
];

/** Mengisi {nama} di templat dengan nama akun pelanggan; nama bawaan (mis. "IG User 0051") dan nomor dilewati. */
function isiTemplat(text: string, nama?: string | null): string {
  const n = String(nama || "").trim();
  const pakai = n && !/^(ig|fb) user \d+$/i.test(n) && /[a-z]/i.test(n);
  return text.replace(/\s*\{nama\}/, pakai ? ` ${n}` : "");
}

const STATUS_TABS: Array<{ key: StatusFilterKey; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "OPEN", label: "Baru" },
  { key: "IN_PROGRESS", label: "Proses" },
  { key: "RESOLVED", label: "Selesai" },
];

const THREAD_STATUS_ACTIONS = [
  { value: "OPEN", label: "Terbuka", dot: "bg-sky-400" },
  { value: "IN_PROGRESS", label: "Diproses", dot: "bg-amber-400" },
  { value: "RESOLVED", label: "Selesai", dot: "bg-emerald-400" },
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
  const [createAduanOpen, setCreateAduanOpen] = useState(false);
  const [me, setMe] = useState<{ role?: string; cabangId?: string | null; cabangNama?: string | null; canSeeAll?: boolean } | null>(null);
  const { pendingAduan, dismiss: dismissAduanBaru, dismissAll: dismissAllAduanBaru } = useAduanBaru(me?.role);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setMe(d.user);
      })
      .catch(() => {});
  }, []);
  const [replyText, setReplyText] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deliveryToast, setDeliveryToast] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [sla, setSla] = useState<{
    targetMenit: number;
    menunggu: number;
    lewat: number;
    rataBalasDetik: number | null;
    rataBalasPertamaDetik: number | null;
  } | null>(null);
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [channelFilter, setChannelFilter] = useState<ChannelKey>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("ALL");
  const [showInfoPanel, setShowInfoPanel] = useState(true);
  const [showTemplates, setShowTemplates] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [detailAduanId, setDetailAduanId] = useState<string | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type: "image" | "video";
  } | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  const feedEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedQueue = useMemo(
    () => queues.find((q) => q.id === selectedQueueId) || null,
    [queues, selectedQueueId]
  );

  const totalUnread = useMemo(
    () => queues.reduce((sum, q) => sum + (q.unreadCount || 0), 0),
    [queues]
  );

  const showToast = useCallback((text: string) => {
    setDeliveryToast(text);
    setTimeout(() => {
      setDeliveryToast((prev) => (prev === text ? null : prev));
    }, 4500);
  }, []);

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
          if (json.sla) setSla(json.sla);
          setSelectedQueueId((prev) => {
            // Tidak membuka percakapan otomatis: membuka berarti menandai pesannya sudah dibaca.
            return prev && list.some((q) => q.id === prev) ? prev : null;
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
      const msgTimer = setInterval(() => fetchMessages(selectedQueueId), 10_000);
      return () => clearInterval(msgTimer);
    } else {
      setMessages([]);
      setLinkedAduan(null);
    }
  }, [selectedQueueId, fetchMessages]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedQueueId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && lightboxMedia) setLightboxMedia(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxMedia]);

  const handleUploadMediaFile = async (file: File) => {
    if (!file || uploadingMedia) return;
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append("file", await kompresFotoBilaBesar(file));
      const res = await fetch("/api/crm/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showToast(json.error || "Gagal mengunggah lampiran media.");
        return;
      }
      setPendingAttachment({
        url: json.mediaUrl,
        mediaType: json.mediaType === "video" ? "video" : "image",
        filename: json.filename || file.name,
        size: json.size || file.size,
      });
    } catch {
      showToast("Gagal mengunggah file media. Periksa ukuran atau koneksi Anda.");
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (
      !selectedQueue ||
      sending ||
      uploadingMedia ||
      (!replyText.trim() && !pendingAttachment)
    ) {
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queueId: selectedQueue.id,
          message: replyText.trim(),
          mediaUrl: pendingAttachment?.url || undefined,
          mediaType: pendingAttachment?.mediaType || undefined,
          status: "IN_PROGRESS",
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReplyText("");
        setPendingAttachment(null);
        setShowTemplates(false);
        if (json.deliveryStatus?.note) {
          showToast(json.deliveryStatus.note);
        }
        await Promise.all([fetchMessages(selectedQueue.id), fetchQueues(true)]);
      } else {
        showToast(json.error || "Gagal mengirim pesan.");
      }
    } catch (e) {
      console.error(e);
      showToast("Terjadi gangguan saat mengirim pesan.");
    } finally {
      setSending(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedQueue || selectedQueue.status === newStatus) return;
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

  const visibleQueues = useMemo(
    () => (onlyWaiting ? filteredQueues.filter((q) => q.waitingSince && q.status !== "RESOLVED") : filteredQueues),
    [filteredQueues, onlyWaiting]
  );

  const activeChannelMeta = selectedQueue ? CHANNEL_META[selectedQueue.channel] : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-fg">
      {/* ================= 1. CONVERSATION LIST SIDEBAR (Single Clean Sidebar, Zero Double Rail) ================= */}
      <aside
        className={`${
          selectedQueue ? "hidden md:flex" : "flex"
        } w-full md:w-[336px] lg:w-[360px] shrink-0 flex-col bg-surface border-r border-line`}
      >
        {/* Aligned 64px Top Header with Brand & Back to Dashboard */}
        <div className="h-16 px-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/dashboard"
              title="Kembali ke Dashboard"
              className="btn-outline h-9 px-2.5 gap-1.5 shrink-0 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-[14px] font-semibold tracking-tight text-fg truncate">
                Chat Pelanggan
              </h1>
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10.5px] font-semibold tabular">
                  {totalUnread}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => fetchQueues(false)}
              title="Muat ulang percakapan"
              className="btn-ghost h-8 w-8 p-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-primary" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
              className="btn-ghost h-8 w-8 p-0"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Search + Channel Strip + Status Tabs */}
        <div className="p-3.5 space-y-2.5 border-b border-line shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pelanggan, nomor, tiket..."
              className="field h-9 pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-fg-3 hover:text-fg"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { key: "ALL", label: "Semua", count: channelCounts.ALL },
                { key: "WHATSAPP", label: "WA", count: channelCounts.WHATSAPP },
                { key: "INSTAGRAM", label: "IG", count: channelCounts.INSTAGRAM },
                { key: "FACEBOOK", label: "FB", count: channelCounts.FACEBOOK },
                { key: "MOBILE", label: "App", count: channelCounts.MOBILE },
              ] as const
            ).map((ch) => {
              const active = channelFilter === ch.key;
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => setChannelFilter(ch.key)}
                  title={`${ch.label} (${ch.count})`}
                  className={`h-7 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 border transition-all ${
                    active
                      ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                      : "bg-surface-2/60 text-fg-2 border-line hover:bg-surface-2 hover:text-fg"
                  }`}
                >
                  {ch.key !== "ALL" && (
                    <span className={active ? "text-solid-fg" : CHANNEL_META[ch.key].iconColor}>
                      <ChannelGlyph channel={ch.key} className="w-3 h-3" />
                    </span>
                  )}
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-0.5 bg-surface-2/80 border border-line rounded-lg p-0.5">
            {STATUS_TABS.map((st) => {
              const active = statusFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`relative h-6 rounded-md text-[10.5px] font-medium transition-colors ${
                    active ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="crm-status-filter"
                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                      className="absolute inset-0 rounded-md bg-surface border border-line shadow-card"
                    />
                  )}
                  <span className="relative z-10">{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {sla && (
          <div className="px-3.5 py-2.5 border-b border-line flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setOnlyWaiting((v) => !v)}
              aria-pressed={onlyWaiting}
              title={`Target balasan ${sla.targetMenit} menit`}
              className={`h-7 px-2.5 rounded-md border font-semibold tabular transition-colors ${
                onlyWaiting
                  ? "bg-fg text-bg border-transparent"
                  : sla.lewat > 0
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
                  : sla.menunggu > 0
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-600"
                  : "border-line bg-surface-2 text-fg-2"
              }`}
            >
              {sla.menunggu} menunggu{sla.lewat > 0 ? ` · ${sla.lewat} lewat ${sla.targetMenit} mnt` : ""}
            </button>
            <span className="ml-auto text-fg-3 tabular truncate">
              Rata-rata balas {sla.rataBalasDetik === null ? "–" : formatTunggu(sla.rataBalasDetik * 1000)}
            </span>
          </div>
        )}

        {/* Thread List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[color:var(--c-line)]">
          {visibleQueues.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-surface-2 border border-line flex items-center justify-center mx-auto text-fg-3">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="text-xs font-semibold text-fg">Belum ada percakapan</div>
              <p className="text-[11px] text-fg-3 leading-relaxed">
                Pesan WhatsApp, Instagram, Messenger, dan Tiara Mobile muncul otomatis di sini.
              </p>
            </div>
          ) : (
            visibleQueues.map((item) => {
              const tungguMs =
                item.waitingSince && item.status !== "RESOLVED" ? nowTick - new Date(item.waitingSince).getTime() : null;
              const lewatSla = tungguMs !== null && sla !== null && tungguMs > sla.targetMenit * 60_000;
              const isSelected = selectedQueueId === item.id;
              const chMeta = CHANNEL_META[item.channel];
              const lastMsg = item.messages?.[0] || null;
              const pratinjau = splitChatGagal(lastMsg?.message || item.lastCustomerMessage || "");
              const rawPreview = pratinjau.gagal ? `Gagal terkirim: ${pratinjau.text}` : pratinjau.text;
              const previewText = formatThreadPreview(rawPreview, chMeta.label);
              const lastTime = lastMsg?.createdAt || item.updatedAt;
              const isRepliedByAdmin = lastMsg?.sender === "ADMIN" && item.unreadCount === 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedQueueId(item.id)}
                  className={`relative w-full text-left px-3.5 py-3 transition-colors flex items-center gap-3 ${
                    isSelected ? "bg-surface-2/90" : "hover:bg-surface-2/45"
                  }`}
                >
                  {isSelected && (
                    <span className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r-full bg-primary" />
                  )}

                  <div className="relative shrink-0">
                    <div
                      className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-semibold ${getAvatarTone(
                        item.nama
                      )}`}
                    >
                      {getInitials(item.nama)}
                    </div>
                    <span
                      title={chMeta.label}
                      className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-surface ${chMeta.badgeBg}`}
                    >
                      <ChannelGlyph channel={item.channel} className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-fg truncate">
                        {item.nama}
                      </span>
                      <span className="text-[10.5px] text-fg-3 shrink-0 tabular">
                        {formatShortTime(lastTime)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-[11.5px] text-fg-2 truncate">{previewText}</p>

                      {item.unreadCount > 0 ? (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular">
                          {item.unreadCount > 99 ? "99+" : item.unreadCount}
                        </span>
                      ) : isRepliedByAdmin && pratinjau.gagal ? (
                        <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      ) : isRepliedByAdmin ? (
                        <CheckCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      ) : null}
                    </div>

                    {(item.aduanId || tungguMs !== null) && (
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-fg-3">{item.aduanId ? `#${item.aduanId}` : ""}</span>
                        {tungguMs !== null && (
                          <span
                            className={`text-[10px] font-semibold tabular ${lewatSla ? "text-rose-500" : "text-amber-600"}`}
                          >
                            Menunggu {formatTunggu(tungguMs)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ================= 2. ACTIVE CHAT WORKSPACE ================= */}
      <main
        className={`${
          selectedQueue ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 flex-col bg-canvas`}
      >
        {selectedQueue && activeChannelMeta ? (
          <>
            {/* Aligned 64px Conversation Header */}
            <header className="h-16 shrink-0 bg-surface border-b border-line px-4 sm:px-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedQueueId(null)}
                  className="md:hidden btn-outline h-8 w-8 p-0 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="relative shrink-0">
                  <div
                    className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-semibold ${getAvatarTone(
                      selectedQueue.nama
                    )}`}
                  >
                    {getInitials(selectedQueue.nama)}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center ring-2 ring-surface ${activeChannelMeta.badgeBg}`}
                  >
                    <ChannelGlyph channel={selectedQueue.channel} className="w-2 h-2" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-fg truncate">
                      {selectedQueue.nama}
                    </h2>
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${activeChannelMeta.softPill}`}
                    >
                      {activeChannelMeta.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-fg-3 truncate tabular">
                    {cleanDisplayHandle(selectedQueue.phone)}
                    {selectedQueue.aduanId && ` • Tiket #${selectedQueue.aduanId}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5">
                  {THREAD_STATUS_ACTIONS.map((st) => {
                    const active = selectedQueue.status === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => handleUpdateStatus(st.value)}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition-all ${
                          active
                            ? "bg-surface text-fg border border-line shadow-card font-semibold"
                            : "text-fg-3 hover:text-fg-2 border border-transparent"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(cleanDisplayHandle(selectedQueue.phone))}
                  title="Salin Kontak"
                  className="btn-outline h-8 w-8 p-0"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-fg-2" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowInfoPanel((v) => !v)}
                  title={showInfoPanel ? "Sembunyikan Info Pelanggan" : "Tampilkan Info Pelanggan"}
                  className="hidden lg:inline-flex btn-outline h-8 w-8 p-0"
                >
                  {showInfoPanel ? (
                    <PanelRightClose className="w-3.5 h-3.5 text-fg-2" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5 text-fg-2" />
                  )}
                </button>
              </div>
            </header>

            {/* Message Feed Canvas with Full Photo & Video Rendering */}
            <div className="crm-chat-canvas flex-1 overflow-y-auto px-4 sm:px-6 py-5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <div className="w-11 h-11 rounded-xl bg-surface border border-line flex items-center justify-center text-fg-3 mb-3">
                    <ChannelGlyph channel={selectedQueue.channel} className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-fg">
                    Mulai percakapan via {activeChannelMeta.label}
                  </p>
                  <p className="text-[11px] text-fg-3 mt-1 max-w-xs">
                    Kirim balasan teks, foto, atau video dokumentasi menggunakan kolom pesan di bawah.
                  </p>
                </div>
              ) : (
                <>
                  {messages.map((msg, idx) => {
                    const isOutgoing =
                      msg.isOutgoing ??
                      (msg.sender === "ADMIN" ||
                        msg.sender === "OUTBOUND" ||
                        msg.sender === "SYSTEM");
                    const prevMsg = idx > 0 ? messages[idx - 1] : null;
                    const showDateDivider =
                      !prevMsg ||
                      getCalendarDayKey(prevMsg.createdAt) !== getCalendarDayKey(msg.createdAt);

                    const outgoingOf = (m: (typeof messages)[number]) =>
                      m.isOutgoing ??
                      (m.sender === "ADMIN" || m.sender === "OUTBOUND" || m.sender === "SYSTEM");
                    const sameGroup = (x: (typeof messages)[number] | null) =>
                      !!x &&
                      outgoingOf(x) === isOutgoing &&
                      getCalendarDayKey(x.createdAt) === getCalendarDayKey(msg.createdAt) &&
                      Math.abs(
                        new Date(x.createdAt).getTime() - new Date(msg.createdAt).getTime()
                      ) < BUBBLE_GROUP_GAP_MS;
                    const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
                    const isFirstOfGroup = !sameGroup(prevMsg);
                    const isLastOfGroup = !sameGroup(nextMsg);

                    const hasMedia = Boolean(msg.mediaUrl);
                    const isVideo =
                      isVideoMedia(msg.mediaUrl, msg.message) || Boolean(failedImageIds[msg.id]);
                    const { text: isiPesan, gagal: gagalKirim } = splitChatGagal(msg.message);
                    const displayCaption = cleanBubbleCaption(isiPesan, hasMedia);

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateDivider && (
                          <div className="flex items-center gap-3 py-3">
                            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-line-strong" />
                            <span className="px-3 py-1 rounded-full bg-surface/80 backdrop-blur border border-line text-[10.5px] font-medium tracking-wide text-fg-3 shadow-card">
                              {formatDateDivider(msg.createdAt)}
                            </span>
                            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-line-strong" />
                          </div>
                        )}

                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className={`flex items-end gap-2 ${
                            isOutgoing ? "justify-end" : "justify-start"
                          } ${isFirstOfGroup ? "mt-4" : "mt-[3px]"}`}
                        >
                          {!isOutgoing &&
                            (isLastOfGroup ? (
                              <div
                                className={`w-7 h-7 rounded-full border flex items-center justify-center text-[10px] font-semibold shrink-0 shadow-card ${getAvatarTone(
                                  selectedQueue.nama
                                )}`}
                              >
                                {getInitials(selectedQueue.nama)}
                              </div>
                            ) : (
                              <div className="w-7 shrink-0" />
                            ))}

                          <div
                            className={`max-w-[82%] sm:max-w-[66%] flex flex-col ${
                              isOutgoing ? "items-end" : "items-start"
                            }`}
                          >
                            {isFirstOfGroup && (
                              <div
                                className={`mb-1 px-1.5 text-[10.5px] font-semibold tracking-wide ${
                                  isOutgoing ? "text-fg-3" : activeChannelMeta.senderText
                                }`}
                              >
                                {isOutgoing ? "Admin" : selectedQueue.nama}
                              </div>
                            )}

                            <div
                              className={`relative overflow-hidden text-[13px] leading-[1.55] ${
                                isOutgoing
                                  ? `crm-bubble-out text-white rounded-[20px] ${
                                      isFirstOfGroup ? "" : "rounded-tr-md"
                                    } rounded-br-md`
                                  : `crm-bubble-in text-fg rounded-[20px] ${
                                      isFirstOfGroup ? "" : "rounded-tl-md"
                                    } rounded-bl-md`
                              }`}
                            >
                              {/* PHOTO OR VIDEO MEDIA ATTACHMENT */}
                              {msg.mediaUrl && (
                                <div className="p-1">
                                  {isVideo ? (
                                    <div className="overflow-hidden rounded-2xl bg-black max-w-[340px]">
                                      <video
                                        src={msg.mediaUrl}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="max-h-72 w-full object-contain bg-black"
                                      />
                                      <div className="px-2.5 py-1.5 bg-black/80 flex items-center justify-between text-[10.5px] text-zinc-300">
                                        <span className="inline-flex items-center gap-1">
                                          <Film className="w-3 h-3 text-sky-400" />
                                          Video
                                        </span>
                                        <a
                                          href={msg.mediaUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 hover:text-white transition-colors"
                                        >
                                          <span>Buka penuh</span>
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="group relative overflow-hidden rounded-2xl max-w-[340px]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxMedia({ url: msg.mediaUrl!, type: "image" })
                                        }
                                        className="block w-full text-left cursor-zoom-in"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={msg.mediaUrl}
                                          alt="Lampiran foto"
                                          loading="lazy"
                                          onError={() => {
                                            // If customer sent a video URL without file extension, gracefully switch to <video>
                                            setFailedImageIds((prev) => ({
                                              ...prev,
                                              [msg.id]: true,
                                            }));
                                          }}
                                          className="max-h-64 w-auto max-w-full object-cover rounded-2xl transition-transform duration-300 group-hover:scale-[1.02]"
                                        />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className={`px-3.5 ${msg.mediaUrl ? "pt-1 pb-2" : "py-2"}`}>
                                {displayCaption && (
                                  <span className="whitespace-pre-wrap break-words">
                                    {renderMessageText(displayCaption, isOutgoing)}
                                  </span>
                                )}
                                <span
                                  className={`float-right ml-3 mt-[5px] inline-flex items-center gap-1 text-[10px] leading-none tabular select-none ${
                                    isOutgoing ? "text-white/70" : "text-fg-3"
                                  }`}
                                >
                                  {formatBubbleTime(msg.createdAt)}
                                  {isOutgoing &&
                                    (gagalKirim ? (
                                      <AlertCircle className="w-3.5 h-3.5 text-red-200" />
                                    ) : (
                                      <CheckCheck className="w-3.5 h-3.5 text-white/90" />
                                    ))}
                                </span>
                                <span className="block clear-both" />
                                {gagalKirim && (
                                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-white">
                                    <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                                    <span>Gagal terkirim: {gagalKirim}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </React.Fragment>
                    );
                  })}
                  <div ref={feedEndRef} />
                </>
              )}
            </div>

            {/* Delivery / Upload Toast */}
            <AnimatePresence>
              {deliveryToast && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="mx-5 mb-2 px-3 py-2 rounded-lg bg-surface border border-line-strong text-xs text-fg flex items-center justify-between gap-2 shadow-card"
                >
                  <span>{deliveryToast}</span>
                  <button
                    type="button"
                    onClick={() => setDeliveryToast(null)}
                    className="text-fg-3 hover:text-fg"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* COMPOSER WITH PHOTO & VIDEO UPLOAD + DRAG & DROP */}
            <div className="relative shrink-0 px-4 sm:px-5 pb-4 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadMediaFile(f);
                }}
              />

              <AnimatePresence>
                {showTemplates && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="absolute bottom-full left-4 sm:left-5 mb-2 w-80 max-w-[90vw] rounded-xl bg-surface border border-line-strong shadow-pop p-1.5 space-y-0.5 z-20"
                  >
                    <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-line mb-1">
                      <span className="text-[11px] font-semibold text-fg-2">
                        Balasan Cepat Resmi
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTemplates(false)}
                        className="text-fg-3 hover:text-fg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {QUICK_TEMPLATES.filter(
                      (tpl) =>
                        !tpl.hanyaMeta ||
                        selectedQueue?.channel === "INSTAGRAM" ||
                        selectedQueue?.channel === "FACEBOOK"
                    ).map((tpl) => (
                      <button
                        key={tpl.title}
                        type="button"
                        onClick={() => {
                          const isi = isiTemplat(tpl.text, selectedQueue?.nama);
                          setReplyText((prev) => (prev ? `${prev}\n${isi}` : isi));
                          setShowTemplates(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-surface-2 transition-colors"
                      >
                        <div className="text-xs font-semibold text-fg">{tpl.title}</div>
                        <div className="text-[11px] text-fg-3 line-clamp-1 mt-0.5">{isiTemplat(tpl.text, selectedQueue?.nama)}</div>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              <form
                onSubmit={handleSendReply}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleUploadMediaFile(dropped);
                }}
                className={`rounded-xl bg-surface border shadow-card transition-colors overflow-hidden ${
                  dragActive
                    ? "border-primary ring-2 ring-primary/20"
                    : "border-line focus-within:border-line-strong"
                }`}
              >
                {/* Staged Attachment Preview Strip */}
                {(pendingAttachment || uploadingMedia) && (
                  <div className="px-3.5 py-2.5 bg-surface-2/65 border-b border-line flex items-center justify-between gap-3">
                    {uploadingMedia ? (
                      <div className="flex items-center gap-2 text-xs text-fg-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span>Mengunggah media lampiran...</span>
                      </div>
                    ) : pendingAttachment ? (
                      <>
                        <div className="flex items-center gap-3 min-w-0">
                          {pendingAttachment.mediaType === "video" ? (
                            <video
                              src={pendingAttachment.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-16 h-12 rounded-lg object-cover bg-black border border-line shrink-0"
                            />
                          ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={pendingAttachment.url}
                              alt={pendingAttachment.filename}
                              className="w-12 h-12 rounded-lg object-cover border border-line shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-semibold text-fg-2 inline-flex items-center gap-1">
                                {pendingAttachment.mediaType === "video" ? (
                                  <>
                                    <Film className="w-3 h-3 text-sky-500" />
                                    Video
                                  </>
                                ) : (
                                  <>
                                    <ImageIcon className="w-3 h-3 text-emerald-500" />
                                    Foto
                                  </>
                                )}
                              </span>
                              <span className="text-xs font-medium text-fg truncate">
                                {pendingAttachment.filename}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-fg-3 mt-0.5 tabular">
                              {formatFileSize(pendingAttachment.size)} • Siap dikirim ke{" "}
                              {activeChannelMeta.label}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPendingAttachment(null)}
                          title="Hapus lampiran"
                          className="btn-ghost h-7 w-7 p-0 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : null}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    pendingAttachment
                      ? "Tambahkan keterangan media (opsional) atau langsung tekan Kirim..."
                      : `Tulis balasan atau seret foto/video untuk ${selectedQueue.nama}...`
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendReply();
                    }
                  }}
                  className="w-full max-h-32 resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-[13px] text-fg placeholder:text-fg-3 outline-none leading-relaxed"
                />

                <div className="px-2.5 py-2 border-t border-line/70 flex items-center justify-between gap-2 bg-surface-2/35">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingMedia || sending}
                      onClick={() => fileInputRef.current?.click()}
                      title="Unggah Foto atau Video (JPG, PNG, MP4, WebM)"
                      className="h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 border bg-surface border-line text-fg-2 hover:text-fg hover:bg-surface-2 transition-colors disabled:opacity-50"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-sky-500" />
                      <span>Foto / Video</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTemplates((v) => !v)}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 border transition-colors ${
                        showTemplates
                          ? "bg-solid text-solid-fg border-transparent"
                          : "bg-surface border-line text-fg-2 hover:text-fg hover:bg-surface-2"
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Template</span>
                    </button>

                    <span className="hidden xl:inline text-[10.5px] text-fg-3 pl-1">
                      Enter kirim • Shift+Enter baris baru
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      sending || uploadingMedia || (!replyText.trim() && !pendingAttachment)
                    }
                    className="btn-solid h-7 px-3.5 text-[11.5px]"
                  >
                    <span>{sending ? "Mengirim..." : "Kirim"}</span>
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-fg-3 mb-3.5">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-semibold text-fg">Chat Pelanggan Omnichannel</h2>
            <p className="text-xs text-fg-3 mt-1 max-w-xs leading-relaxed">
              Pilih percakapan di kolom kiri untuk membaca pesan, melihat foto/video pelanggan, dan mengirim balasan.
            </p>
          </div>
        )}
      </main>

      {/* ================= 3. RIGHT CUSTOMER INFO PANEL ================= */}
      {selectedQueue && activeChannelMeta && showInfoPanel && (
        <aside className="hidden lg:flex w-[276px] shrink-0 flex-col bg-surface border-l border-line overflow-y-auto">
          <div className="h-16 px-4 flex items-center justify-between border-b border-line shrink-0">
            <span className="text-[12.5px] font-semibold text-fg">Info Pelanggan</span>
            <button
              type="button"
              onClick={() => setShowInfoPanel(false)}
              className="btn-ghost h-7 w-7 p-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[color:var(--c-line)]">
            <div className="p-5 text-center">
              <div className="relative inline-block">
                <div
                  className={`w-14 h-14 rounded-full border flex items-center justify-center text-base font-semibold mx-auto ${getAvatarTone(
                    selectedQueue.nama
                  )}`}
                >
                  {getInitials(selectedQueue.nama)}
                </div>
                <span
                  className={`absolute bottom-0 right-0 w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-surface ${activeChannelMeta.badgeBg}`}
                >
                  <ChannelGlyph channel={selectedQueue.channel} className="w-3 h-3" />
                </span>
              </div>
              <h3 className="mt-2.5 text-[14px] font-semibold text-fg">{selectedQueue.nama}</h3>
              <p className="text-[11.5px] text-fg-3 mt-0.5 font-mono">
                {cleanDisplayHandle(selectedQueue.phone)}
              </p>

              <div className="mt-3.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy(cleanDisplayHandle(selectedQueue.phone))}
                  className="btn-outline h-8 text-[11px]"
                >
                  <Copy className="w-3 h-3 text-fg-2" />
                  Salin
                </button>
                <button
                  type="button"
                  onClick={() => setCreateAduanOpen(true)}
                  className="btn-outline h-8 text-[11px]"
                >
                  <FilePlus2 className="w-3 h-3 text-fg-2" />
                  Buat Aduan
                </button>
              </div>
            </div>

            <div className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                <Info className="w-3.5 h-3.5" />
                <span>Detail Saluran</span>
              </div>
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-fg-3">Sumber</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${activeChannelMeta.softPill}`}
                  >
                    <ChannelGlyph channel={selectedQueue.channel} className="w-2.5 h-2.5" />
                    {activeChannelMeta.label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-fg-3">Status</span>
                  <span className="font-medium text-fg">
                    {selectedQueue.status === "RESOLVED"
                      ? "Selesai"
                      : selectedQueue.status === "IN_PROGRESS"
                      ? "Diproses"
                      : "Terbuka"}
                  </span>
                </div>
                {selectedQueue.assignedTo && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-3">Operator</span>
                    <span className="font-medium text-fg truncate">{selectedQueue.assignedTo}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                <FileText className="w-3.5 h-3.5" />
                <span>Tiket Terkait</span>
              </div>

              {selectedQueue.aduanId ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[13px] font-semibold text-primary">
                      #{selectedQueue.aduanId}
                    </span>
                    {linkedAduan && (
                      <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-line text-[10px] font-medium text-fg-2">
                        {linkedAduan.status}
                      </span>
                    )}
                  </div>
                  {linkedAduan && (
                    <div className="text-[11.5px] text-fg-2 space-y-1">
                      <div>Cabang: {linkedAduan.cabang.nama}</div>
                      <div className="font-mono">SR: {linkedAduan.noPelanggan}</div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailAduanId(selectedQueue.aduanId)}
                    className="btn-solid w-full h-8 text-[11.5px]"
                  >
                    Buka Detail Tiket
                  </button>
                </div>
              ) : (
                <p className="text-[11.5px] text-fg-3 leading-relaxed">
                  Belum ada tiket aduan yang tertaut ke percakapan ini.
                </p>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Fullscreen Media Lightbox Modal */}
      <AnimatePresence>
        {lightboxMedia && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxMedia(null)}
            className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            >
              <div className="w-full flex items-center justify-end gap-2">
                <a
                  href={lightboxMedia.url}
                  download
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh / Buka Asli</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxMedia(null)}
                  className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxMedia.url}
                alt="Pratinjau penuh"
                className="max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Linked Ticket Slide-Over Drawer */}
      <TicketDrawer
        aduanId={detailAduanId}
        onClose={() => setDetailAduanId(null)}
        canRejectPhoto
        canReassign
      />

      <AnnouncementPopup
        items={pendingAduan}
        suppressed={createAduanOpen}
        onDismiss={dismissAduanBaru}
        onDismissAll={dismissAllAduanBaru}
        onViewDetail={(id) => {
          dismissAduanBaru(id);
          setDetailAduanId(id);
        }}
      />

      <CreateTicketDrawer
        isOpen={createAduanOpen}
        onClose={() => setCreateAduanOpen(false)}
        onSuccess={() => {
          if (selectedQueue) fetchMessages(selectedQueue.id);
          fetchQueues(true);
        }}
        userCabangId={me?.cabangId}
        userCabangNama={me?.cabangNama}
        canSeeAll={me?.canSeeAll ?? true}
        prefill={
          selectedQueue
            ? {
                namaPelanggan: selectedQueue.nama,
                noHp: cleanDisplayHandle(selectedQueue.phone),
                sumberAduan: selectedQueue.channel === "MOBILE" ? "APLIKASI" : selectedQueue.channel,
              }
            : null
        }
      />
    </div>
  );
}
