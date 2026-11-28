"use client";

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, Printer, QrCode } from "lucide-react";
import XLSX from "xlsx-js-style";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { CABANG_LIST } from "@/lib/constants";
import type { DashboardUser } from "./types";

interface ReportsViewProps {
  user?: DashboardUser;
}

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

  const handleFetchReport = async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ period, cabangId });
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

    // 1. Clean Institutional Header Banner
    doc.setFillColor(15, 39, 68); // Deep Enterprise Navy #0F2744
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

    // Embed QR Verification on top-right
    if (meta.qrDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(pageW - marginX - 21, 3.5, 21, 21, 1.8, 1.8, "F");
      doc.addImage(meta.qrDataUrl, "PNG", pageW - marginX - 20, 4.5, 19, 19);
    }

    // 2. Executive KPI Summary Strip (4 crisp tonal boxes)
    const kpiY = 33;
    const gap = 4;
    const boxW = (pageW - marginX * 2 - gap * 3) / 4;
    const boxH = 15;
    const kpiBoxes = [
      { label: "TOTAL ADUAN", value: String(stats.totalAduan), color: [15, 23, 42] as [number, number, number] },
      { label: "TUNTAS SELESAI", value: String(stats.totalSelesai), color: [5, 150, 105] as [number, number, number] },
      { label: "TERLAMBAT SLA", value: String(stats.totalTelatRespon), color: [220, 38, 38] as [number, number, number] },
      { label: "PERSENTASE TUNTAS", value: `${stats.persenSelesai}%`, color: [37, 99, 235] as [number, number, number] },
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

    // 3. Crisp AutoTable (Balanced proportional widths for A4 Landscape = 269mm usable width)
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
        // Color-code Status column (7)
        if (hookData.column.index === 7) {
          if (txt.includes("selesai")) hookData.cell.styles.textColor = [5, 150, 105];
          else if (txt.includes("baru")) hookData.cell.styles.textColor = [37, 99, 235];
          else if (txt.includes("kendala") || txt.includes("batal")) hookData.cell.styles.textColor = [220, 38, 38];
          else hookData.cell.styles.textColor = [217, 119, 6];
        }
        // Color-code SLA column (8)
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
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-fg">Laporan &amp; Ekspor</h2>
        <p className="text-xs text-fg-2 mt-0.5">
          Hasilkan rekap pengaduan resmi berformat PDF (.pdf) dan Excel (.xlsx) lengkap dengan kode QR verifikasi keaslian dokumen
        </p>
      </div>

      {/* Filter Bar Card */}
      <div className="card p-5 space-y-4">
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="label">Periode Laporan</label>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setReportData(null);
              }}
              className="field"
            >
              <option value="today">Hari Ini</option>
              <option value="last_7_days">7 Hari Terakhir</option>
              <option value="last_30_days">30 Hari Terakhir</option>
              <option value="this_month">Bulan Ini</option>
              <option value="last_month">Bulan Lalu</option>
              <option value="custom">Rentang Kustom</option>
              <option value="all">Semua Periode</option>
            </select>
          </div>

          <div>
            <label className="label">Unit Cabang</label>
            <select
              value={cabangId}
              onChange={(e) => {
                setCabangId(e.target.value);
                setReportData(null);
              }}
              disabled={!user?.canSeeAll && !!user?.cabangId}
              className="field"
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
            onClick={handleFetchReport}
            disabled={loading}
            className="h-10 rounded-xl bg-primary hover:bg-primary/90 text-primary-fg text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            {loading ? "Menyiapkan Laporan..." : "Muat Pratinjau Laporan"}
          </button>
        </div>

        {period === "custom" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="label">Tanggal Mulai</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label className="label">Tanggal Selesai</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="field"
              />
            </div>
          </div>
        )}
      </div>

      {/* Report Output */}
      {reportData ? (
        <div className="space-y-5">
          {/* 4 Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="card p-4">
              <div className="text-xs font-medium text-fg-2">Total Aduan</div>
              <div className="text-2xl font-bold text-fg tabular mt-1">
                {reportData.stats.totalAduan}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-xs font-medium text-fg-2">Tuntas Selesai</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular mt-1">
                {reportData.stats.totalSelesai}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-xs font-medium text-fg-2">Terlambat SLA</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular mt-1">
                {reportData.stats.totalTelatRespon}
              </div>
            </div>
            <div className="card p-4">
              <div className="text-xs font-medium text-fg-2">Persentase Tuntas</div>
              <div className="text-2xl font-bold text-primary tabular mt-1">
                {reportData.stats.persenSelesai}%
              </div>
            </div>
          </div>

          {/* QR Verification & Download Bar */}
          <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={reportData.meta.qrDataUrl}
                alt="QR Verifikasi Laporan"
                className="h-14 w-14 rounded-xl bg-white p-1 shadow-card"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-fg">
                    {reportData.meta.reportCode}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                    <QrCode className="w-3 h-3" />
                    Terverifikasi
                  </span>
                </div>
                <p className="text-xs text-fg-2 mt-1">
                  {reportData.meta.periodLabel} • {reportData.meta.cabangLabel}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-2 transition-colors shadow-card"
              >
                <FileText className="w-4 h-4" />
                Unduh PDF (.pdf)
              </button>
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-2 transition-colors shadow-card"
              >
                <Download className="w-4 h-4" />
                Unduh Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-10 px-4 rounded-xl bg-surface-2 hover:bg-surface-3 text-fg text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <Printer className="w-4 h-4" />
                Cetak
              </button>
            </div>
          </div>

          {/* Preview Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <span className="text-xs font-semibold text-fg">
                Pratinjau Data ({reportData.rows.length} baris)
              </span>
              <span className="text-[11px] text-fg-3">Menampilkan hingga 25 baris pertama</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                  <tr>
                    <th className="px-4 py-3">ID Tiket</th>
                    <th className="px-3 py-3">Waktu</th>
                    <th className="px-3 py-3">Cabang</th>
                    <th className="px-3 py-3">Pelanggan</th>
                    <th className="px-3 py-3">Sumber</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--c-line)]">
                  {reportData.rows.slice(0, 25).map((r: any) => (
                    <tr key={r.id} className="hover:bg-surface-2/60 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold text-fg">{r.id}</td>
                      <td className="px-3 py-3 text-fg-2 whitespace-nowrap tabular">{r.waktu}</td>
                      <td className="px-3 py-3 text-fg">{r.cabang}</td>
                      <td className="px-3 py-3 text-fg">{r.pelanggan}</td>
                      <td className="px-3 py-3 text-fg-2">{r.sumberAduan}</td>
                      <td className="px-3 py-3 font-medium text-fg">{r.status}</td>
                      <td className="px-4 py-3 text-fg-2">{r.sla}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="card p-12 text-center space-y-2 dot-grid">
          <div className="w-12 h-12 rounded-2xl bg-surface-2 text-fg-3 flex items-center justify-center mx-auto">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-fg">Siap Membuat Laporan</h3>
          <p className="text-xs text-fg-2 max-w-sm mx-auto">
            Pilih periode dan cabang di atas, lalu klik <strong>Muat Pratinjau Laporan</strong> untuk melihat ringkasan dan mengunduh file Excel.
          </p>
        </div>
      )}
    </div>
  );
}
