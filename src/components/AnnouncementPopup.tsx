"use client";

import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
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
  if (seconds < 10) return "Baru saja";
  if (seconds < 60) return `${seconds} dtk lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} mnt lalu`;
  return `${Math.floor(minutes / 60)} jam lalu`;
}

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
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.1, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(ctx!.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    } catch {
      // ignore autoplay restriction
    }
  }

  return {
    start() {
      if (playing) return;
      playing = true;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!ctx) ctx = new AudioCtx();
        playChime();
        intervalId = setInterval(playChime, 12_000);
      } catch {
        // ignore
      }
    },
    stop() {
      playing = false;
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    },
    destroy() {
      this.stop();
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

const PRIORITY_STYLE: Record<string, { bar: string; pill: string; dot: string }> = {
  DARURAT: {
    bar: "bg-rose-500",
    pill: "bg-rose-500/12 text-rose-500 border-rose-500/20",
    dot: "bg-rose-500",
  },
  TINGGI: {
    bar: "bg-amber-500",
    pill: "bg-amber-500/12 text-amber-500 border-amber-500/20",
    dot: "bg-amber-500",
  },
  SEDANG: {
    bar: "bg-sky-500",
    pill: "bg-sky-500/12 text-sky-500 border-sky-500/20",
    dot: "bg-sky-500",
  },
  RENDAH: {
    bar: "bg-emerald-500",
    pill: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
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
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const chimeRef = useRef<ReturnType<typeof createAlertChime> | null>(null);
  const prevCountRef = useRef(0);

  const isVisible = items.length > 0;
  const aduan = items[currentIndex] || items[0];

  useEffect(() => {
    if (currentIndex >= items.length && items.length > 0) {
      setCurrentIndex(0);
    }
  }, [items.length, currentIndex]);

  useEffect(() => {
    if (!chimeRef.current) chimeRef.current = createAlertChime();

    if (isVisible && !isMuted) {
      chimeRef.current.start();
    } else {
      chimeRef.current.stop();
    }

    if (items.length > prevCountRef.current && onDashboardRefresh) {
      onDashboardRefresh();
    }
    prevCountRef.current = items.length;

    return () => {
      chimeRef.current?.stop();
    };
  }, [isVisible, isMuted, items.length, onDashboardRefresh]);

  useEffect(() => {
    return () => {
      chimeRef.current?.destroy();
    };
  }, []);

  const handleCloseAll = useCallback(() => {
    chimeRef.current?.stop();
    onDismissAll();
  }, [onDismissAll]);

  const handleInspect = useCallback(() => {
    if (!aduan) return;
    chimeRef.current?.stop();
    onViewDetail?.(aduan.id);
  }, [aduan, onViewDetail]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) chimeRef.current?.stop();
      else if (isVisible) chimeRef.current?.start();
      return next;
    });
  }, [isVisible]);

  const prio = aduan
    ? PRIORITY_STYLE[aduan.prioritas] || PRIORITY_STYLE.SEDANG
    : PRIORITY_STYLE.SEDANG;

  return (
    <AnimatePresence>
      {isVisible && aduan && (
        <motion.aside
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[90] w-[372px] max-w-[calc(100vw-2rem)] rounded-xl bg-surface border border-line-strong shadow-pop overflow-hidden"
        >
          <div className={`h-[2.5px] w-full ${prio.bar}`} />

          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-line flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${prio.dot}`} />
              <span className="text-xs font-semibold text-fg truncate">Aduan Baru Masuk</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-2 border border-line text-fg-2 tabular">
                {currentIndex + 1}/{items.length}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                title={isMuted ? "Aktifkan suara" : "Bisukan suara"}
                className="btn-ghost h-6 w-6 p-0"
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleCloseAll}
                title="Tutup semua"
                className="btn-ghost h-6 w-6 p-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold text-fg">{aduan.id}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${prio.pill}`}
                  >
                    {PRIORITAS_LABELS[aduan.prioritas as keyof typeof PRIORITAS_LABELS] ||
                      aduan.prioritas}
                  </span>
                </div>
                <div className="text-xs font-medium text-fg-2 mt-0.5 truncate">
                  {aduan.namaPelanggan} •{" "}
                  {JENIS_GANGGUAN_LABELS[
                    aduan.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS
                  ] || aduan.jenisGangguan}
                </div>
              </div>
              <span className="text-[10.5px] text-fg-3 inline-flex items-center gap-1 shrink-0 tabular">
                <Clock className="w-3 h-3" />
                {formatTimeAgo(aduan.waktuMasuk)}
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-fg-3">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{aduan.cabangNama}</span>
              <span>•</span>
              <span className="truncate">
                {SUMBER_ADUAN_LABELS[aduan.sumberAduan] || aduan.sumberAduan}
              </span>
            </div>

            <p className="text-[11.5px] text-fg-2 leading-relaxed line-clamp-2 bg-surface-2/60 border border-line rounded-lg px-2.5 py-2">
              {aduan.keterangan || "Tidak ada keterangan tambahan."}
            </p>
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2.5 border-t border-line bg-surface-2/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => (i - 1 + items.length) % items.length)}
                    className="btn-outline h-7 w-7 p-0"
                    title="Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => (i + 1) % items.length)}
                    className="btn-outline h-7 w-7 p-0"
                    title="Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                onClick={() => {
                  if (items.length === 1) handleCloseAll();
                  else onDismiss(aduan.id);
                }}
                className="btn-outline h-7 px-2.5 text-[11px]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleInspect}
                className="btn-solid h-7 px-3 text-[11px]"
              >
                <span>Buka Tiket</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
