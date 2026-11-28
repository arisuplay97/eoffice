"use client";

import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  Radio,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { AduanBaru } from "@/hooks/useAduanBaru";
import {
  JENIS_GANGGUAN_LABELS,
  SUMBER_ADUAN_LABELS,
  PRIORITAS_LABELS,
} from "@/lib/constants";

interface AnnouncementPopupProps {
  items: AduanBaru[];
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  onViewDetail?: (id: string) => void;
  onDashboardRefresh?: () => void;
}

function formatTimeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const seconds = Math.max(0, Math.floor(diff / 1000));
  if (seconds < 10) return "Just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

// Clean subtle 2-tone enterprise chime via Web Audio API
function createAlertChime() {
  let ctx: AudioContext | null = null;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let playing = false;

  function playChime() {
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const notes = [660, 880];
      notes.forEach((freq, i) => {
        const start = now + i * 0.14;
        const osc = ctx!.createOscillator();
        const gain = ctx!.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(ctx!.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    } catch {
      // Ignore audio errors
    }
  }

  return {
    start: () => {
      if (playing) return;
      try {
        ctx = new AudioContext();
        playing = true;
        playChime();
        intervalId = setInterval(playChime, 4500);
      } catch {
        // AudioContext unavailable
      }
    },
    stop: () => {
      playing = false;
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
    isPlaying: () => playing,
  };
}

const PRIORITY_STYLES: Record<string, { bar: string; pill: string; dot: string }> = {
  DARURAT: {
    bar: "bg-red-500",
    pill: "bg-red-500/12 border-red-500/25 text-red-400",
    dot: "bg-red-500",
  },
  TINGGI: {
    bar: "bg-amber-500",
    pill: "bg-amber-500/12 border-amber-500/25 text-amber-400",
    dot: "bg-amber-500",
  },
  SEDANG: {
    bar: "bg-blue-500",
    pill: "bg-blue-500/12 border-blue-500/25 text-blue-400",
    dot: "bg-blue-500",
  },
  RENDAH: {
    bar: "bg-emerald-500",
    pill: "bg-emerald-500/12 border-emerald-500/25 text-emerald-400",
    dot: "bg-emerald-500",
  },
};

export default function AnnouncementPopup({
  items,
  onDismiss,
  onDismissAll,
  onViewDetail,
  onDashboardRefresh,
}: AnnouncementPopupProps) {
  const alarmRef = useRef<ReturnType<typeof createAlertChime> | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (items.length === 0) {
      alarmRef.current?.stop();
      alarmRef.current = null;
      return;
    }
    if (!isMuted && !alarmRef.current) {
      const chime = createAlertChime();
      alarmRef.current = chime;
      chime.start();
    }
  }, [items.length, isMuted]);

  useEffect(() => {
    return () => {
      alarmRef.current?.stop();
      alarmRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (currentIndex >= items.length) {
      setCurrentIndex(Math.max(0, items.length - 1));
    }
  }, [items.length, currentIndex]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        alarmRef.current?.stop();
        alarmRef.current = null;
      } else if (items.length > 0) {
        const chime = createAlertChime();
        alarmRef.current = chime;
        chime.start();
      }
      return next;
    });
  }, [items.length]);

  const handleCloseAll = useCallback(() => {
    alarmRef.current?.stop();
    alarmRef.current = null;
    onDismissAll();
    onDashboardRefresh?.();
  }, [onDismissAll, onDashboardRefresh]);

  const handleInspect = useCallback(() => {
    const current = items[currentIndex] || items[0];
    if (!current) return;
    alarmRef.current?.stop();
    alarmRef.current = null;
    onDismiss(current.id);
    onViewDetail?.(current.id);
  }, [items, currentIndex, onDismiss, onViewDetail]);

  const aduan = items[currentIndex] || items[0];
  const prio = aduan ? PRIORITY_STYLES[aduan.prioritas] || PRIORITY_STYLES.SEDANG : PRIORITY_STYLES.SEDANG;

  return (
    <AnimatePresence>
      {items.length > 0 && aduan && (
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-3 sm:p-5">
          {/* Flat Minimal Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleCloseAll}
            className="absolute inset-0 bg-black/65"
          />

          {/* Crisp Enterprise Alert Modal (Tessera / Linear aesthetic, Dark + Light aware) */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="incoming-ticket-title"
            className="relative z-10 w-full max-w-lg rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Subtle 2px priority indicator bar (no neon glow, no gradient) */}
            <div className={`h-0.5 w-full ${prio.bar}`} />

            {/* Top Header */}
            <div className="px-4 py-3 border-b border-[#24262F] flex items-center justify-between gap-2 bg-[#121317]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${prio.dot}`} />
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${prio.dot}`} />
                </span>
                <h3
                  id="incoming-ticket-title"
                  className="text-xs font-semibold text-[#F3F4F6] truncate"
                >
                  Incoming Ticket Alert
                </h3>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#23252E] text-[#9CA3AF] tabular-nums">
                  {currentIndex + 1} / {items.length}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={isMuted ? "Unmute chime" : "Mute chime"}
                  className="h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleCloseAll}
                  title="Dismiss all"
                  className="h-7 w-7 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              {/* Ticket Header Row */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-semibold tracking-tight text-[#F3F4F6]">
                      {aduan.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${prio.pill}`}
                    >
                      <AlertTriangle className="w-2.5 h-2.5" />
                      {PRIORITAS_LABELS[aduan.prioritas as keyof typeof PRIORITAS_LABELS] || aduan.prioritas}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#D1D5DB]">
                    {JENIS_GANGGUAN_LABELS[aduan.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS] ||
                      aduan.jenisGangguan}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] bg-[#121317] border border-[#24262F] rounded px-2 py-1">
                  <Clock className="w-3 h-3" />
                  <span>{formatTimeAgo(aduan.waktuMasuk)}</span>
                </div>
              </div>

              {/* Structured Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-md bg-[#121317] border border-[#24262F] flex items-center gap-2.5">
                  <User className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#6B7280]">Customer</div>
                    <div className="font-medium text-[#F3F4F6] truncate">
                      {aduan.namaPelanggan}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-md bg-[#121317] border border-[#24262F] flex items-center gap-2.5">
                  <Building2 className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#6B7280]">Branch / Area</div>
                    <div className="font-medium text-[#F3F4F6] truncate">
                      {aduan.cabangNama}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-md bg-[#121317] border border-[#24262F] flex items-center gap-2.5">
                  <Phone className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#6B7280]">Phone / Account</div>
                    <div className="font-mono text-[#E5E7EB] truncate">
                      {aduan.noHp || "-"}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-md bg-[#121317] border border-[#24262F] flex items-center gap-2.5">
                  <Radio className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#6B7280]">Channel</div>
                    <div className="font-medium text-[#E5E7EB] truncate">
                      {SUMBER_ADUAN_LABELS[aduan.sumberAduan] || aduan.sumberAduan}
                    </div>
                  </div>
                </div>
              </div>

              {/* Complaint Description */}
              <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280] mb-1">
                  Report Summary
                </div>
                <p className="text-xs text-[#D1D5DB] leading-relaxed line-clamp-3">
                  {aduan.keterangan || "No additional description provided."}
                </p>
              </div>
            </div>

            {/* Footer Controls */}
            <div className="px-4 py-3 border-t border-[#24262F] bg-[#121317] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((i) => (i - 1 + items.length) % items.length)
                      }
                      className="h-8 w-8 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center"
                      title="Previous ticket"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => (i + 1) % items.length)}
                      className="h-8 w-8 rounded-md bg-[#17181D] hover:bg-[#1E2027] border border-[#252730] text-[#9CA3AF] hover:text-[#F3F4F6] flex items-center justify-center"
                      title="Next ticket"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (items.length === 1) {
                      handleCloseAll();
                    } else {
                      onDismiss(aduan.id);
                    }
                  }}
                  className="h-8 px-3 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-xs font-medium text-[#D1D5DB] transition-colors"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={handleInspect}
                  className="h-8 px-3.5 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>Inspect Ticket</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
