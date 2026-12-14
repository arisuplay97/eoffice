"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Lottie } from "lottie-react";
import completedGreenAnim from "@/assets/completed-green.json";
import {
  AlertCircle,
  Building2,
  Check,
  Copy,
  Droplet,
  FileText,
  Gauge,
  Hash,
  Loader2,
  MapPin,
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
  /** Isian awal, mis. saat dibuka dari Chat Pelanggan. */
  prefill?: { namaPelanggan?: string; noHp?: string; sumberAduan?: string; keterangan?: string } | null;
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

export function SourceLogo({ value, className = "w-4 h-4" }: { value: string; className?: string }) {
  if (value === "WHATSAPP") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-emerald-500`} aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 13.97c-.24.68-1.41 1.31-1.95 1.39-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.83 2.02.9 2.17.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.26 1.64 2.04 1.13 1 2.08 1.31 2.38 1.46.29.15.46.12.63-.07.17-.2.73-.85.93-1.14.19-.29.39-.24.66-.15.27.1 1.7.8 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
      </svg>
    );
  }
  if (value === "FACEBOOK") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-[#1877F2]`} aria-hidden="true">
        <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.19 2.24.19v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99C18.34 21.13 22 16.99 22 12Z" />
      </svg>
    );
  }
  if (value === "INSTAGRAM") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-[#E1306C]`} aria-hidden="true">
        <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
      </svg>
    );
  }
  if (value === "APLIKASI") {
    return <Smartphone className={`${className} text-sky-400`} />;
  }
  return <Store className={`${className} text-amber-400`} />;
}

const SOURCE_DESC: Record<string, string> = {
  LANGSUNG: "Loket / kantor",
  WHATSAPP: "WA / Telepon",
  APLIKASI: "Aplikasi pelanggan",
  FACEBOOK: "Halaman / Inbox FB",
  INSTAGRAM: "DM / Komentar IG",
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
  { value: "OTOMATIS", label: "Otomatis", dot: "bg-sky-400" },
  { value: "DARURAT", label: "Darurat", dot: "bg-rose-500" },
  { value: "TINGGI", label: "Tinggi", dot: "bg-amber-400" },
  { value: "SEDANG", label: "Sedang", dot: "bg-blue-400" },
  { value: "RENDAH", label: "Rendah", dot: "bg-emerald-400" },
];

