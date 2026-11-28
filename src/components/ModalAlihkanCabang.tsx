"use client";

import React, { useEffect, useState } from "react";
import { ArrowRightLeft, Loader2, X } from "lucide-react";
import { CABANG_LIST } from "@/lib/constants";

interface ModalAlihkanCabangProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  aduan: {
    id: string;
    cabangKode?: string;
    cabangNama?: string;
    namaPelanggan?: string;
  } | null;
}

export default function ModalAlihkanCabang({
  isOpen,
  onClose,
  onSuccess,
  aduan,
}: ModalAlihkanCabangProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [targetCabangId, setTargetCabangId] = useState("PRY");
  const [alasan, setAlasan] = useState("");

  useEffect(() => {
    if (isOpen && aduan) {
      setError("");
      setAlasan("");
      const firstOther = CABANG_LIST.find((c) => c.kode !== aduan.cabangKode);
      setTargetCabangId(firstOther?.kode || "PRY");
    }
  }, [isOpen, aduan]);

  if (!isOpen || !aduan) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/aduan/${aduan.id}/alihkan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetCabangId, alasan }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal mengalihkan cabang.");
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal mengalihkan cabang.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F]">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Alihkan Cabang</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="p-3 rounded-md bg-[#121317] border border-[#24262F] text-xs">
            <div className="text-[#9CA3AF]">
              Tiket <span className="font-mono font-semibold text-[#F3F4F6]">{aduan.id}</span> (
              {aduan.cabangNama || "-"}) akan dibatalkan dan diterbitkan ulang ke cabang tujuan dengan ID
              baru serta notifikasi otomatis.
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
              Cabang Tujuan *
            </label>
            <select
              value={targetCabangId}
              onChange={(e) => setTargetCabangId(e.target.value)}
              className="enterprise-input"
            >
              {CABANG_LIST.filter((c) => c.kode !== aduan.cabangKode).map((c) => (
                <option key={c.kode} value={c.kode} className="bg-[#17181D]">
                  {c.nama} ({c.kode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
              Alasan Pengalihan *
            </label>
            <textarea
              rows={3}
              required
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Alamat pelanggan termasuk wilayah pelayanan Cabang Jonggat"
              className="enterprise-input resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#24262F]">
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
              className="h-8 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0D0E11] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Mengalihkan..." : "Konfirmasi Alihkan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
