"use client";

import React, { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Loader2, X } from "lucide-react";
import { CABANG_LIST, JENIS_GANGGUAN_LABELS } from "@/lib/constants";
import { broadcastAduanBaru } from "@/hooks/useAduanBaru";

interface ModalInputAduanProps {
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

export default function ModalInputAduan({
  isOpen,
  onClose,
  onSuccess,
  userCabangId,
  userCabangNama,
  canSeeAll = true,
}: ModalInputAduanProps) {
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

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-xl my-4 rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F]">
          <div>
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Input Aduan Manual</h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Auto-priority, auto-unit, dan notifikasi petugas cabang aktif otomatis
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Success View (matching PRD #manualSuccessModal with Copy ID) */}
        {createdResult ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[#F3F4F6]">Aduan Berhasil Dibuat</h4>
              <p className="text-xs text-[#9CA3AF] mt-1">{createdResult.cabangNama}</p>
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#111216] border border-[#252730]">
              <span className="font-mono text-lg font-semibold tracking-wider text-[#F3F4F6]">
                {createdResult.id}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdResult.id);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="p-1 rounded text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
                title="Salin ID Tiket"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="text-[11px] text-[#6B7280]">
              Notif WA Petugas terkirim: {createdResult.petugasNotified} • Status WA Pelanggan:{" "}
              {createdResult.customerNotifStatus}
            </div>
            <div className="pt-2 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setForm({
                    ...INITIAL_FORM,
                    cabangId: !canSeeAll && userCabangId ? userCabangId : "PRY",
                  });
                }}
                className="h-8 px-3.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-xs font-medium text-[#E5E7EB]"
              >
                Input Lagi
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-4 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold"
              >
                Selesai
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
            {error && (
              <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Cabang Pelayanan *
                </label>
                {!canSeeAll && userCabangNama ? (
                  <input
                    type="text"
                    value={userCabangNama}
                    disabled
                    className="enterprise-input opacity-70 cursor-not-allowed"
                  />
                ) : (
                  <select
                    value={form.cabangId}
                    onChange={(e) => setForm({ ...form, cabangId: e.target.value })}
                    className="enterprise-input"
                  >
                    {CABANG_LIST.map((c) => (
                      <option key={c.kode} value={c.kode} className="bg-[#17181D]">
                        {c.nama}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Sumber Aduan
                </label>
                <select
                  value={form.sumberAduan}
                  onChange={(e) => setForm({ ...form, sumberAduan: e.target.value })}
                  className="enterprise-input"
                >
                  <option value="LANGSUNG" className="bg-[#17181D]">Datang Langsung / Loket</option>
                  <option value="TELEPON" className="bg-[#17181D]">Call Center / Telepon</option>
                  <option value="WHATSAPP" className="bg-[#17181D]">WhatsApp</option>
                  <option value="DASHBOARD" className="bg-[#17181D]">Input Manual Dashboard</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Nama Pelanggan *
                </label>
                <input
                  type="text"
                  required
                  value={form.namaPelanggan}
                  onChange={(e) => setForm({ ...form, namaPelanggan: e.target.value })}
                  placeholder="Nama lengkap pelanggan"
                  className="enterprise-input"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  No. Pelanggan (SR)
                </label>
                <input
                  type="text"
                  value={form.noPelanggan}
                  onChange={(e) => setForm({ ...form, noPelanggan: e.target.value })}
                  placeholder="Contoh: 0010082341"
                  className="enterprise-input font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  No. HP / WhatsApp
                </label>
                <input
                  type="text"
                  value={form.noHp}
                  onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                  placeholder="0819xxxxxxxx"
                  className="enterprise-input font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Jenis Gangguan *
                </label>
                <select
                  value={form.jenisGangguan}
                  onChange={(e) => setForm({ ...form, jenisGangguan: e.target.value })}
                  className="enterprise-input"
                >
                  {Object.entries(JENIS_GANGGUAN_LABELS).map(([k, v]) => (
                    <option key={k} value={k} className="bg-[#17181D]">
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Prioritas
                </label>
                <select
                  value={form.prioritas}
                  onChange={(e) => setForm({ ...form, prioritas: e.target.value })}
                  className="enterprise-input"
                >
                  <option value="OTOMATIS" className="bg-[#17181D]">Otomatis (Engine V12)</option>
                  <option value="DARURAT" className="bg-[#17181D]">Darurat</option>
                  <option value="TINGGI" className="bg-[#17181D]">Tinggi</option>
                  <option value="SEDANG" className="bg-[#17181D]">Sedang</option>
                  <option value="RENDAH" className="bg-[#17181D]">Rendah</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Alamat / Patokan Lokasi (bisa sisipkan koordinat GPS)
              </label>
              <input
                type="text"
                value={form.lokasiDetail}
                onChange={(e) => setForm({ ...form, lokasiDetail: e.target.value })}
                placeholder="Jl. Gajah Mada No. 14, depan Masjid"
                className="enterprise-input"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Keterangan Keluhan * (min. 5 karakter)
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                placeholder="Jelaskan kondisi gangguan secara singkat..."
                className="enterprise-input resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#24262F]">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-xs font-medium text-[#D1D5DB]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={loading}
                className="h-8 px-4 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {loading ? "Menyimpan..." : "Simpan Aduan"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
