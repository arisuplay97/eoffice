"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  QrCode,
  RefreshCw,
} from "lucide-react";
import XLSX from "xlsx-js-style";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { CABANG_LIST } from "@/lib/constants";
import { AnimatedNumber } from "@/components/ui/Controls";
import type { DashboardUser } from "./types";

interface ReportsViewProps {
  user?: DashboardUser;
}

const PERIOD_CHIPS = [
  { key: "today", label: "Hari Ini" },
  { key: "last_7_days", label: "7 Hari" },
  { key: "last_30_days", label: "30 Hari" },
  { key: "this_month", label: "Bulan Ini" },
  { key: "last_month", label: "Bulan Lalu" },
  { key: "all", label: "Semua" },
  { key: "custom", label: "Kustom" },
];

export function ReportsView({ user }: ReportsViewProps) {
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState("this_month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cabangId, setCabangId] = useState("Semua");
  const [reportData, setReportData] = useState<any | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user && !user.canSeeAll && user.cabangNama) {
      setCabangId(user.cabangNama.replace(/^Cabang\s*/i, ""));
    }
  }, [user]);

  const fetchReport = useCallback(async () => {
    if (period === "custom" && (!startDate || !endDate)) return;
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ period, cabangId });
      if (period === "custom" && startDate && endDate) {
        qs.set("startDate", startDate);
        qs.set("endDate", endDate);
      }
      const res = await fetch(`/api/reports/export?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal memuat laporan.");
      setReportData(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal memuat data laporan.");
    } finally {
      setLoading(false);
    }
  }, [period, cabangId, startDate, endDate]);

  // Auto-load report preview seamlessly whenever filters change (no clunky 2-step manual click!)
  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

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
      { wch: 18 },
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

  const handleDownloadPdf = () => {
    if (!reportData || !reportData.rows) return;
    const { meta, stats, rows } = reportData;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 14;

    // 1. Executive Header Banner
    doc.setFillColor(15, 39, 68);
    doc.rect(0, 0, pageW, 28, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("LAPORAN PENGADUAN GANGGUAN LAYANAN", marginX, 11.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text("PERUMDAM Tirta Ardhia Rinjani — Sistem SIAGA TIARA", marginX, 17);

    doc.setFontSize(8.2);
    doc.setTextColor(226, 232, 240);
    doc.text(
      `Periode: ${meta.periodLabel || "Semua Periode"}   |   Cabang: ${meta.cabangLabel || "Semua Cabang"}   |   Dicetak: ${meta.tanggalCetak || meta.generatedAt}`,
      marginX,
      23.2
    );

    if (meta.qrDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(pageW - marginX - 21, 3.5, 21, 21, 1.8, 1.8, "F");
      doc.addImage(meta.qrDataUrl, "PNG", pageW - marginX - 20, 4.5, 19, 19);
    }

    // 2. KPI Strip
    const kpiY = 33;
    const gap = 4;
    const boxW = (pageW - marginX * 2 - gap * 3) / 4;
    const boxH = 15;
    const kpiBoxes = [
      { label: "TOTAL ADUAN", value: String(stats.totalAduan), color: [15, 23, 42] as [number, number, number] },
      { label: "TUNTAS SELESAI", value: String(stats.totalSelesai), color: [5, 150, 105] as [number, number, number] },
      { label: "TERLAMBAT SLA", value: String(stats.totalTelatRespon), color: [220, 38, 38] as [number, number, number] },
      { label: "PERSENTASE TUNTAS", value: `${stats.persenSelesai}%`, color: [2, 132, 199] as [number, number, number] },
    ];

    kpiBoxes.forEach((b, idx) => {
      const bx = marginX + idx * (boxW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(bx, kpiY, boxW, boxH, 2, 2, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(b.label, bx + 4, kpiY + 5.5);

      doc.setFontSize(13);
      doc.setTextColor(b.color[0], b.color[1], b.color[2]);
      doc.text(b.value, bx + 4, kpiY + 12);
    });

    // 3. Crisp A4 Landscape Table
    const tableBody = rows.map((r: any) => [
      String(r.no),
      String(r.id || "-"),
      String(r.waktu || "-"),
      String(r.cabang || "-"),
      `${r.pelanggan || "-"}\n${r.noPelanggan && r.noPelanggan !== "-" ? `SR: ${r.noPelanggan}` : ""}${r.noHp && r.noHp !== "-" ? ` · ${r.noHp}` : ""}`.trim(),
      String(r.jenis || "-"),
      String(r.sumberAduan || "-"),
      String(r.status || "-"),
      String(r.sla || "-"),
      String(r.petugas || "-"),
      String(r.keterangan || "-"),
    ]);

    autoTable(doc, {
      startY: kpiY + boxH + 5,
      margin: { left: marginX, right: marginX, bottom: 16 },
      head: [[
        "No",
        "ID Tiket",
        "Waktu Masuk",
        "Cabang",
        "Pelanggan & Kontak",
        "Gangguan",
        "Sumber",
        "Status",
        "SLA",
        "Petugas",
        "Keterangan",
      ]],
      body: tableBody,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        cellPadding: { top: 2.6, right: 2.4, bottom: 2.6, left: 2.4 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.18,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [15, 39, 68],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.6,
        halign: "center",
        cellPadding: { top: 3.2, right: 2.4, bottom: 3.2, left: 2.4 },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 20, halign: "center", fontStyle: "bold" },
        2: { cellWidth: 24, halign: "center" },
        3: { cellWidth: 22 },
        4: { cellWidth: 37 },
        5: { cellWidth: 22 },
        6: { cellWidth: 24 },
        7: { cellWidth: 19, halign: "center", fontStyle: "bold" },
        8: { cellWidth: 21, halign: "center", fontStyle: "bold" },
        9: { cellWidth: 24 },
        10: { cellWidth: 47 },
      },
      didParseCell: (hookData) => {
        if (hookData.section !== "body") return;
        const txt = String(hookData.cell.raw || "").toLowerCase();
        if (hookData.column.index === 7) {
          if (txt.includes("selesai")) hookData.cell.styles.textColor = [5, 150, 105];
          else if (txt.includes("baru")) hookData.cell.styles.textColor = [2, 132, 199];
          else if (txt.includes("kendala") || txt.includes("batal")) hookData.cell.styles.textColor = [220, 38, 38];
          else hookData.cell.styles.textColor = [217, 119, 6];
        }
        if (hookData.column.index === 8) {
          if (txt.includes("tepat")) hookData.cell.styles.textColor = [5, 150, 105];
          else if (txt.includes("terlambat") || txt.includes("lewat")) hookData.cell.styles.textColor = [220, 38, 38];
          else hookData.cell.styles.textColor = [100, 116, 139];
        }
      },
      didDrawPage: (pageData) => {
        const totalPages = doc.getNumberOfPages();
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(marginX, pageH - 11, pageW - marginX, pageH - 11);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Kode Verifikasi: ${meta.reportCode}   •   Oleh: ${meta.generatedBy || "Operator"}   •   SIAGA TIARA PERUMDAM Tirta Ardhia Rinjani`,
          marginX,
          pageH - 6.5
        );
        doc.text(
          `Halaman ${pageData.pageNumber} dari ${totalPages}`,
          pageW - marginX,
          pageH - 6.5,
          { align: "right" }
        );
      },
    });

    const cleanCabangFile = (meta.cabangLabel || "Semua").replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(`Laporan_Gangguan_${cleanCabangFile}_${period}.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* Unified Filter & Export Control Strip */}
      <div className="card p-4 space-y-3.5">
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/12 border border-rose-500/20 text-rose-500 text-xs font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Spring-Animated Period Tabs */}
          <div className="flex items-center bg-surface-2/80 border border-line rounded-lg p-0.5 overflow-x-auto max-w-full">
            {PERIOD_CHIPS.map((p) => {
              const active = period === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriod(p.key)}
                  className={`relative px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                    active ? "text-fg font-semibold" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="reports-period-tab"
                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                      className="absolute inset-0 rounded-md bg-surface border border-line shadow-card"
                    />
                  )}
                  <span className="relative z-10">{p.label}</span>
                </button>
              );
            })}
          </div>

          {/* Cabang Selector + Refresh */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-surface-2/70 border border-line">
              <Building2 className="w-3.5 h-3.5 text-fg-3 shrink-0" />
              <select
                value={cabangId}
                onChange={(e) => setCabangId(e.target.value)}
                disabled={!user?.canSeeAll && !!user?.cabangId}
                className="bg-transparent text-xs font-medium text-fg outline-none cursor-pointer pr-1 disabled:opacity-60"
              >
                {user?.canSeeAll && <option value="Semua">Semua Cabang</option>}
                {CABANG_LIST.map((c) => (
                  <option key={c.kode} value={c.nama.replace(/^Cabang\s*/i, "")}>
                    {c.nama}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={fetchReport}
              disabled={loading}
              title="Segarkan pratinjau"
              className="btn-outline h-8 w-8 p-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-fg-2 ${loading ? "animate-spin text-primary" : ""}`} />
            </button>
          </div>
        </div>

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line text-xs">
            <Calendar className="w-3.5 h-3.5 text-fg-3" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="field h-8 w-auto"
            />
            <span className="text-fg-3">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="field h-8 w-auto"
            />
            {(!startDate || !endDate) && (
              <span className="text-[11px] text-fg-3">
                Pilih tanggal mulai &amp; selesai untuk memuat otomatis.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Live Preview Workspace */}
      {loading && !reportData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-[88px] skeleton rounded-xl" />
            ))}
          </div>
          <div className="h-64 skeleton rounded-xl" />
        </div>
      ) : reportData ? (
        <div className="space-y-4">
          {/* 4 Bento KPI Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="card p-4">
              <div className="text-[11px] font-medium text-fg-3">Total Aduan</div>
              <div className="text-[26px] font-semibold text-fg leading-none mt-2">
                <AnimatedNumber value={reportData.stats.totalAduan} />
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[11px] font-medium text-fg-3">Tuntas Selesai</div>
              <div className="text-[26px] font-semibold text-emerald-500 leading-none mt-2">
                <AnimatedNumber value={reportData.stats.totalSelesai} />
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[11px] font-medium text-fg-3">Terlambat SLA</div>
              <div className="text-[26px] font-semibold text-rose-500 leading-none mt-2">
                <AnimatedNumber value={reportData.stats.totalTelatRespon} />
              </div>
            </div>
            <div className="card p-4">
              <div className="text-[11px] font-medium text-fg-3">Persentase Tuntas</div>
              <div className="text-[26px] font-semibold text-sky-400 leading-none mt-2">
                <AnimatedNumber value={reportData.stats.persenSelesai} suffix="%" />
              </div>
            </div>
          </div>

          {/* QR Verification & Crisp Download Bar */}
          <div className="card p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={reportData.meta.qrDataUrl}
                alt="QR Verifikasi Laporan"
                className="h-12 w-12 rounded-lg bg-white p-1 border border-line shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold text-fg">
                    {reportData.meta.reportCode}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/20 text-emerald-500 text-[10px] font-medium">
                    <QrCode className="w-3 h-3" />
                    Terverifikasi
                  </span>
                </div>
                <p className="text-[11.5px] text-fg-3 mt-0.5">
                  {reportData.meta.periodLabel} • {reportData.meta.cabangLabel}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="btn-outline h-9 px-3.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                <span>Unduh Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="btn-solid h-9 px-4"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Unduh PDF (.pdf)</span>
              </button>
            </div>
          </div>

          {/* Crisp Hairline Data Preview Table */}
          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <span className="text-xs font-semibold text-fg">
                Pratinjau Data ({reportData.rows.length} baris)
              </span>
              <span className="text-[11px] text-fg-3">
                Menampilkan hingga 25 baris pertama • Semua baris disertakan saat diunduh
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2/70 border-b border-line text-[10.5px] font-semibold uppercase tracking-wider text-fg-3">
                  <tr>
                    <th className="px-4 py-2.5">ID Tiket</th>
                    <th className="px-3 py-2.5">Waktu</th>
                    <th className="px-3 py-2.5">Cabang</th>
                    <th className="px-3 py-2.5">Pelanggan</th>
                    <th className="px-3 py-2.5">Sumber</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--c-line)]">
                  {reportData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-fg-3">
                        Tidak ada data aduan pada periode &amp; cabang ini.
                      </td>
                    </tr>
                  ) : (
                    reportData.rows.slice(0, 25).map((r: any) => (
                      <tr key={r.id} className="hover:bg-surface-2/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono font-semibold text-fg">{r.id}</td>
                        <td className="px-3 py-2.5 text-fg-2 whitespace-nowrap tabular">
                          {r.waktu}
                        </td>
                        <td className="px-3 py-2.5 text-fg">{r.cabang}</td>
                        <td className="px-3 py-2.5 text-fg">{r.pelanggan}</td>
                        <td className="px-3 py-2.5 text-fg-2">{r.sumberAduan}</td>
                        <td className="px-3 py-2.5 font-medium text-fg">{r.status}</td>
                        <td className="px-4 py-2.5 text-fg-2">{r.sla}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="card p-12 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-2 border border-line text-fg-3 flex items-center justify-center mx-auto">
            <Download className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-semibold text-fg">Pilih Rentang Tanggal</h3>
          <p className="text-[11.5px] text-fg-3 max-w-sm mx-auto">
            Pratinjau laporan PDF &amp; Excel akan termuat otomatis begitu tanggal mulai dan selesai dipilih.
          </p>
        </div>
      )}
    </div>
  );
}
