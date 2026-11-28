"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Droplet,
  Droplets,
  FileText,
  Gauge,
  Hash,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  PlusCircle,
  Receipt,
  Smartphone,
  Sparkles,
  Store,
  User,
  Waves,
  Wrench,
  X,
} from "lucide-react";
import {
  CABANG_LIST,
  JENIS_GANGGUAN_LABELS,
  SUMBER_ADUAN_OPTIONS,
} from "@/lib/constants";
import { broadcastAduanBaru } from "@/hooks/useAduanBaru";

interface CreateTicketDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  userCabangId?: string | null;
  userCabangNama?: string | null;
  canSeeAll?: boolean;
}

const INITIAL_FORM = {
  cabangId: "PRY",
  namaPelanggan: "",
  noPelanggan: "",
  noHp: "",
  jenisGangguan: "AIR_MATI",
  prioritas: "OTOMATIS",
  sumberAduan: "LANGSUNG",
  lokasiDetail: "",
  keterangan: "",
};

const SOURCE_META: Record<
  string,
  { icon: typeof Store; desc: string; activeTone: string }
> = {
  LANGSUNG: {
    icon: Store,
    desc: "Loket / kantor",
    activeTone: "bg-amber-500/12 text-amber-700 dark:text-amber-400 ring-2 ring-amber-500/40",
  },
  WHATSAPP: {
    icon: MessageSquare,
    desc: "WA / Telepon",
    activeTone: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 ring-2 ring-emerald-500/40",
  },
  APLIKASI: {
    icon: Smartphone,
    desc: "Aplikasi pelanggan",
    activeTone: "bg-primary/12 text-primary ring-2 ring-primary/40",
  },
};

const JENIS_ICONS: Record<string, typeof Droplet> = {
  AIR_MATI: Droplet,
  TEKANAN_RENDAH: Gauge,
  AIR_KERUH: Waves,
  PIPA_BOCOR: Wrench,
  METER_BERMASALAH: AlertCircle,
  TAGIHAN: Receipt,
  SAMBUNGAN_BARU: PlusCircle,
  LAINNYA: FileText,
};

const PRIORITAS_CHIPS = [
  { value: "OTOMATIS", label: "Otomatis", dot: "bg-primary" },
  { value: "DARURAT", label: "Darurat", dot: "bg-rose-500" },
  { value: "TINGGI", label: "Tinggi", dot: "bg-amber-500" },
  { value: "SEDANG", label: "Sedang", dot: "bg-sky-500" },
  { value: "RENDAH", label: "Rendah", dot: "bg-emerald-500" },
];

