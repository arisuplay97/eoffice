"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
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
import { displayNoHp, formatDateTime } from "@/lib/utils";
import {
  CABANG_LIST,
  JENIS_GANGGUAN_LABELS,
  STATUS_LABELS,
  SUMBER_ADUAN_LABELS,
  UNIT_LIST,
} from "@/lib/constants";
import { ConfirmDialog, PhotoDropzone } from "@/components/ui/Controls";
import { broadcastAduanSelesai } from "@/hooks/useAduanSelesai";

interface TicketDrawerProps {
  aduanId: string | null;
  initialTab?: "ringkasan" | "aksi" | "docs" | "wa" | "alihkan";
  onClose: () => void;
  canRejectPhoto?: boolean;
  canReassign?: boolean;
  canDelete?: boolean;
  onChanged?: () => void;
}

const STATUS_PILL: Record<string, string> = {
  BARU: "bg-sky-500/12 text-sky-500 border-sky-500/20",
  DIRESPONS: "bg-cyan-500/12 text-cyan-500 border-cyan-500/20",
  PROSES: "bg-indigo-500/12 text-indigo-400 border-indigo-500/20",
  DALAM_PENGERJAAN: "bg-amber-500/12 text-amber-500 border-amber-500/20",
  KENDALA: "bg-rose-500/12 text-rose-500 border-rose-500/20",
  DITUNDA: "bg-orange-500/12 text-orange-500 border-orange-500/20",
  SELESAI: "bg-emerald-500/12 text-emerald-500 border-emerald-500/20",
  BATAL: "bg-surface-2 text-fg-3 border-line",
};

const STATUS_OPTIONS = [
  { value: "BARU", label: "Baru", dot: "bg-sky-400" },
  { value: "DIRESPONS", label: "Direspons", dot: "bg-cyan-400" },
  { value: "PROSES", label: "Proses", dot: "bg-indigo-400" },
  { value: "DALAM_PENGERJAAN", label: "Dikerjakan", dot: "bg-amber-400" },
  { value: "KENDALA", label: "Kendala", dot: "bg-rose-500" },
  { value: "DITUNDA", label: "Ditunda", dot: "bg-orange-400" },
  { value: "SELESAI", label: "Selesai", dot: "bg-emerald-400" },
  { value: "BATAL", label: "Batal", dot: "bg-zinc-400" },
];

const PRIORITY_OPTIONS = [
  { value: "DARURAT", label: "Darurat", dot: "bg-rose-500" },
  { value: "TINGGI", label: "Tinggi", dot: "bg-amber-400" },
  { value: "SEDANG", label: "Sedang", dot: "bg-sky-400" },
  { value: "RENDAH", label: "Rendah", dot: "bg-emerald-400" },
];

const FOTO_TYPE_OPTIONS = [
  { value: "FOTO_RESPONS", label: "Respons" },
  { value: "FOTO_SEBELUM", label: "Sebelum" },
  { value: "FOTO_PROSES", label: "Proses" },
  { value: "FOTO_SELESAI", label: "Selesai" },
];

