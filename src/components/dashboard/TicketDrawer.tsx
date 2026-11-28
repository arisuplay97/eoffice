"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Trash2,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import {
  CABANG_LIST,
  JENIS_GANGGUAN_LABELS,
  STATUS_LABELS,
  SUMBER_ADUAN_LABELS,
  UNIT_LIST,
} from "@/lib/constants";

interface TicketDrawerProps {
  aduanId: string | null;
  initialTab?: "ringkasan" | "aksi" | "docs" | "wa" | "alihkan";
  onClose: () => void;
  canRejectPhoto?: boolean;
  canReassign?: boolean;
  onChanged?: () => void;
}

const STATUS_PILL: Record<string, string> = {
  BARU: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  DIRESPONS: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400",
  PROSES: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
  DALAM_PENGERJAAN: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
  KENDALA: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
  DITUNDA: "bg-orange-500/12 text-orange-600 dark:text-orange-400",
  SELESAI: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  BATAL: "bg-surface-2 text-fg-2",
};

export function TicketDrawer({
  aduanId,
  initialTab = "ringkasan",
  onClose,
  canRejectPhoto = false,
  canReassign = false,
  onChanged,
}: TicketDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [tab, setTab] = useState<"ringkasan" | "aksi" | "docs" | "wa" | "alihkan">(initialTab);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Action form state
  const [savingAction, setSavingAction] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [status, setStatus] = useState("DALAM_PENGERJAAN");
  const [prioritas, setPrioritas] = useState("SEDANG");
  const [unit, setUnit] = useState("Teknik");
  const [noHp, setNoHp] = useState("");
  const [catatan, setCatatan] = useState("");
  const [tipeFoto, setTipeFoto] = useState("FOTO_PROSES");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPetugasIds, setSelectedPetugasIds] = useState<string[]>([]);

  // Transfer branch state
  const [targetCabangId, setTargetCabangId] = useState("PRY");
  const [alasanAlih, setAlasanAlih] = useState("");
  const [savingAlih, setSavingAlih] = useState(false);

  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const loadDetail = async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/aduan/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (json.ok && json.aduan) {
        const a = json.aduan;
        setDetail(a);
        setStatus(a.status || "DALAM_PENGERJAAN");
        setPrioritas(a.prioritas || "SEDANG");
        setUnit(a.unit || "Teknik");
        setNoHp(a.noHp || "");
        setSelectedPetugasIds(
          (a.penugasan || []).map((p: { petugasId: string }) => p.petugasId)
        );
        const firstOther = CABANG_LIST.find((c) => c.kode !== a.cabang?.kode);
        setTargetCabangId(firstOther?.kode || "PRY");
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (aduanId) {
      setTab(initialTab);
      setFeedback(null);
      setCatatan("");
      setSelectedFile(null);
      setAlasanAlih("");
      loadDetail(aduanId);
    } else {
      setDetail(null);
    }
  }, [aduanId, initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && aduanId) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aduanId, onClose]);

  const togglePetugas = (id: string) => {
    setSelectedPetugasIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aduanId) return;
    setSavingAction(true);
    setFeedback(null);

    try {
      if (selectedFile) {
        setUploadingPhoto(true);
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("tipeFoto", tipeFoto);
        fd.append("caption", catatan || `Dokumentasi ${tipeFoto}`);
        const upRes = await fetch(`/api/aduan/${aduanId}/dokumentasi`, {
          method: "POST",
          body: fd,
        });
        const upJson = await upRes.json();
        setUploadingPhoto(false);
        if (!upRes.ok || !upJson.ok) {
          throw new Error(upJson.error || "Gagal mengunggah foto dokumentasi.");
        }
      }

      const res = await fetch(`/api/aduan/${aduanId}/status`, {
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

      setCatatan("");
      setSelectedFile(null);
      setFeedback({ ok: true, text: "Pembaruan tiket berhasil disimpan." });
      await loadDetail(aduanId);
      onChanged?.();
      setTab("ringkasan");
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menyimpan perubahan.",
      });
    } finally {
      setSavingAction(false);
      setUploadingPhoto(false);
    }
  };

  const handleTransferBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aduanId) return;
    setSavingAlih(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/aduan/${aduanId}/alihkan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetCabangId,
          alasan: alasanAlih.trim() || "Penyesuaian wilayah pelayanan",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal mengalihkan cabang.");
      }
      onChanged?.();
      onClose();
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal mengalihkan cabang.",
      });
    } finally {
      setSavingAlih(false);
    }
  };

  const handleRejectPhoto = async (docId: string) => {
    if (!aduanId || !confirm("Tolak foto ini? Jika ini foto terakhir, status tiket akan otomatis dikembalikan.")) {
      return;
    }
    setRejectingId(docId);
    try {
      const res = await fetch(
        `/api/aduan/${aduanId}/dokumentasi?dokumentasiId=${encodeURIComponent(docId)}&alasan=Ditolak+Admin`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal menolak foto");
      await loadDetail(aduanId);
      onChanged?.();
    } catch (e: unknown) {
      setFeedback({
        ok: false,
        text: e instanceof Error ? e.message : "Gagal menolak foto.",
      });
    } finally {
      setRejectingId(null);
    }
  };

  const canTransferNow =
    canReassign && detail && detail.status !== "SELESAI" && detail.status !== "BATAL";

  const drawerTabs = [
    { key: "ringkasan" as const, label: "Ringkasan" },
    { key: "aksi" as const, label: "Tindak Lanjut" },
    { key: "docs" as const, label: `Foto (${detail?.dokumentasi?.length || 0})` },
    { key: "wa" as const, label: `Log WA (${detail?.whatsAppLogs?.length || 0})` },
    ...(canTransferNow ? [{ key: "alihkan" as const, label: "Alihkan" }] : []),
  ];

  return (
    <AnimatePresence>
      {aduanId && (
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
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-2xl h-full bg-surface shadow-pop flex flex-col"
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-0 border-b border-line shrink-0">
              <div className="flex items-start justify-between gap-3 pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-base font-bold text-primary">
                      {aduanId}
                    </span>
                    {detail?.status && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          STATUS_PILL[detail.status] || STATUS_PILL.BATAL
                        }`}
                      >
                        {STATUS_LABELS[detail.status as keyof typeof STATUS_LABELS] || detail.status}
                      </span>
                    )}
                    {detail?.prioritas && (
                      <span className="px-2 py-0.5 rounded-md bg-surface-2 text-[11px] font-medium text-fg-2">
                        {detail.prioritas}
                      </span>
                    )}
                  </div>
                  {detail && (
                    <p className="text-xs text-fg-2 mt-1 truncate">
                      {detail.namaPelanggan} • {detail.cabang?.nama} •{" "}
                      {SUMBER_ADUAN_LABELS[detail.sumberAduan] || "Langsung"}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup panel"
                  className="h-9 w-9 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Integrated Smooth Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px">
                {drawerTabs.map((t) => {
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setTab(t.key);
                      }}
                      className={`relative px-3.5 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                        active ? "text-fg" : "text-fg-3 hover:text-fg-2"
                      }`}
                    >
                      {t.label}
                      {active && (
                        <motion.span
                          layoutId="ticket-drawer-tab"
                          transition={{ type: "spring", stiffness: 500, damping: 38 }}
                          className="absolute left-0 right-0 bottom-0 h-[2px] bg-primary rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {feedback && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                    feedback.ok
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                      : "bg-rose-500/12 text-rose-700 dark:text-rose-400"
                  }`}
                >
                  {feedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {loading || !detail ? (
                <div className="space-y-3 py-6">
                  <div className="h-20 skeleton" />
                  <div className="h-32 skeleton" />
                  <div className="h-44 skeleton" />
                </div>
              ) : (
                <>
                  {/* TAB 1: RINGKASAN & TIMELINE */}
                  {tab === "ringkasan" && (
                    <div className="space-y-5">
                      {/* SLA & Validation */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="inset-panel p-4">
                          <div className="text-[11px] font-medium text-fg-3 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Status SLA Respons (24 Jam)
                          </div>
                          <div className="mt-1.5 text-sm font-semibold text-fg">
                            {detail.sla?.statusLabel || "-"}
                          </div>
                          <div className="text-xs text-fg-2 mt-0.5">
                            {detail.sla?.selisihText || "-"}
                          </div>
                        </div>

                        <div className="inset-panel p-4">
                          <div className="text-[11px] font-medium text-fg-3 flex items-center gap-1.5">
                            {detail.validation?.valid ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            )}
                            Kelengkapan Data
                          </div>
                          <div className="mt-1.5 text-sm font-semibold text-fg">
                            {detail.validation?.valid ? "Lengkap & Terverifikasi" : "Perlu Dilengkapi"}
                          </div>
                          <div className="text-xs text-fg-2 mt-0.5 truncate">
                            {detail.validation?.valid
                              ? `Unit: ${detail.unit}`
                              : detail.validation?.issues?.[0] || "-"}
                          </div>
                        </div>
                      </div>

                      {/* Metadata Card */}
                      <div className="inset-panel p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-fg font-semibold text-[13px]">
                            <User className="w-4 h-4 text-fg-3 shrink-0" />
                            <span>
                              {detail.namaPelanggan}{" "}
                              <span className="font-mono text-fg-3 font-normal">
                                ({detail.noPelanggan})
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-fg-2 font-mono">
                            <Phone className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                            {detail.noHp}
                          </div>
                          <div className="flex items-start gap-2 text-fg-2">
                            <MapPin className="w-3.5 h-3.5 text-fg-3 shrink-0 mt-0.5" />
                            <span>
                              {detail.cabang?.nama} — {detail.lokasiDetail || detail.wilayah}
                            </span>
                          </div>
                          {detail.linkMaps && (
                            <a
                              href={detail.linkMaps}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline pt-1"
                            >
                              Buka di Google Maps <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        <div className="space-y-2 sm:border-l sm:border-line sm:pl-4">
                          <div>
                            <span className="text-fg-3">Gangguan: </span>
                            <span className="text-fg font-semibold">
                              {JENIS_GANGGUAN_LABELS[
                                detail.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS
                              ] || detail.jenisGangguan}
                            </span>
                          </div>
                          <div>
                            <span className="text-fg-3">Petugas: </span>
                            <span className="text-fg font-medium">
                              {detail.penugasan?.length > 0
                                ? detail.penugasan.map((p: any) => p.petugas?.nama).join(", ")
                                : "Belum ditugaskan"}
                            </span>
                          </div>
                          <div>
                            <span className="text-fg-3">Waktu Masuk: </span>
                            <span className="text-fg-2 tabular">
                              {formatDateTime(detail.waktuMasuk)}
                            </span>
                          </div>
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => setTab("aksi")}
                              className="h-8 px-3 rounded-lg bg-primary text-primary-fg text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary/90 transition-colors"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              Proses / Update Status
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Keluhan */}
                      <div className="inset-panel p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 mb-1.5">
                          Keterangan Keluhan
                        </div>
                        <p className="text-[13px] text-fg leading-relaxed whitespace-pre-line">
                          {detail.keterangan || "-"}
                        </p>
                      </div>

                      {/* Timeline */}
                      <div>
                        <div className="text-xs font-semibold text-fg mb-3">
                          Riwayat Penanganan ({detail.statusLogs?.length || 0})
                        </div>
                        <div className="space-y-2">
                          {(detail.statusLogs || []).map((log: any) => (
                            <div
                              key={log.id}
                              className="inset-panel p-3.5 flex items-start justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-fg">
                                  {STATUS_LABELS[log.statusBaru as keyof typeof STATUS_LABELS] ||
                                    log.statusBaru}
                                  <span className="text-fg-3 font-normal"> • {log.actorNama}</span>
                                </div>
                                {log.keterangan && (
                                  <p className="text-fg-2 mt-1 leading-relaxed">{log.keterangan}</p>
                                )}
                              </div>
                              <span className="text-[11px] text-fg-3 whitespace-nowrap tabular">
                                {formatDateTime(log.waktu)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: TINDAK LANJUT (Inline Action Form) */}
                  {tab === "aksi" && (
                    <form onSubmit={handleSaveAction} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="label">Status Penanganan</label>
                          <select
                            value={status}
                            onChange={(e) => {
                              const next = e.target.value;
                              setStatus(next);
                              if (next === "DIRESPONS") setTipeFoto("FOTO_RESPONS");
                              else if (next === "SELESAI") setTipeFoto("FOTO_SELESAI");
                            }}
                            className="field"
                          >
                            <option value="BARU">Baru</option>
                            <option value="DIRESPONS">Direspons (Cek Awal)</option>
                            <option value="PROSES">Proses</option>
                            <option value="DALAM_PENGERJAAN">Dalam Pengerjaan</option>
                            <option value="KENDALA">Kendala Lapangan</option>
                            <option value="DITUNDA">Ditunda</option>
                            <option value="SELESAI">Selesai</option>
                            <option value="BATAL">Batal</option>
                          </select>
                        </div>

                        <div>
                          <label className="label">Prioritas</label>
                          <select
                            value={prioritas}
                            onChange={(e) => setPrioritas(e.target.value)}
                            className="field"
                          >
                            <option value="DARURAT">Darurat</option>
                            <option value="TINGGI">Tinggi</option>
                            <option value="SEDANG">Sedang</option>
                            <option value="RENDAH">Rendah</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="label">Unit Pelaksana</label>
                          <select
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                            className="field"
                          >
                            {UNIT_LIST.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="label">No. HP Pelanggan</label>
                          <input
                            type="text"
                            value={noHp}
                            onChange={(e) => setNoHp(e.target.value)}
                            className="field font-mono"
                          />
                        </div>
                      </div>

                      {/* Multi-Petugas */}
                      {(detail.availablePetugas || []).length > 0 && (
                        <div>
                          <label className="label flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            Tugaskan Petugas Cabang ({selectedPetugasIds.length} dipilih)
                          </label>
                          <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto inset-panel p-2.5">
                            {detail.availablePetugas.map(
                              (p: { id: string; nama: string; role: string }) => {
                                const checked = selectedPetugasIds.includes(p.id);
                                return (
                                  <label
                                    key={p.id}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                                      checked
                                        ? "bg-primary/15 text-primary font-medium"
                                        : "hover:bg-surface-3 text-fg-2"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => togglePetugas(p.id)}
                                      className="rounded accent-blue-600"
                                    />
                                    <span className="truncate">{p.nama}</span>
                                  </label>
                                );
                              }
                            )}
                          </div>
                        </div>
                      )}

                      {/* Direct Photo Upload */}
                      <div className="inset-panel p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-fg flex items-center gap-1.5">
                            <ImagePlus className="w-4 h-4 text-primary" />
                            Unggah Foto Dokumentasi (Opsional)
                          </span>
                          <select
                            value={tipeFoto}
                            onChange={(e) => setTipeFoto(e.target.value)}
                            className="h-8 px-2.5 rounded-lg bg-surface text-xs text-fg outline-none shadow-card"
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
                          className="block w-full text-xs text-fg-2 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-surface file:text-fg hover:file:bg-surface-3"
                        />
                      </div>

                      <div>
                        <label className="label">Catatan Tindak Lanjut</label>
                        <textarea
                          rows={3}
                          value={catatan}
                          onChange={(e) => setCatatan(e.target.value)}
                          placeholder="Catatan hasil pengecekan atau perbaikan lapangan..."
                          className="field resize-none"
                        />
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="submit"
                          disabled={savingAction}
                          className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors"
                        >
                          {savingAction && <Loader2 className="w-4 h-4 animate-spin" />}
                          {uploadingPhoto
                            ? "Mengunggah Foto..."
                            : savingAction
                            ? "Menyimpan..."
                            : "Simpan Tindak Lanjut"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 3: DOKUMENTASI FOTO */}
                  {tab === "docs" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {(detail.dokumentasi || []).length === 0 ? (
                        <div className="col-span-2 py-12 text-center text-xs text-fg-3 flex flex-col items-center gap-2">
                          <ImageIcon className="w-6 h-6 text-fg-3" />
                          Belum ada foto dokumentasi lapangan.
                        </div>
                      ) : (
                        detail.dokumentasi.map((doc: any) => (
                          <div key={doc.id} className="inset-panel overflow-hidden">
                            <a href={doc.fotoUrl} target="_blank" rel="noreferrer" className="block">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={doc.fotoUrl}
                                alt={doc.tipeFoto}
                                className="w-full h-40 object-cover bg-surface-3"
                              />
                            </a>
                            <div className="p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-fg truncate">
                                  {doc.tipeFoto.replace(/_/g, " ")}
                                </div>
                                <div className="text-[11px] text-fg-3 truncate">
                                  {doc.uploadedBy} • {formatDateTime(doc.createdAt)}
                                </div>
                              </div>
                              {canRejectPhoto && (
                                <button
                                  type="button"
                                  disabled={rejectingId === doc.id}
                                  onClick={() => handleRejectPhoto(doc.id)}
                                  title="Tolak foto & kembalikan status bila perlu"
                                  className="h-8 w-8 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 4: LOG WHATSAPP */}
                  {tab === "wa" && (
                    <div className="space-y-2.5">
                      {(detail.whatsAppLogs || []).length === 0 ? (
                        <div className="py-12 text-center text-xs text-fg-3 flex flex-col items-center gap-2">
                          <MessageSquare className="w-6 h-6 text-fg-3" />
                          Belum ada riwayat notifikasi WhatsApp untuk tiket ini.
                        </div>
                      ) : (
                        detail.whatsAppLogs.map((w: any) => (
                          <div key={w.id} className="inset-panel p-3.5 text-xs space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-fg-3">
                              <span
                                className={
                                  w.direction === "INBOUND"
                                    ? "text-primary font-semibold"
                                    : "text-emerald-600 dark:text-emerald-400 font-semibold"
                                }
                              >
                                {w.direction} • {w.messageType} ({w.status})
                              </span>
                              <span className="tabular">{formatDateTime(w.createdAt)}</span>
                            </div>
                            <p className="text-fg-2 whitespace-pre-line break-words leading-relaxed">
                              {w.content}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 5: ALIHKAN CABANG (ADMIN ONLY) */}
                  {tab === "alihkan" && canTransferNow && (
                    <form onSubmit={handleTransferBranch} className="space-y-4">
                      <div className="inset-panel p-4 text-xs text-fg-2 leading-relaxed flex items-start gap-2.5">
                        <ArrowRightLeft className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <span>
                          Pengalihan cabang akan menerbitkan tiket baru di cabang tujuan, menutup tiket lama, dan mengirim notifikasi ke petugas cabang tujuan.
                        </span>
                      </div>

                      <div>
                        <label className="label">Cabang Tujuan</label>
                        <select
                          value={targetCabangId}
                          onChange={(e) => setTargetCabangId(e.target.value)}
                          className="field"
                        >
                          {CABANG_LIST.filter((c) => c.kode !== detail.cabang?.kode).map((c) => (
                            <option key={c.kode} value={c.kode}>
                              {c.nama}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="label">Alasan Pengalihan *</label>
                        <textarea
                          rows={3}
                          required
                          minLength={5}
                          value={alasanAlih}
                          onChange={(e) => setAlasanAlih(e.target.value)}
                          placeholder="Contoh: Alamat pelanggan berada di wilayah pelayanan cabang tujuan"
                          className="field resize-none"
                        />
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="submit"
                          disabled={savingAlih}
                          className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-colors"
                        >
                          {savingAlih && <Loader2 className="w-4 h-4 animate-spin" />}
                          {savingAlih ? "Mengalihkan..." : "Konfirmasi Pengalihan"}
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
