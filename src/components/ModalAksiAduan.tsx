"use client";

import React, { useEffect, useState } from "react";
import { ImagePlus, Loader2, Users, X } from "lucide-react";
import { UNIT_LIST } from "@/lib/constants";

interface ModalAksiAduanProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  aduan: {
    id: string;
    namaPelanggan?: string;
    status?: string;
    prioritas?: string;
    unit?: string;
    noHp?: string;
    cabangNama?: string;
  } | null;
}

export default function ModalAksiAduan({
  isOpen,
  onClose,
  onSuccess,
  aduan,
}: ModalAksiAduanProps) {
  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("DALAM_PENGERJAAN");
  const [prioritas, setPrioritas] = useState("SEDANG");
  const [unit, setUnit] = useState("Teknik");
  const [noHp, setNoHp] = useState("");
  const [catatan, setCatatan] = useState("");
  const [tipeFoto, setTipeFoto] = useState("FOTO_PROSES");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [availablePetugas, setAvailablePetugas] = useState<
    Array<{ id: string; nama: string; role: string }>
  >([]);
  const [selectedPetugasIds, setSelectedPetugasIds] = useState<string[]>([]);

  // Fix stale state bug: sync whenever modal opens or aduan changes + load branch petugas
  useEffect(() => {
    if (!isOpen || !aduan) return;
    setError("");
    setStatus(aduan.status || "DALAM_PENGERJAAN");
    setPrioritas(aduan.prioritas || "SEDANG");
    setUnit(aduan.unit || "Teknik");
    setNoHp(aduan.noHp || "");
    setCatatan("");
    setSelectedFile(null);

    fetch(`/api/aduan/${aduan.id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.ok && json.aduan) {
          setAvailablePetugas(json.aduan.availablePetugas || []);
          const assigned = (json.aduan.penugasan || []).map(
            (p: { petugasId: string }) => p.petugasId
          );
          setSelectedPetugasIds(assigned);
        }
      })
      .catch(() => {});
  }, [isOpen, aduan]);

  if (!isOpen || !aduan) return null;

  const togglePetugas = (id: string) => {
    setSelectedPetugasIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // 1. If a documentation photo file was selected, upload it first via /api/aduan/[id]/dokumentasi
      if (selectedFile) {
        setUploadingPhoto(true);
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("tipeFoto", tipeFoto);
        fd.append("caption", catatan || `Dokumentasi ${tipeFoto}`);
        const upRes = await fetch(`/api/aduan/${aduan.id}/dokumentasi`, {
          method: "POST",
          body: fd,
        });
        const upJson = await upRes.json();
        setUploadingPhoto(false);
        if (!upRes.ok || !upJson.ok) {
          throw new Error(upJson.error || "Gagal mengunggah foto dokumentasi.");
        }
      }

      // 2. Update status, priority, unit, noHp, catatan, and multi-petugas assignments
      const res = await fetch(`/api/aduan/${aduan.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          prioritas,
          unit,
          noHp,
          catatan,
          petugasIds: selectedPetugasIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal memperbarui tiket aduan.");
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan.");
    } finally {
      setLoading(false);
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-lg my-4 rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F]">
          <div>
            <h3 className="text-sm font-semibold text-[#F3F4F6]">
              Tindak Lanjut Tiket <span className="font-mono text-[#3B82F6]">{aduan.id}</span>
            </h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              {aduan.namaPelanggan} • {aduan.cabangNama || "PDAM"}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Status Penanganan
              </label>
              <select
                value={status}
                onChange={(e) => {
                  const next = e.target.value;
                  setStatus(next);
                  if (next === "DIRESPONS") setTipeFoto("FOTO_RESPONS");
                  else if (next === "SELESAI") setTipeFoto("FOTO_SELESAI");
                }}
                className="enterprise-input"
              >
                <option value="BARU" className="bg-[#17181D]">Baru</option>
                <option value="DIRESPONS" className="bg-[#17181D]">Direspons (Cek Awal)</option>
                <option value="PROSES" className="bg-[#17181D]">Proses</option>
                <option value="DALAM_PENGERJAAN" className="bg-[#17181D]">Dalam Pengerjaan</option>
                <option value="KENDALA" className="bg-[#17181D]">Kendala Lapangan</option>
                <option value="DITUNDA" className="bg-[#17181D]">Ditunda</option>
                <option value="SELESAI" className="bg-[#17181D]">Selesai</option>
                <option value="BATAL" className="bg-[#17181D]">Batal</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">Prioritas</label>
              <select
                value={prioritas}
                onChange={(e) => setPrioritas(e.target.value)}
                className="enterprise-input"
              >
                <option value="DARURAT" className="bg-[#17181D]">Darurat</option>
                <option value="TINGGI" className="bg-[#17181D]">Tinggi</option>
                <option value="SEDANG" className="bg-[#17181D]">Sedang</option>
                <option value="RENDAH" className="bg-[#17181D]">Rendah</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">Unit Pelaksana</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="enterprise-input"
              >
                {UNIT_LIST.map((u) => (
                  <option key={u} value={u} className="bg-[#17181D]">
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                No. HP Pelanggan
              </label>
              <input
                type="text"
                value={noHp}
                onChange={(e) => setNoHp(e.target.value)}
                className="enterprise-input font-mono"
              />
            </div>
          </div>

          {/* Multi-Petugas Assignment */}
          {availablePetugas.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#9CA3AF] mb-1.5">
                <Users className="w-3.5 h-3.5" />
                Tugaskan Petugas Cabang ({selectedPetugasIds.length} dipilih)
              </label>
              <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto p-2 rounded-md bg-[#111216] border border-[#24262F]">
                {availablePetugas.map((p) => {
                  const checked = selectedPetugasIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                        checked
                          ? "bg-blue-500/15 text-blue-300 border border-blue-500/30"
                          : "hover:bg-[#1A1C23] text-[#D1D5DB] border border-transparent"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePetugas(p.id)}
                        className="rounded accent-blue-500"
                      />
                      <span className="truncate">{p.nama}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Direct File Photo Upload (replacing URL-only input) */}
          <div className="p-3 rounded-md bg-[#111216] border border-[#24262F] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-[#D1D5DB] flex items-center gap-1.5">
                <ImagePlus className="w-3.5 h-3.5 text-[#3B82F6]" />
                Unggah Foto Dokumentasi (Opsional)
              </label>
              <select
                value={tipeFoto}
                onChange={(e) => setTipeFoto(e.target.value)}
                className="h-7 px-2 rounded bg-[#17181D] border border-[#2B2E3A] text-[11px] text-[#F3F4F6] outline-none"
              >
                <option value="FOTO_RESPONS">Foto Respons</option>
                <option value="FOTO_SEBELUM">Foto Sebelum</option>
                <option value="FOTO_PROSES">Foto Proses</option>
                <option value="FOTO_SELESAI">Foto Selesai</option>
              </select>
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#9CA3AF] file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#23252E] file:text-[#F3F4F6] hover:file:bg-[#2C2F3B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
              Catatan Tindak Lanjut
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan hasil pengecekan / perbaikan lapangan..."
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
              {uploadingPhoto ? "Mengunggah Foto..." : loading ? "Menyimpan..." : "Simpan Update"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
