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
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(ctx!.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } catch {
      // ignore audio autoplay restrictions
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
        intervalId = setInterval(playChime, 8_000);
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
    pill: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
    dot: "bg-rose-500",
  },
  TINGGI: {
    bar: "bg-amber-500",
    pill: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  SEDANG: {
    bar: "bg-primary",
    pill: "bg-primary/12 text-primary",
    dot: "bg-primary",
  },
  RENDAH: {
    bar: "bg-emerald-500",
    pill: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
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

  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCloseAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isVisible, handleCloseAll]);

  const prio = aduan ? PRIORITY_STYLE[aduan.prioritas] || PRIORITY_STYLE.SEDANG : PRIORITY_STYLE.SEDANG;

  return (
    <AnimatePresence>
      {isVisible && aduan && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleCloseAll}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="incoming-ticket-title"
            className="relative z-10 w-full max-w-lg rounded-2xl bg-surface shadow-pop overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className={`h-1 w-full ${prio.bar}`} />

            {/* Top Header */}
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`inline-flex rounded-full h-2.5 w-2.5 shrink-0 ${prio.dot}`} />
                <h3 id="incoming-ticket-title" className="text-sm font-semibold text-fg truncate">
                  Notifikasi Aduan Masuk
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-2 text-fg-2 tabular">
                  {currentIndex + 1} / {items.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={isMuted ? "Aktifkan suara" : "Bisukan suara"}
                  className="h-8 w-8 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleCloseAll}
                  title="Tutup semua"
                  className="h-8 w-8 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold tracking-tight text-fg">
                      {aduan.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${prio.pill}`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {PRIORITAS_LABELS[aduan.prioritas as keyof typeof PRIORITAS_LABELS] ||
                        aduan.prioritas}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-fg-2">
                    {JENIS_GANGGUAN_LABELS[
                      aduan.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS
                    ] || aduan.jenisGangguan}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-fg-3 bg-surface-2 rounded-lg px-2.5 py-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatTimeAgo(aduan.waktuMasuk)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="inset-panel p-3 flex items-center gap-2.5">
                  <User className="w-4 h-4 text-fg-3 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-fg-3">Pelanggan</div>
                    <div className="font-semibold text-fg truncate">{aduan.namaPelanggan}</div>
                  </div>
                </div>

                <div className="inset-panel p-3 flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-fg-3 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-fg-3">Cabang / Wilayah</div>
                    <div className="font-semibold text-fg truncate">{aduan.cabangNama}</div>
                  </div>
                </div>

                <div className="inset-panel p-3 flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-fg-3 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-fg-3">No. HP / Pelanggan</div>
                    <div className="font-mono font-medium text-fg truncate">
                      {aduan.noHp || "-"}
                    </div>
                  </div>
                </div>

                <div className="inset-panel p-3 flex items-center gap-2.5">
                  <Radio className="w-4 h-4 text-fg-3 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-fg-3">Sumber Aduan</div>
                    <div className="font-semibold text-fg truncate">
                      {SUMBER_ADUAN_LABELS[aduan.sumberAduan] || aduan.sumberAduan}
                    </div>
                  </div>
                </div>
              </div>

              <div className="inset-panel p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-3 mb-1">
                  Ringkasan Keluhan
                </div>
                <p className="text-xs text-fg leading-relaxed line-clamp-3">
                  {aduan.keterangan || "Tidak ada keterangan tambahan."}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-line flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => (i - 1 + items.length) % items.length)}
                      className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center"
                      title="Tiket sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => (i + 1) % items.length)}
                      className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center"
                      title="Tiket berikutnya"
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
                    if (items.length === 1) handleCloseAll();
                    else onDismiss(aduan.id);
                  }}
                  className="h-9 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 text-xs font-semibold text-fg-2 hover:text-fg transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleInspect}
                  className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>Lihat Detail</span>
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