export function TicketDrawer({
  aduanId,
  initialTab = "ringkasan",
  onClose,
  canRejectPhoto = false,
  canReassign = false,
  canDelete = false,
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
  const [reasonError, setReasonError] = useState("");
  const reasonInputRef = useRef<HTMLInputElement>(null);
  const [tipeFoto, setTipeFoto] = useState("FOTO_PROSES");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPetugasIds, setSelectedPetugasIds] = useState<string[]>([]);

  // Transfer branch state
  const [targetCabangId, setTargetCabangId] = useState("PRY");
  const [alasanAlih, setAlasanAlih] = useState("");
  const [savingAlih, setSavingAlih] = useState(false);

  // Confirm Dialog state (replaces window.confirm!)
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const requiresHoldReason =
    Boolean(detail) &&
    status !== detail?.status &&
    (status === "KENDALA" || status === "DITUNDA");
  const holdReasonLabel = status === "KENDALA" ? "Alasan Kendala" : "Alasan Penundaan";
  const holdReasonPlaceholder =
    status === "KENDALA"
      ? "Contoh: menunggu suku cadang pipa 4 inci"
      : "Contoh: dijadwalkan ulang besok pagi karena hujan deras";

  const [trackingCopied, setTrackingCopied] = useState(false);
  const copyTrackingUrl = async () => {
    try {
      const url = new URL(String(detail?.trackingUrl || ""), window.location.origin).toString();
      await navigator.clipboard.writeText(url);
      setTrackingCopied(true);
      setTimeout(() => setTrackingCopied(false), 2000);
    } catch {
      // clipboard tidak tersedia
    }
  };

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
        setNoHp(displayNoHp(a.noHp) === "-" ? "" : a.noHp);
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
      setReasonError("");
      setSelectedFile(null);
      setAlasanAlih("");
      loadDetail(aduanId);
    } else {
      setDetail(null);
    }
  }, [aduanId, initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && aduanId && !rejectTargetId && !deleteOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aduanId, rejectTargetId, deleteOpen, onClose]);

  const togglePetugas = (id: string) => {
    setSelectedPetugasIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aduanId) return;
    const statusDiubahAdmin = status !== detail?.status;
    const requiresHoldReason =
      statusDiubahAdmin && (status === "KENDALA" || status === "DITUNDA");
    if (requiresHoldReason && !catatan.trim()) {
      setReasonError("Alasan wajib diisi.");
      reasonInputRef.current?.focus();
      return;
    }
    setReasonError("");
    const wasSelesai = detail?.status === "SELESAI";
    setSavingAction(true);
    setFeedback(null);

    try {
      // Unggah foto bisa mengubah status otomatis di server; status formulir yang tidak diubah admin tidak boleh menimpanya.
      let autoStatus: string | null = null;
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
        autoStatus = upJson.autoTransitionedTo || null;
      }
      const finalStatus = statusDiubahAdmin ? status : autoStatus || status;

      const res = await fetch(`/api/aduan/${aduanId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statusDiubahAdmin ? status : undefined,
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

      const assignedNames = (detail?.availablePetugas || [])
        .filter((p: { id: string }) => selectedPetugasIds.includes(p.id))
        .map((p: { nama: string }) => p.nama)
        .join(", ");

      setCatatan("");
      setSelectedFile(null);
      setFeedback({ ok: true, text: "Pembaruan tiket berhasil disimpan." });
      await loadDetail(aduanId);
      onChanged?.();

      if (finalStatus === "SELESAI" && !wasSelesai) {
        broadcastAduanSelesai({
          id: aduanId,
          namaPelanggan: detail?.namaPelanggan || "-",
          noPelanggan: detail?.noPelanggan || undefined,
          noHp: noHp || detail?.noHp || undefined,
          jenisGangguan: detail?.jenisGangguan || "LAINNYA",
          prioritas,
          cabangNama: detail?.cabang?.nama || "Cabang",
          wilayah: detail?.wilayah || "-",
          waktuMasuk: detail?.waktuMasuk,
          waktuSelesai: new Date().toISOString(),
          sumberAduan: detail?.sumberAduan || "LANGSUNG",
          keterangan: catatan || detail?.keterangan || "",
          petugasNama: assignedNames || undefined,
        });
        onClose();
        return;
      }

      setTab("ringkasan");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan perubahan.";
      if (requiresHoldReason && message.includes("Alasan wajib diisi")) {
        setReasonError(message);
        reasonInputRef.current?.focus();
      }
      setFeedback({
        ok: false,
        text: message,
      });
    } finally {
      setSavingAction(false);
      setUploadingPhoto(false);
    }
  };

  const confirmDelete = async () => {
    if (!aduanId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/aduan/${aduanId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal menghapus aduan.");
      setDeleteOpen(false);
      onChanged?.();
      onClose();
    } catch (err: unknown) {
      setDeleteOpen(false);
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal menghapus aduan.",
      });
    } finally {
      setDeleting(false);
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

  const confirmRejectPhoto = async () => {
    if (!aduanId || !rejectTargetId) return;
    setRejecting(true);
    try {
      const res = await fetch(
        `/api/aduan/${aduanId}/dokumentasi?dokumentasiId=${encodeURIComponent(
          rejectTargetId
        )}&alasan=Ditolak+Admin`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal menolak foto");
      setRejectTargetId(null);
      setFeedback({ ok: true, text: "Foto dokumentasi ditolak dan status diperbarui." });
      await loadDetail(aduanId);
      onChanged?.();
    } catch (e: unknown) {
      setFeedback({
        ok: false,
        text: e instanceof Error ? e.message : "Gagal menolak foto.",
      });
    } finally {
      setRejecting(false);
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
    <>
      <AnimatePresence>
        {aduanId && (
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
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-2xl h-full bg-surface border-l border-line-strong shadow-pop flex flex-col"
            >
              {/* Header */}
              <div className="px-5 pt-4 pb-0 border-b border-line shrink-0">
                <div className="flex items-start justify-between gap-3 pb-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[15px] font-semibold text-fg">
                        {aduanId}
                      </span>
                      {detail?.status && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${
                            STATUS_PILL[detail.status] || STATUS_PILL.BATAL
                          }`}
                        >
                          {STATUS_LABELS[detail.status as keyof typeof STATUS_LABELS] ||
                            detail.status}
                        </span>
                      )}
                      {detail?.prioritas && (
                        <span className="px-2 py-0.5 rounded-md bg-surface-2 border border-line text-[10.5px] font-medium text-fg-2">
                          {detail.prioritas}
                        </span>
                      )}
                    </div>
                    {detail && (
                      <p className="text-xs text-fg-3 mt-1 truncate">
                        {detail.namaPelanggan} • {detail.cabang?.nama} •{" "}
                        {SUMBER_ADUAN_LABELS[detail.sumberAduan] || "Langsung"}
                      </p>
                    )}
                  </div>

                  {canDelete && detail && (
                    <button
                      type="button"
                      onClick={() => setDeleteOpen(true)}
                      aria-label="Hapus aduan"
                      title="Hapus aduan"
                      className="btn-ghost h-8 w-8 p-0 shrink-0 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Tutup panel"
                    className="btn-ghost h-8 w-8 p-0 shrink-0"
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
                        className={`relative px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                          active ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                        }`}
                      >
                        {t.label}
                        {active && (
                          <motion.span
                            layoutId="ticket-drawer-tab"
                            transition={{ type: "spring", stiffness: 520, damping: 38 }}
                            className="absolute left-0 right-0 bottom-0 h-[2px] bg-fg rounded-full"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {feedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                      feedback.ok
                        ? "bg-emerald-500/12 border-emerald-500/20 text-emerald-500"
                        : "bg-rose-500/12 border-rose-500/20 text-rose-500"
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
                  <div className="space-y-3 py-4">
                    <div className="h-20 skeleton" />
                    <div className="h-32 skeleton" />
                    <div className="h-44 skeleton" />
                  </div>
                ) : (
                  <>
                    {/* TAB 1: RINGKASAN & TIMELINE */}
                    {tab === "ringkasan" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="inset-panel p-3.5">
                            <div className="text-[10.5px] font-medium text-fg-3 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              SLA Respons (24 Jam)
                            </div>
                            <div className="mt-1 text-[13px] font-semibold text-fg">
                              {detail.sla?.statusLabel || "-"}
                            </div>
                            <div className="text-[11px] text-fg-2 mt-0.5">
                              {detail.sla?.selisihText || "-"}
                            </div>
                          </div>

                          <div className="inset-panel p-3.5">
                            <div className="text-[10.5px] font-medium text-fg-3 flex items-center gap-1.5">
                              {detail.validation?.valid ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                              )}
                              Kelengkapan Data
                            </div>
                            <div className="mt-1 text-[13px] font-semibold text-fg">
                              {detail.validation?.valid ? "Terverifikasi" : "Perlu Dilengkapi"}
                            </div>
                            <div className="text-[11px] text-fg-2 mt-0.5 truncate">
                              {detail.validation?.valid
                                ? `Unit: ${detail.unit}`
                                : detail.validation?.issues?.[0] || "-"}
                            </div>
                          </div>
                        </div>

                        {/* Metadata Split */}
                        <div className="inset-panel p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-fg font-semibold text-[13px]">
                              <User className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                              <span>
                                {detail.namaPelanggan}{" "}
                                <span className="font-mono text-fg-3 font-normal text-[11px]">
                                  ({detail.noPelanggan})
                                </span>
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-fg-2 font-mono text-[11.5px]">
                              <Phone className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                              {displayNoHp(detail.noHp)}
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
                                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-primary hover:underline pt-0.5"
                              >
                                Buka di Google Maps <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {detail.trackingUrl && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11.5px] font-medium">
                                <a
                                  href={detail.trackingUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                  Buka link lacak <ExternalLink className="w-3 h-3" />
                                </a>
                                <button
                                  type="button"
                                  onClick={copyTrackingUrl}
                                  className="text-fg-2 hover:text-fg hover:underline"
                                >
                                  {trackingCopied ? "Link tersalin" : "Salin link"}
                                </button>
                              </div>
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
                              <span className="text-fg-3">Masuk: </span>
                              <span className="text-fg-2 tabular">
                                {formatDateTime(detail.waktuMasuk)}
                              </span>
                            </div>
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => setTab("aksi")}
                                className="btn-solid h-8 px-3 text-[11.5px]"
                              >
                                <Wrench className="w-3.5 h-3.5" />
                                Proses / Update Status
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Keluhan */}
                        <div className="inset-panel p-4">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-fg-3 mb-1.5">
                            Keterangan Keluhan
                          </div>
                          <p className="text-[13px] text-fg leading-relaxed whitespace-pre-line">
                            {detail.keterangan || "-"}
                          </p>
                        </div>

                        {/* Timeline */}
                        <div>
                          <div className="text-xs font-semibold text-fg mb-2.5">
                            Riwayat Penanganan ({detail.statusLogs?.length || 0})
                          </div>
                          <div className="divide-y divide-[color:var(--c-line)] rounded-xl border border-line bg-surface overflow-hidden">
                            {(detail.statusLogs || []).map((log: any) => (
                              <div
                                key={log.id}
                                className="px-3.5 py-3 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-fg">
                                    {STATUS_LABELS[
                                      log.statusBaru as keyof typeof STATUS_LABELS
                                    ] || log.statusBaru}
                                    <span className="text-fg-3 font-normal">
                                      {" "}
                                      • {log.actorNama}
                                    </span>
                                  </div>
                                  {log.keterangan && (
                                    <p className="text-fg-2 mt-0.5 leading-relaxed">
                                      {log.keterangan}
                                    </p>
                                  )}
                                </div>
                                <span className="text-[10.5px] text-fg-3 whitespace-nowrap tabular">
                                  {formatDateTime(log.waktu)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: TINDAK LANJUT (Tactile Visual Controls — Zero Raw Checkboxes or File Input!) */}
                    {tab === "aksi" && (
                      <form onSubmit={handleSaveAction} className="space-y-5">
                        {/* Visual Status Selector */}
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 block">
                            Status Penanganan
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {STATUS_OPTIONS.map((opt) => {
                              const active = status === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => {
                                    setStatus(opt.value);
                                    setReasonError("");
                                    if (opt.value === "DIRESPONS") setTipeFoto("FOTO_RESPONS");
                                    else if (opt.value === "SELESAI") setTipeFoto("FOTO_SELESAI");
                                  }}
                                  className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-medium flex items-center gap-1.5 transition-all ${
                                    active
                                      ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                                      : "bg-surface border-line text-fg-2 hover:bg-surface-2 hover:text-fg"
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dot}`} />
                                  <span className="truncate">{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Visual Priority + Unit Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 block">
                              Prioritas
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {PRIORITY_OPTIONS.map((p) => {
                                const active = prioritas === p.value;
                                return (
                                  <button
                                    key={p.value}
                                    type="button"
                                    onClick={() => setPrioritas(p.value)}
                                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-all ${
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

                          <div className="space-y-2">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 block">
                              Unit Pelaksana
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {UNIT_LIST.map((u) => {
                                const active = unit === u;
                                return (
                                  <button
                                    key={u}
                                    type="button"
                                    onClick={() => setUnit(u)}
                                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-all ${
                                      active
                                        ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                                        : "bg-surface border-line text-fg-2 hover:bg-surface-2 hover:text-fg"
                                    }`}
                                  >
                                    {u}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Interactive Petugas Assignment Chips (Zero Raw Checkboxes!) */}
                        {(detail.availablePetugas || []).length > 0 && (
                          <div className="space-y-2">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-fg-3 flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5" />
                              Petugas Lapangan ({selectedPetugasIds.length} dipilih)
                            </label>
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 rounded-xl bg-surface-2/50 border border-line">
                              {detail.availablePetugas.map(
                                (p: { id: string; nama: string; role: string }) => {
                                  const checked = selectedPetugasIds.includes(p.id);
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => togglePetugas(p.id)}
                                      className={`h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-all ${
                                        checked
                                          ? "bg-solid text-solid-fg border-transparent shadow-btn font-semibold"
                                          : "bg-surface border-line text-fg-2 hover:text-fg hover:border-line-strong"
                                      }`}
                                    >
                                      {checked && <Check className="w-3 h-3 shrink-0" />}
                                      <span className="truncate max-w-[160px]">{p.nama}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        )}

                        {/* Modern Drag & Drop Photo Upload */}
                        <div className="space-y-2.5 pt-1 border-t border-line">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                              Foto Dokumentasi (Opsional)
                            </span>
                            <div className="flex items-center bg-surface-2 border border-line rounded-lg p-0.5">
                              {FOTO_TYPE_OPTIONS.map((ft) => (
                                <button
                                  key={ft.value}
                                  type="button"
                                  onClick={() => setTipeFoto(ft.value)}
                                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                                    tipeFoto === ft.value
                                      ? "bg-surface text-fg border border-line shadow-card font-semibold"
                                      : "text-fg-3 hover:text-fg-2"
                                  }`}
                                >
                                  {ft.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <PhotoDropzone file={selectedFile} onChange={setSelectedFile} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="label">No. HP Pelanggan</label>
                            <input
                              type="text"
                              value={noHp}
                              onChange={(e) => setNoHp(e.target.value)}
                              className="field font-mono"
                            />
                          </div>
                          <div>
                            <label className="label">
                              {requiresHoldReason ? holdReasonLabel : "Catatan Tindak Lanjut"}
                              {requiresHoldReason && <span className="ml-1 text-rose-500">*</span>}
                            </label>
                            <input
                              ref={reasonInputRef}
                              type="text"
                              value={catatan}
                              onChange={(e) => {
                                setCatatan(e.target.value);
                                if (reasonError) setReasonError("");
                              }}
                              placeholder={
                                requiresHoldReason
                                  ? holdReasonPlaceholder
                                  : "Hasil pengecekan / perbaikan lapangan..."
                              }
                              maxLength={requiresHoldReason ? 300 : undefined}
                              aria-invalid={Boolean(reasonError)}
                              aria-describedby={reasonError ? "hold-reason-error" : undefined}
                              className={`field ${reasonError ? "border-rose-500 focus:border-rose-500" : ""}`}
                            />
                            {requiresHoldReason && (
                              <p className="mt-1 text-[11px] text-fg-3">
                                Alasan ini ditampilkan ke pelanggan saat cek aduan.
                              </p>
                            )}
                            {reasonError && (
                              <p id="hold-reason-error" className="mt-1 text-[11px] text-rose-500" role="alert">
                                {reasonError}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-line flex justify-end">
                          <button
                            type="submit"
                            disabled={savingAction}
                            className="btn-solid h-9 px-5"
                          >
                            {savingAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(detail.dokumentasi || []).length === 0 ? (
                          <div className="col-span-2 py-12 text-center text-xs text-fg-3 flex flex-col items-center gap-2">
                            <ImageIcon className="w-5 h-5 text-fg-3" />
                            Belum ada foto dokumentasi lapangan.
                          </div>
                        ) : (
                          detail.dokumentasi.map((doc: any) => (
                            <div
                              key={doc.id}
                              className="rounded-xl border border-line bg-surface-2/40 overflow-hidden"
                            >
                              <a
                                href={doc.fotoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block"
                              >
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
                                  <div className="text-[10.5px] text-fg-3 truncate tabular">
                                    {doc.uploadedBy} • {formatDateTime(doc.createdAt)}
                                  </div>
                                </div>
                                {canRejectPhoto && (
                                  <button
                                    type="button"
                                    onClick={() => setRejectTargetId(doc.id)}
                                    title="Tolak foto & kembalikan status bila perlu"
                                    className="btn-ghost h-8 w-8 p-0 text-fg-3 hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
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
                      <div className="space-y-2">
                        {(detail.whatsAppLogs || []).length === 0 ? (
                          <div className="py-12 text-center text-xs text-fg-3 flex flex-col items-center gap-2">
                            <MessageSquare className="w-5 h-5 text-fg-3" />
                            Belum ada riwayat notifikasi WhatsApp untuk tiket ini.
                          </div>
                        ) : (
                          detail.whatsAppLogs.map((w: any) => (
                            <div key={w.id} className="inset-panel p-3.5 text-xs space-y-1">
                              <div className="flex items-center justify-between text-[10.5px] text-fg-3">
                                <span
                                  className={
                                    w.direction === "INBOUND"
                                      ? "text-sky-400 font-semibold"
                                      : "text-emerald-400 font-semibold"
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
                        <div className="inset-panel p-3.5 text-xs text-fg-2 leading-relaxed flex items-start gap-2.5">
                          <ArrowRightLeft className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                          <span>
                            Pengalihan cabang menerbitkan tiket baru di cabang tujuan, menutup tiket lama, dan mengirim notifikasi ke petugas cabang tujuan.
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

                        <div className="pt-2 border-t border-line flex justify-end">
                          <button
                            type="submit"
                            disabled={savingAlih}
                            className="btn-solid h-9 px-5"
                          >
                            {savingAlih && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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

      {/* Custom Confirm Dialog replacing window.confirm() */}
      <ConfirmDialog
        open={Boolean(rejectTargetId)}
        title="Tolak Foto Dokumentasi?"
        description="Jika foto ini adalah bukti lapangan terakhir, status tiket akan dikembalikan secara otomatis untuk pemeriksaan ulang."
        confirmLabel="Ya, Tolak Foto"
        tone="danger"
        loading={rejecting}
        onConfirm={confirmRejectPhoto}
        onCancel={() => setRejectTargetId(null)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`Hapus aduan ${aduanId || ""}?`}
        description="Aduan beserta riwayat status, penugasan, dan foto dokumentasinya dihapus permanen dan tidak bisa dikembalikan. Pelanggan tidak diberi tahu."
        confirmLabel="Ya, Hapus Aduan"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
}