export function CreateTicketDrawer({
  isOpen,
  onClose,
  onSuccess,
  userCabangId,
  userCabangNama,
  canSeeAll = true,
}: CreateTicketDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [createdResult, setCreatedResult] = useState<{
    id: string;
    cabangNama: string;
    petugasNotified: number;
    customerNotifStatus: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError("");
      setCreatedResult(null);
      setCopied(false);
      setForm({
        ...INITIAL_FORM,
        cabangId: !canSeeAll && userCabangId ? userCabangId : "PRY",
      });
    }
  }, [isOpen, canSeeAll, userCabangId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/aduan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          cabang: form.cabangId,
          desa: form.lokasiDetail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyimpan aduan.");
      }

      if (data.aduan) {
        broadcastAduanBaru({
          id: data.aduan.id,
          namaPelanggan: data.aduan.namaPelanggan,
          noPelanggan: data.aduan.noPelanggan,
          noHp: data.aduan.noHp,
          jenisGangguan: data.aduan.jenisGangguan,
          prioritas: data.aduan.prioritas,
          cabangNama: data.aduan.cabang?.nama || userCabangNama || "Cabang",
          wilayah: data.aduan.wilayah,
          waktuMasuk: data.aduan.waktuMasuk,
          sumberAduan: data.aduan.sumberAduan,
          keterangan: data.aduan.keterangan || "",
        });
      }

      setCreatedResult({
        id: data.aduan.id,
        cabangNama: data.aduan.cabang?.nama || "-",
        petugasNotified: data.petugasNotif?.sent ?? 0,
        customerNotifStatus: data.notifikasiPelangganStatus || "SKIPPED",
      });
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-xl h-full bg-surface shadow-pop flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-5 flex items-center justify-between border-b border-line shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-fg leading-tight">
                    Tiket Aduan Baru
                  </h2>
                  <p className="text-xs text-fg-3 mt-0.5">
                    Pilih jenis gangguan dan lengkapi detail pelanggan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {createdResult ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="py-10 text-center space-y-6"
                >
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-fg">Aduan Berhasil Dicatat</h3>
                    <p className="text-sm text-fg-2 mt-1">{createdResult.cabangNama}</p>
                  </div>

                  <div className="inline-flex items-center gap-3.5 px-6 py-3.5 rounded-2xl bg-surface-2">
                    <div className="text-left">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-3">
                        Nomor Tiket
                      </div>
                      <div className="font-mono text-2xl font-bold tracking-wider text-fg">
                        {createdResult.id}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(createdResult.id);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      }}
                      className="h-10 w-10 rounded-xl bg-surface hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center shadow-card transition-colors"
                      title="Salin Nomor Tiket"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="max-w-sm mx-auto inset-panel p-3.5 text-xs text-fg-2 flex items-center justify-center gap-4">
                    <span>
                      WA Petugas: <strong className="text-fg">{createdResult.petugasNotified}</strong>
                    </span>
                    <span className="text-fg-3">•</span>
                    <span>
                      WA Pelanggan: <strong className="text-fg">{createdResult.customerNotifStatus}</strong>
                    </span>
                  </div>

                  <div className="pt-2 flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedResult(null);
                        setForm({
                          ...INITIAL_FORM,
                          cabangId: !canSeeAll && userCabangId ? userCabangId : "PRY",
                        });
                      }}
                      className="h-10 px-5 rounded-xl bg-surface-2 hover:bg-surface-3 text-sm font-semibold text-fg transition-colors"
                    >
                      Buat Tiket Lain
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-10 px-6 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold transition-colors"
                    >
                      Selesai
                    </button>
                  </div>
                </motion.div>
              ) : (
                <form id="create-ticket-form" onSubmit={handleSubmit} className="space-y-6">
                  {error && (
                    <div className="p-3.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-medium">
                      {error}
                    </div>
                  )}

                  {/* 1. Sumber Aduan — 3 Tactile Selector Cards */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-fg">1. Sumber Laporan</span>
                      <span className="text-[11px] text-fg-3">Pilih salah satu</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {SUMBER_ADUAN_OPTIONS.map((opt) => {
                        const meta = SOURCE_META[opt.value] || SOURCE_META.LANGSUNG;
                        const Icon = meta.icon;
                        const active = form.sumberAduan === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setForm({ ...form, sumberAduan: opt.value })}
                            className={`relative p-3 rounded-2xl text-left transition-all flex flex-col gap-2 ${
                              active
                                ? meta.activeTone
                                : "bg-surface-2 text-fg-2 hover:bg-surface-3 hover:text-fg"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <Icon className="w-4 h-4" />
                              {active && (
                                <span className="w-4 h-4 rounded-full bg-current/15 flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                              <div className="text-[10px] opacity-75 mt-0.5">{meta.desc}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Jenis Gangguan — Tactile Visual Chip Grid (2 cols, zero truncation) */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-fg block">2. Kategori Gangguan</span>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(JENIS_GANGGUAN_LABELS).map(([key, label]) => {
                        const Icon = JENIS_ICONS[key] || FileText;
                        const active = form.jenisGangguan === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setForm({ ...form, jenisGangguan: key })}
                            className={`px-3.5 py-2.5 rounded-xl text-left transition-all flex items-center gap-2.5 ${
                              active
                                ? "bg-primary text-primary-fg shadow-card font-semibold"
                                : "bg-surface-2 text-fg-2 hover:bg-surface-3 hover:text-fg font-medium"
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="text-xs leading-tight">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Detail Pelanggan & Cabang */}
                  <div className="inset-panel p-4 sm:p-5 space-y-4">
                    <div className="text-xs font-semibold text-fg">3. Informasi Pelanggan &amp; Lokasi</div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="label">Nama Pelanggan *</label>
                        <div className="relative">
                          <User className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={form.namaPelanggan}
                            onChange={(e) => setForm({ ...form, namaPelanggan: e.target.value })}
                            placeholder="Nama lengkap"
                            className="field bg-surface pl-10"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="label">Cabang Pelayanan *</label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          {!canSeeAll && userCabangNama ? (
                            <input
                              type="text"
                              value={userCabangNama}
                              disabled
                              className="field bg-surface pl-10"
                            />
                          ) : (
                            <select
                              value={form.cabangId}
                              onChange={(e) => setForm({ ...form, cabangId: e.target.value })}
                              className="field bg-surface pl-10"
                            >
                              {CABANG_LIST.map((c) => (
                                <option key={c.kode} value={c.kode}>
                                  {c.nama}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="label">No. Pelanggan (SR)</label>
                        <div className="relative">
                          <Hash className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={form.noPelanggan}
                            onChange={(e) => setForm({ ...form, noPelanggan: e.target.value })}
                            placeholder="0010082341"
                            className="field bg-surface pl-10 font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="label">No. HP / WhatsApp</label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={form.noHp}
                            onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                            placeholder="0819xxxxxxxx"
                            className="field bg-surface pl-10 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="label">Alamat / Patokan Lokasi (bisa sisipkan GPS)</label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-fg-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={form.lokasiDetail}
                          onChange={(e) => setForm({ ...form, lokasiDetail: e.target.value })}
                          placeholder="Jl. Gajah Mada No. 14, depan Masjid"
                          className="field bg-surface pl-10"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4. Keterangan & Prioritas Pills */}
                  <div className="space-y-4">
                    <div>
                      <label className="label">Keterangan Keluhan * (min. 5 karakter)</label>
                      <textarea
                        rows={3}
                        required
                        minLength={5}
                        value={form.keterangan}
                        onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                        placeholder="Uraikan kondisi gangguan secara singkat dan jelas..."
                        className="field resize-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-fg-2 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-primary" />
                          Tingkat Prioritas
                        </span>
                        <span className="text-[11px] text-fg-3">Otomatis mendeteksi kata kunci darurat</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PRIORITAS_CHIPS.map((p) => {
                          const active = form.prioritas === p.value;
                          return (
                            <button
                              key={p.value}
                              type="button"
                              onClick={() => setForm({ ...form, prioritas: p.value })}
                              className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                                active
                                  ? "bg-fg text-canvas font-semibold"
                                  : "bg-surface-2 text-fg-2 hover:bg-surface-3 hover:text-fg"
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full ${p.dot}`} />
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Footer */}
            {!createdResult && (
              <div className="px-6 py-4 border-t border-line flex items-center justify-between gap-3 shrink-0 bg-surface">
                <span className="text-[11px] text-fg-3 hidden sm:inline">
                  Tekan ESC untuk menutup
                </span>
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 text-sm font-medium text-fg-2 hover:text-fg transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    form="create-ticket-form"
                    disabled={loading}
                    className="h-10 px-6 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors shadow-card"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {loading ? "Menyimpan..." : "Terbitkan Tiket"}
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
