"use client";

import React, { useEffect, useState } from "react";
import { X, Download, Printer, Loader2 } from "lucide-react";
import XLSX from "xlsx-js-style";
import { CABANG_LIST } from "@/lib/constants";

interface ModalExportLaporanProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
}

export default function ModalExportLaporan({
  isOpen,
  onClose,
  user,
}: ModalExportLaporanProps) {
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState("this_month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cabangId, setCabangId] = useState("Semua");
  const [reportData, setReportData] = useState<any | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setError("");
      setReportData(null);
      if (user && !user.canSeeAll && user.cabangNama) {
        setCabangId(user.cabangNama.replace(/^Cabang\s*/i, ""));
      } else {
        setCabangId("Semua");
      }
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleFetchReport = async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        period,
        cabangId,
      });
      if (period === "custom" && startDate && endDate) {
        qs.set("startDate", startDate);
        qs.set("endDate", endDate);
      }
      const res = await fetch(`/api/reports/export?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal memuat laporan.");
      setReportData(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal memuat data laporan.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadExcel = () => {
    if (!reportData || !reportData.rows) return;
    const { meta, stats, rows } = reportData;

    const aoa: any[][] = [
      ["Laporan Gangguan Per Cabang"],
      ["SIAGA TIARA - PERUMDAM Tirta Ardhia Rinjani"],
      [`Periode: ${meta.periodLabel || "Semua Periode"}`],
      [`Cabang : ${meta.cabangLabel || "Semua Cabang"}`],
      [`Tanggal Cetak: ${meta.tanggalCetak || meta.generatedAt}`],
      [],
      ["Detail Aduan Gangguan"],
      [
        `Jumlah Aduan : ${stats.totalAduan}    Selesai : ${stats.totalSelesai}    Telat Respon : ${stats.totalTelatRespon}`,
      ],
      [],
      [
        "No",
        "ID",
        "Waktu",
        "Cabang",
        "Pelanggan",
        "No HP",
        "Jenis",
        "Sumber Aduan",
        "No Pelanggan",
        "Status",
        "Petugas",
        "SLA",
        "Keterangan",
      ],
    ];

    rows.forEach((r: any) => {
      aoa.push([
        r.no,
        r.id,
        r.waktu,
        r.cabang,
        r.pelanggan,
        String(r.noHp || "-"),
        r.jenis,
        r.sumberAduan,
        String(r.noPelanggan || "-"),
        r.status,
        r.petugas,
        r.sla,
        r.keterangan,
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    if (ws["A1"]) {
      ws["A1"].s = { font: { name: "Calibri", sz: 14, bold: true, color: { rgb: "000000" } } };
    }
    ["A2", "A3", "A4", "A5", "A8"].forEach((ref) => {
      if (ws[ref]) ws[ref].s = { font: { name: "Calibri", sz: 10, color: { rgb: "000000" } } };
    });
    if (ws["A7"]) {
      ws["A7"].s = { font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "000000" } } };
    }

    const headerCols = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M"];
    headerCols.forEach((col) => {
      const ref = `${col}10`;
      if (ws[ref]) {
        ws[ref].s = {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "0F2744" } },
          alignment: { horizontal: "center", vertical: "center", wrapText: true },
          border: {
            top: { style: "thin", color: { rgb: "334155" } },
            bottom: { style: "thin", color: { rgb: "334155" } },
            left: { style: "thin", color: { rgb: "334155" } },
            right: { style: "thin", color: { rgb: "334155" } },
          },
        };
      }
    });

    const thinBorder = {
      top: { style: "thin", color: { rgb: "D1D5DB" } },
      bottom: { style: "thin", color: { rgb: "D1D5DB" } },
      left: { style: "thin", color: { rgb: "D1D5DB" } },
      right: { style: "thin", color: { rgb: "D1D5DB" } },
    };

    rows.forEach((_: any, idx: number) => {
      const rowNum = 11 + idx;
      headerCols.forEach((col, cIdx) => {
        const ref = `${col}${rowNum}`;
        if (!ws[ref]) return;
        if (col === "F" || col === "I") ws[ref].t = "s";
        ws[ref].s = {
          font: { name: "Calibri", sz: 10 },
          alignment: {
            horizontal: [0, 1, 2, 9, 11].includes(cIdx) ? "center" : "left",
            vertical: "center",
          },
          border: thinBorder,
        };
      });
    });

    ws["!cols"] = [
      { wch: 6 },
      { wch: 13 },
      { wch: 18 },
      { wch: 18 },
      { wch: 25 },
      { wch: 16 },
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
      { wch: 16 },
      { wch: 45 },
    ];
    ws["!autofilter"] = { ref: `A10:M${10 + rows.length}` };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Laporan Gangguan");
    const cleanCabangFile = (meta.cabangLabel || "Semua").replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `Laporan_Gangguan_${cleanCabangFile}_${period}.xlsx`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl my-4 rounded-lg bg-[#17181D] border border-[#2B2E3A] shadow-float overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24262F] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[#F3F4F6]">Export Laporan Gangguan Per Cabang</h2>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              Format resmi Excel (.xlsx) dengan header navy &amp; autofilter + QR Code verifikasi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E2027]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">Periode Laporan</label>
              <select
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setReportData(null);
                }}
                className="enterprise-input"
              >
                <option value="today" className="bg-[#17181D]">Hari Ini</option>
                <option value="last_7_days" className="bg-[#17181D]">7 Hari Terakhir</option>
                <option value="last_30_days" className="bg-[#17181D]">30 Hari Terakhir</option>
                <option value="this_month" className="bg-[#17181D]">Bulan Ini</option>
                <option value="last_month" className="bg-[#17181D]">Bulan Lalu</option>
                <option value="custom" className="bg-[#17181D]">Custom Tanggal</option>
                <option value="all" className="bg-[#17181D]">Semua Periode</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">Pilih Cabang</label>
              <select
                value={cabangId}
                onChange={(e) => {
                  setCabangId(e.target.value);
                  setReportData(null);
                }}
                disabled={!user?.canSeeAll && !!user?.cabangId}
                className="enterprise-input disabled:opacity-60"
              >
                {user?.canSeeAll && <option value="Semua" className="bg-[#17181D]">Semua Cabang</option>}
                {CABANG_LIST.map((c) => (
                  <option key={c.kode} value={c.nama.replace(/^Cabang\s*/i, "")} className="bg-[#17181D]">
                    {c.nama}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleFetchReport}
              disabled={loading}
              className="h-9 rounded-md bg-[#F3F4F6] hover:bg-white text-[#0D0E11] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Menyiapkan..." : "Muat Preview Laporan"}
            </button>
          </div>

          {period === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-md bg-[#121317] border border-[#24262F]">
              <div>
                <label className="mb-1 block text-[11px] text-[#9CA3AF]">Tanggal Mulai</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="enterprise-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#9CA3AF]">Tanggal Selesai</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="enterprise-input"
                />
              </div>
            </div>
          )}

          {reportData && (
            <div className="space-y-4 pt-3 border-t border-[#24262F]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <span className="text-[10px] text-[#6B7280] block">Jumlah Aduan</span>
                  <strong className="text-lg font-mono text-[#F3F4F6]">{reportData.stats.totalAduan}</strong>
                </div>
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <span className="text-[10px] text-[#6B7280] block">Selesai</span>
                  <strong className="text-lg font-mono text-emerald-400">{reportData.stats.totalSelesai}</strong>
                </div>
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <span className="text-[10px] text-[#6B7280] block">Telat Respon</span>
                  <strong className="text-lg font-mono text-red-400">{reportData.stats.totalTelatRespon}</strong>
                </div>
                <div className="p-3 rounded-md bg-[#121317] border border-[#24262F]">
                  <span className="text-[10px] text-[#6B7280] block">Persen Tuntas</span>
                  <strong className="text-lg font-mono text-blue-400">{reportData.stats.persenSelesai}%</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md bg-[#121317] border border-[#24262F]">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={reportData.meta.qrDataUrl}
                    alt="QR Verification"
                    className="h-12 w-12 rounded bg-white p-0.5"
                  />
                  <div>
                    <div className="font-mono font-semibold text-[#F3F4F6]">{reportData.meta.reportCode}</div>
                    <div className="text-[11px] text-[#9CA3AF]">
                      {reportData.meta.periodLabel} • {reportData.meta.cabangLabel}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    className="h-8 px-3 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-8 px-3 rounded-md bg-[#1E2027] hover:bg-[#262933] border border-[#2B2E3A] text-[#E5E7EB] font-medium flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Cetak
                  </button>
                </div>
              </div>

              <div className="max-h-60 overflow-auto rounded-md border border-[#24262F]">
                <table className="min-w-full divide-y divide-[#22242D] text-[11px]">
                  <thead className="bg-[#121317] text-[#9CA3AF] sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2 text-left">ID</th>
                      <th className="px-2.5 py-2 text-left">Waktu</th>
                      <th className="px-2.5 py-2 text-left">Cabang</th>
                      <th className="px-2.5 py-2 text-left">Pelanggan</th>
                      <th className="px-2.5 py-2 text-left">Sumber</th>
                      <th className="px-2.5 py-2 text-left">Status</th>
                      <th className="px-2.5 py-2 text-left">SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#22242D]">
                    {reportData.rows.slice(0, 12).map((r: any) => (
                      <tr key={r.id} className="hover:bg-[#1D1F26]">
                        <td className="px-2.5 py-1.5 font-mono text-[#F3F4F6]">{r.id}</td>
                        <td className="px-2.5 py-1.5 text-[#9CA3AF] whitespace-nowrap">{r.waktu}</td>
                        <td className="px-2.5 py-1.5 text-[#D1D5DB]">{r.cabang}</td>
                        <td className="px-2.5 py-1.5 text-[#D1D5DB]">{r.pelanggan}</td>
                        <td className="px-2.5 py-1.5 text-[#9CA3AF]">{r.sumberAduan}</td>
                        <td className="px-2.5 py-1.5 text-[#E5E7EB]">{r.status}</td>
                        <td className="px-2.5 py-1.5 text-[#9CA3AF]">{r.sla}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