export function CreateTicketDrawer({
  isOpen,
  onClose,
  onSuccess,
  userCabangId,
  userCabangNama,
  canSeeAll = true,
  prefill,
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
  const [metaChats, setMetaChats] = useState<Array<{ id: string; nama: string; lastCustomerAt: string | null }>>([]);
  const isMetaSource = form.sumberAduan === "INSTAGRAM" || form.sumberAduan === "FACEBOOK";
  const metaLabel = form.sumberAduan === "INSTAGRAM" ? "Instagram" : "Facebook";

  useEffect(() => {
    if (!isOpen || !isMetaSource) {
      setMetaChats([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/aduan/chat-aktif?channel=${form.sumberAduan}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setMetaChats(d.ok && Array.isArray(d.items) ? d.items : []);
      })
      .catch(() => {
        if (!cancelled) setMetaChats([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isMetaSource, form.sumberAduan]);

  useEffect(() => {
    if (isOpen) {
      setError("");
      setCreatedResult(null);
      setCopied(false);
      setForm({
        ...INITIAL_FORM,
        cabangId: !canSeeAll && userCabangId ? userCabangId : "PRY",
        ...(prefill
          ? {
              namaPelanggan: prefill.namaPelanggan || "",
              noHp: prefill.noHp || "",
              sumberAduan: prefill.sumberAduan || INITIAL_FORM.sumberAduan,
              keterangan: prefill.keterangan || "",
            }
          : {}),
      });
    }
    // prefill sengaja hanya dibaca saat drawer dibuka
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-xl h-full bg-surface border-l border-line-strong shadow-pop flex flex-col"
          >
            {/* Clean Header (No Water Icon) */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-line shrink-0">
              <div>
                <h2 className="text-[14.5px] font-semibold text-fg leading-tight">
                  Tiket Aduan Baru
                </h2>
                <p className="text-[11px] text-fg-3 mt-0.5">
                  Pilih sumber laporan, kategori gangguan, dan detail pelanggan
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="btn-ghost h-8 w-8 p-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {createdResult ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="py-8 text-center space-y-5"
                >
                  <div className="w-28 h-28 mx-auto -my-2 flex items-center justify-center">
                    <Lottie
                      src={completedGreenAnim}
                      autoplay
                      loop={false}
                      className="w-28 h-28"
                    />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-fg">Aduan Berhasil Dicatat</h3>
                    <p className="text-xs text-fg-2 mt-1">{createdResult.cabangNama}</p>
                  </div>

                  <div className="inline-flex items-center gap-3.5 px-5 py-3 rounded-xl bg-surface-2 border border-line">
                    <div className="text-left">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-3">
                        Nomor Tiket
                      </div>
                      <div className="font-mono text-xl font-bold tracking-wider text-fg">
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
                      className="btn-outline h-8 w-8 p-0"
                      title="Salin Nomor Tiket"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="max-w-sm mx-auto inset-panel p-3 text-xs text-fg-2 flex items-center justify-center gap-4">
                    <span>
                      WA Petugas: <strong className="text-fg">{createdResult.petugasNotified}</strong>
                    </span>
                    <span className="text-fg-3">•</span>
                    <span>
                      Pesan Pelanggan: <strong className="text-fg">{createdResult.customerNotifStatus}</strong>
                    </span>
                  </div>

                  <div className="pt-2 flex justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedResult(null);
                        setForm({
                          ...INITIAL_FORM,
                          cabangId: !canSeeAll && userCabangId ? userCabangId : "PRY",
                        });
                      }}
                      className="btn-outline h-9 px-4"
                    >
                      Buat Tiket Lain
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="btn-solid h-9 px-5"
                    >
                      Selesai
                    </button>
                  </div>
                </motion.div>
              ) : (
                <form id="create-ticket-form" onSubmit={handleSubmit} className="space-y-5">
                  {error && (
                    <div className="p-3 rounded-lg bg-rose-500/12 border border-rose-500/20 text-rose-500 text-xs font-medium">
                      {error}
                    </div>
                  )}

                  {/* 1. Sumber Laporan — 5 Tactile Selector Cards with Brand Logos */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 block">
                      1. Sumber Laporan
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {SUMBER_ADUAN_OPTIONS.map((opt) => {
                        const active = form.sumberAduan === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setForm({ ...form, sumberAduan: opt.value, noHp: "" })}
                            className={`p-2.5 rounded-xl text-left border transition-all flex flex-col gap-1.5 ${
                              active
                                ? "bg-surface-2 border-line-strong ring-1 ring-fg/25 text-fg"
                                : "bg-surface border-line text-fg-2 hover:bg-surface-2/60 hover:text-fg"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <SourceLogo value={opt.value} className="w-4 h-4" />
                              {active && <Check className="w-3.5 h-3.5 text-fg" />}
                            </div>
                            <div>
                              <div className="text-[11.5px] font-semibold leading-tight">
                                {opt.label}
                              </div>
                              <div className="text-[10px] text-fg-3 mt-0.5">
                                {SOURCE_DESC[opt.value] || "Saluran resmi"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Kategori Gangguan — 2-Column Tactile Grid */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 block">
                      2. Kategori Gangguan
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {Object.entries(JENIS_GANGGUAN_LABELS).map(([key, label]) => {
                        const Icon = JENIS_ICONS[key] || FileText;
                        const active = form.jenisGangguan === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setForm({ ...form, jenisGangguan: key })}
                            className={`px-3 py-2 rounded-lg border text-left transition-all flex items-center gap-2 ${
                              active
                                ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                                : "bg-surface border-line text-fg-2 hover:bg-surface-2 hover:text-fg font-medium"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="text-xs leading-tight">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Informasi Pelanggan & Lokasi */}
                  <div className="pt-1 border-t border-line space-y-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                      3. Informasi Pelanggan &amp; Lokasi
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="label">Nama Pelanggan *</label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={form.namaPelanggan}
                            onChange={(e) => setForm({ ...form, namaPelanggan: e.target.value })}
                            placeholder="Nama lengkap"
                            className="field pl-9"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="label">Cabang Pelayanan *</label>
                        <div className="relative">
                          <Building2 className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          {!canSeeAll && userCabangNama ? (
                            <input
                              type="text"
                              value={userCabangNama}
                              disabled
                              className="field pl-9"
                            />
                          ) : (
                            <select
                              value={form.cabangId}
                              onChange={(e) => setForm({ ...form, cabangId: e.target.value })}
                              className="field pl-9"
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="label">No. Pelanggan (SR)</label>
                        <div className="relative">
                          <Hash className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={form.noPelanggan}
                            onChange={(e) => setForm({ ...form, noPelanggan: e.target.value })}
                            placeholder="Nomor pelanggan"
                            className="field pl-9 font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="label">{isMetaSource ? `ID ${metaLabel} / No. HP` : "No. HP / WhatsApp"}</label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={form.noHp}
                            onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                            placeholder={isMetaSource ? "ID dari Chat Pelanggan" : "0819xxxxxxxx"}
                            className="field pl-9 font-mono"
                          />
                        </div>
                        {isMetaSource && (
                          <div className="mt-2">
                            <select
                              value={metaChats.some((c) => c.id === form.noHp) ? form.noHp : ""}
                              onChange={(e) => {
                                const chat = metaChats.find((c) => c.id === e.target.value);
                                setForm({
                                  ...form,
                                  noHp: e.target.value,
                                  namaPelanggan: form.namaPelanggan || chat?.nama || "",
                                });
                              }}
                              disabled={metaChats.length === 0}
                              className="field text-xs"
                            >
                              <option value="">
                                {metaChats.length === 0
                                  ? `Tidak ada chat ${metaLabel} aktif (24 jam)`
                                  : `Pilih dari chat ${metaLabel} aktif (${metaChats.length})`}
                              </option>
                              {metaChats.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nama} · {c.id}
                                </option>
                              ))}
                            </select>
                            <p className="mt-1 text-[11px] text-fg-3">
                              ID tiket dikirim otomatis ke chat {metaLabel} ini bila jendela 24 jam masih aktif.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="label">Alamat / Patokan Lokasi (bisa sisipkan GPS)</label>
                      <div className="relative">
                        <MapPin className="w-3.5 h-3.5 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={form.lokasiDetail}
                          onChange={(e) => setForm({ ...form, lokasiDetail: e.target.value })}
                          placeholder="Jl. Gajah Mada No. 14, depan Masjid"
                          className="field pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4. Keterangan & Prioritas */}
                  <div className="pt-1 border-t border-line space-y-3.5">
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
                        <span className="text-[11px] font-medium text-fg-2 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                          Tingkat Prioritas
                        </span>
                        <span className="text-[10.5px] text-fg-3">
                          Deteksi otomatis kata kunci darurat
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PRIORITAS_CHIPS.map((p) => {
                          const active = form.prioritas === p.value;
                          return (
                            <button
                              key={p.value}
                              type="button"
                              onClick={() => setForm({ ...form, prioritas: p.value })}
                              className={`h-7 px-2.5 rounded-lg border text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-all ${
                                active
                                  ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                                  : "bg-surface border-line text-fg-2 hover:bg-surface-2 hover:text-fg"
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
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
              <div className="px-5 py-3.5 border-t border-line flex items-center justify-between gap-3 shrink-0 bg-surface">
                <span className="text-[11px] text-fg-3 hidden sm:inline">
                  Tekan ESC untuk menutup
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn-outline h-9 px-4"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    form="create-ticket-form"
                    disabled={loading}
                    className="btn-solid h-9 px-5"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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
