"use client";

import React, { useEffect, useRef, useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import type { AduanBaru } from "@/hooks/useAduanBaru";
import type { AduanSelesaiItem } from "@/hooks/useAduanSelesai";
import {
  JENIS_GANGGUAN_LABELS,
  SUMBER_ADUAN_LABELS,
  PRIORITAS_LABELS,
} from "@/lib/constants";

function formatTimeAgo(isoStr?: string): string {
  if (!isoStr) return "Baru saja";
  const diff = Date.now() - new Date(isoStr).getTime();
  const seconds = Math.max(0, Math.floor(diff / 1000));
  if (seconds < 10) return "Baru saja";
  if (seconds < 60) return `${seconds} dtk lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} mnt lalu`;
  return `${Math.floor(minutes / 60)} jam lalu`;
}

function createTonePlayer(notes: number[], repeatMs: number | null) {
  let ctx: AudioContext | null = null;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let playing = false;

  function playNotes() {
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      notes.forEach((freq, i) => {
        const start = now + i * 0.14;
        const osc = ctx!.createOscillator();
        const gain = ctx!.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(ctx!.destination);
        osc.start(start);
        osc.stop(start + 0.26);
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
        playNotes();
        if (repeatMs) {
          intervalId = setInterval(playNotes, repeatMs);
        }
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

/* =====================================================================
   1. CENTERED POPUP: ADUAN BARU MASUK (Red SVG Animation, Zero Colored Card Borders)
   ===================================================================== */
interface AnnouncementPopupProps {
  items: AduanBaru[];
  suppressed?: boolean;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  onViewDetail?: (id: string) => void;
  onDashboardRefresh?: () => void;
}

export default function AnnouncementPopup({
  items,
  suppressed = false,
  onDismiss,
  onDismissAll,
  onViewDetail,
  onDashboardRefresh,
}: AnnouncementPopupProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const chimeRef = useRef<ReturnType<typeof createTonePlayer> | null>(null);
  const prevCountRef = useRef(0);

  const isVisible = !suppressed && items.length > 0;
  const aduan = items[currentIndex] || items[0];

  useEffect(() => {
    if (currentIndex >= items.length && items.length > 0) {
      setCurrentIndex(0);
    }
  }, [items.length, currentIndex]);

  useEffect(() => {
    if (!chimeRef.current) chimeRef.current = createTonePlayer([660, 880], 10_000);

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

  return (
    <AnimatePresence>
      {isVisible && aduan && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleCloseAll}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Notifikasi Aduan Baru Masuk"
            className="relative z-10 w-full max-w-[490px] rounded-2xl bg-surface shadow-pop overflow-hidden"
          >
            {/* Top-Right Subtle Controls (No Colored Card Border!) */}
            <div className="px-5 pt-4 flex items-center justify-between">
              <span className="text-xs font-medium text-fg-3 tabular">
                {items.length > 1 ? `Antrean ${currentIndex + 1} dari ${items.length}` : "Notifikasi Langsung"}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={isMuted ? "Aktifkan suara" : "Bisukan suara"}
                  className="btn-ghost h-8 w-8 p-0"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleCloseAll}
                  title="Tutup"
                  className="btn-ghost h-8 w-8 p-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Hero Red SVG Animation from Zip */}
            <div className="px-6 pt-1 pb-2 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/animations/aduan-baru-terang.svg"
                alt="Animasi Aduan Baru"
                className="w-[270px] sm:w-[300px] h-[172px] object-contain select-none pointer-events-none dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/animations/aduan-baru.svg"
                alt=""
                loading="lazy"
                className="hidden w-[270px] sm:w-[300px] h-[172px] object-contain select-none pointer-events-none dark:block"
              />
            </div>

            {/* Ticket Details */}
            <div className="px-6 pb-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-base font-bold tracking-tight text-fg">
                    {aduan.id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-surface-2 text-[11px] font-semibold text-fg-2">
                    {PRIORITAS_LABELS[aduan.prioritas as keyof typeof PRIORITAS_LABELS] ||
                      aduan.prioritas}
                  </span>
                </div>
                <span className="text-xs text-fg-3 inline-flex items-center gap-1.5 shrink-0 tabular">
                  <Clock className="w-3.5 h-3.5" />
                  {formatTimeAgo(aduan.waktuMasuk)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3 flex items-center gap-1">
                    <User className="w-3 h-3" />
                    Pelanggan
                  </div>
                  <div className="text-[13.5px] font-semibold text-fg truncate">
                    {aduan.namaPelanggan}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3 flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    Cabang
                  </div>
                  <div className="text-[13.5px] font-semibold text-fg truncate">
                    {aduan.cabangNama}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3">Kategori Gangguan</div>
                  <div className="text-[13px] font-medium text-fg truncate">
                    {JENIS_GANGGUAN_LABELS[
                      aduan.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS
                    ] || aduan.jenisGangguan}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3">Sumber Laporan</div>
                  <div className="text-[13px] font-medium text-fg truncate">
                    {SUMBER_ADUAN_LABELS[aduan.sumberAduan] || aduan.sumberAduan}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-surface-2/75 px-3.5 py-2.5">
                <p className="text-[12.5px] text-fg-2 leading-relaxed line-clamp-2">
                  {aduan.keterangan || "Tidak ada keterangan tambahan."}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-surface-2/40 border-t border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((i) => (i - 1 + items.length) % items.length)
                      }
                      className="btn-outline h-9 w-9 p-0"
                      title="Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => (i + 1) % items.length)}
                      className="btn-outline h-9 w-9 p-0"
                      title="Berikutnya"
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
                  className="btn-outline h-9 px-4 text-xs"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleInspect}
                  className="btn-solid h-9 px-4 text-xs"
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

/* =====================================================================
   2. CENTERED POPUP: ADUAN SELESAI (Blue SVG Animation, Zero Colored Card Borders)
   ===================================================================== */
interface CompletedPopupProps {
  items: AduanSelesaiItem[];
  suppressed?: boolean;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  onViewDetail?: (id: string) => void;
  onDashboardRefresh?: () => void;
}

export function CompletedPopup({
  items,
  suppressed = false,
  onDismiss,
  onDismissAll,
  onViewDetail,
  onDashboardRefresh,
}: CompletedPopupProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const chimeRef = useRef<ReturnType<typeof createTonePlayer> | null>(null);
  const prevCountRef = useRef(0);

  const isVisible = !suppressed && items.length > 0;
  const aduan = items[currentIndex] || items[0];

  useEffect(() => {
    if (currentIndex >= items.length && items.length > 0) {
      setCurrentIndex(0);
    }
  }, [items.length, currentIndex]);

  useEffect(() => {
    if (!chimeRef.current) chimeRef.current = createTonePlayer([523.25, 659.25, 783.99], null);

    if (items.length > prevCountRef.current) {
      if (!suppressed) chimeRef.current.start();
      onDashboardRefresh?.();
    }
    prevCountRef.current = items.length;

    return () => {
      chimeRef.current?.stop();
    };
  }, [items.length, suppressed, onDashboardRefresh]);

  useEffect(() => {
    return () => {
      chimeRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismissAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isVisible, onDismissAll]);

  return (
    <AnimatePresence>
      {isVisible && aduan && (
        <div className="fixed inset-0 z-[94] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onDismissAll}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Notifikasi Aduan Selesai"
            className="relative z-10 w-full max-w-[490px] rounded-2xl bg-surface shadow-pop overflow-hidden"
          >
            {/* Top-Right Subtle Controls (No Colored Card Border!) */}
            <div className="px-5 pt-4 flex items-center justify-between">
              <span className="text-xs font-medium text-fg-3 tabular">
                {items.length > 1 ? `Selesai ${currentIndex + 1} dari ${items.length}` : "Penanganan Tuntas"}
              </span>
              <button
                type="button"
                onClick={onDismissAll}
                title="Tutup"
                className="btn-ghost h-8 w-8 p-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hero Blue Confetti SVG Animation from Zip */}
            <div className="px-6 pt-1 pb-2 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/animations/aduan-selesai-terang.svg"
                alt="Animasi Aduan Selesai"
                className="w-[270px] sm:w-[300px] h-[172px] object-contain select-none pointer-events-none dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/animations/aduan-selesai.svg"
                alt=""
                loading="lazy"
                className="hidden w-[270px] sm:w-[300px] h-[172px] object-contain select-none pointer-events-none dark:block"
              />
            </div>

            {/* Completed Ticket Details */}
            <div className="px-6 pb-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                <span className="font-mono text-base font-bold tracking-tight text-fg">
                  {aduan.id}
                </span>
                <span className="text-xs text-fg-3 inline-flex items-center gap-1.5 shrink-0 tabular">
                  <Clock className="w-3.5 h-3.5" />
                  {formatTimeAgo(aduan.waktuSelesai)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3 flex items-center gap-1">
                    <User className="w-3 h-3" />
                    Pelanggan
                  </div>
                  <div className="text-[13.5px] font-semibold text-fg truncate">
                    {aduan.namaPelanggan}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3 flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    Cabang
                  </div>
                  <div className="text-[13.5px] font-semibold text-fg truncate">
                    {aduan.cabangNama}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3">Kategori Gangguan</div>
                  <div className="text-[13px] font-medium text-fg truncate">
                    {JENIS_GANGGUAN_LABELS[
                      aduan.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS
                    ] || aduan.jenisGangguan}
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] text-fg-3 flex items-center gap-1">
                    <Wrench className="w-3 h-3" />
                    Pelaksana
                  </div>
                  <div className="text-[13px] font-medium text-fg truncate">
                    {aduan.petugasNama || "Tim Teknis"}
                  </div>
                </div>
              </div>

              {aduan.keterangan && (
                <div className="rounded-xl bg-surface-2/75 px-3.5 py-2.5">
                  <p className="text-[12.5px] text-fg-2 leading-relaxed line-clamp-2">
                    {aduan.keterangan}
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-surface-2/40 border-t border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((i) => (i - 1 + items.length) % items.length)
                      }
                      className="btn-outline h-9 w-9 p-0"
                      title="Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => (i + 1) % items.length)}
                      className="btn-outline h-9 w-9 p-0"
                      title="Berikutnya"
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
                    if (items.length === 1) onDismissAll();
                    else onDismiss(aduan.id);
                  }}
                  className="btn-outline h-9 px-4 text-xs"
                >
                  Tutup
                </button>
                {onViewDetail && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = aduan.id;
                      onDismiss(id);
                      onViewDetail(id);
                    }}
                    className="btn-solid h-9 px-4 text-xs"
                  >
                    <span>Lihat Detail</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
