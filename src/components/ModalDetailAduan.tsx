"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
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
  Wrench,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";

interface ModalDetailAduanProps {
  isOpen: boolean;
  onClose: () => void;
  aduanId: string | null;
  canRejectPhoto?: boolean;
  onOpenAksi?: (aduan: any) => void;
  onChanged?: () => void;
}

export default function ModalDetailAduan({
  isOpen,
  onClose,
  aduanId,
  canRejectPhoto = false,
  onOpenAksi,
  onChanged,
}: ModalDetailAduanProps) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [tab, setTab] = useState<"timeline" | "docs" | "wa">("timeline");
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const loadDetail = async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/aduan/${id}`);
      const json = await res.json();
      if (json.ok) setDetail(json.aduan);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && aduanId) {
      setTab("timeline");
      loadDetail(aduanId);
    } else {
      setDetail(null);
    }
  }, [isOpen, aduanId]);

  if (!isOpen) return null;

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
      alert(e instanceof Error ? e.message : "Gagal menolak foto");
    } finally {
      setRejectingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl my-4 rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F] shrink-0">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-[#F3F4F6]">
              Detail Tiket{" "}
              <span className="font-mono text-[#3B82F6]">{aduanId || "-"}</span>
            </h3>
            {detail?.status && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#23252E] text-[#E5E7EB] border border-[#303340]">
                {STATUS_LABELS[detail.status as keyof typeof STATUS_LABELS] || detail.status}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {detail && onOpenAksi && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAksi({
                    id: detail.id,
                    namaPelanggan: detail.namaPelanggan,
                    status: detail.status,
                    prioritas: detail.prioritas,
                    unit: detail.unit,
                    noHp: detail.noHp,
                    cabangNama: detail.cabang?.nama,
                  });
                }}
                className="h-7 px-2.5 rounded-md bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/25 text-xs font-medium text-blue-300 flex items-center gap-1"
              >
                <Wrench className="w-3 h-3" />
                Tindak Lanjut
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {loading || !detail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#9CA3AF]">
              <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
              Memuat detail tiket...
            </div>
          ) : (
            <>
              {/* Validation & SLA Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6B7280] flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Status SLA Respons (24 Jam)
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#F3F4F6]">
                    {detail.sla?.statusLabel || "-"}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    {detail.sla?.selisihText || "-"}
                  </div>
                </div>
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6B7280] flex items-center gap-1">
                    {detail.validation?.valid ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 text-amber-400" />
                    )}
                    Validasi Kelengkapan Data
                  </div>
                  <div className="mt-1 text-xs text-[#E5E7EB]">
                    {detail.validation?.valid
                      ? "Lengkap & konsisten"
                      : detail.validation?.issues?.[0] || "Perlu verifikasi"}
                  </div>
                </div>
              </div>

              {/* Customer & Ticket Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-[#121317] border border-[#24262F] text-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[#F3F4F6] font-medium">
                    <User className="w-3.5 h-3.5 text-[#6B7280]" />
                    {detail.namaPelanggan} ({detail.noPelanggan})
                  </div>
                  <div className="flex items-center gap-1.5 text-[#9CA3AF] font-mono">
                    <Phone className="w-3.5 h-3.5 text-[#6B7280]" />
                    {detail.noHp}
                  </div>
                  <div className="flex items-center gap-1.5 text-[#9CA3AF]">
                    <MapPin className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                    <span className="truncate">
                      {detail.cabang?.nama} — {detail.lokasiDetail || detail.wilayah}
                    </span>
                  </div>
                  {detail.linkMaps && (
                    <a
                      href={detail.linkMaps}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                    >
                      Buka Koordinat Google Maps <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="space-y-1.5 border-t sm:border-t-0 sm:border-l border-[#24262F] pt-2.5 sm:pt-0 sm:pl-3">
                  <div>
                    <span className="text-[#6B7280]">Gangguan: </span>
                    <span className="text-[#F3F4F6] font-medium">
                      {JENIS_GANGGUAN_LABELS[detail.jenisGangguan as keyof typeof JENIS_GANGGUAN_LABELS] ||
                        detail.jenisGangguan}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Prioritas / Unit: </span>
                    <span className="text-[#E5E7EB]">
                      {detail.prioritas} • {detail.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Petugas: </span>
                    <span className="text-[#E5E7EB]">
                      {detail.penugasan?.length > 0
                        ? detail.penugasan.map((p: any) => p.petugas?.nama).join(", ")
                        : "Belum ditugaskan"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Masuk: </span>
                    <span className="text-[#9CA3AF]">{formatDateTime(detail.waktuMasuk)}</span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-md bg-[#121317] border border-[#24262F] text-xs">
                <div className="text-[10px] uppercase tracking-wider text-[#6B7280] mb-1">
                  Keterangan Keluhan
                </div>
                <p className="text-[#E5E7EB] leading-relaxed whitespace-pre-line">
                  {detail.keterangan || "-"}
                </p>
              </div>

              {/* 3 Tabs: Timeline, Dokumentasi, Log WhatsApp */}
              <div>
                <div className="flex items-center gap-1 border-b border-[#24262F] mb-3">
                  {[
                    { key: "timeline" as const, label: `Riwayat Status (${detail.statusLogs?.length || 0})` },
                    { key: "docs" as const, label: `Dokumentasi (${detail.dokumentasi?.length || 0})` },
                    { key: "wa" as const, label: `Log WhatsApp (${detail.whatsAppLogs?.length || 0})` },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTab(t.key)}
                      className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                        tab === t.key
                          ? "border-[#3B82F6] text-[#F3F4F6]"
                          : "border-transparent text-[#6B7280] hover:text-[#D1D5DB]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {tab === "timeline" && (
                  <div className="space-y-2">
                    {(detail.statusLogs || []).map((log: any) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-md bg-[#121317] border border-[#22242D] flex items-start justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-medium text-[#F3F4F6]">
                            {STATUS_LABELS[log.statusBaru as keyof typeof STATUS_LABELS] || log.statusBaru}
                            <span className="text-[#6B7280] font-normal"> — {log.actorNama}</span>
                          </div>
                          {log.keterangan && (
                            <p className="text-[11px] text-[#9CA3AF] mt-0.5">{log.keterangan}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-[#6B7280] whitespace-nowrap">
                          {formatDateTime(log.waktu)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {tab === "docs" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(detail.dokumentasi || []).length === 0 ? (
                      <div className="col-span-2 py-8 text-center text-xs text-[#6B7280] flex flex-col items-center gap-1.5">
                        <ImageIcon className="w-5 h-5 text-[#4B5563]" />
                        Belum ada foto dokumentasi lapangan.
                      </div>
                    ) : (
                      detail.dokumentasi.map((doc: any) => (
                        <div
                          key={doc.id}
                          className="rounded-md bg-[#121317] border border-[#24262F] overflow-hidden"
                        >
                          <a href={doc.fotoUrl} target="_blank" rel="noreferrer" className="block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={doc.fotoUrl}
                              alt={doc.tipeFoto}
                              className="w-full h-36 object-cover bg-[#0D0E11]"
                            />
                          </a>
                          <div className="p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#F3F4F6] truncate">
                                {doc.tipeFoto.replace(/_/g, " ")}
                              </div>
                              <div className="text-[10px] text-[#6B7280] truncate">
                                {doc.uploadedBy} • {formatDateTime(doc.createdAt)}
                              </div>
                            </div>
                            {canRejectPhoto && (
                              <button
                                type="button"
                                disabled={rejectingId === doc.id}
                                onClick={() => handleRejectPhoto(doc.id)}
                                title="Tolak foto & rollback status jika perlu"
                                className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 shrink-0"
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

                {tab === "wa" && (
                  <div className="space-y-2">
                    {(detail.whatsAppLogs || []).length === 0 ? (
                      <div className="py-8 text-center text-xs text-[#6B7280] flex flex-col items-center gap-1.5">
                        <MessageSquare className="w-5 h-5 text-[#4B5563]" />
                        Belum ada log WhatsApp terkait tiket/nomor ini.
                      </div>
                    ) : (
                      detail.whatsAppLogs.map((w: any) => (
                        <div
                          key={w.id}
                          className="p-2.5 rounded-md bg-[#121317] border border-[#22242D] text-xs"
                        >
                          <div className="flex items-center justify-between text-[10px] text-[#6B7280] mb-1">
                            <span
                              className={
                                w.direction === "INBOUND" ? "text-blue-400 font-medium" : "text-emerald-400 font-medium"
                              }
                            >
                              {w.direction} • {w.messageType} ({w.status})
                            </span>
                            <span>{formatDateTime(w.createdAt)}</span>
                          </div>
                          <p className="text-[11px] text-[#D1D5DB] whitespace-pre-line break-words">
                            {w.content}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
