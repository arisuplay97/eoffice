"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Calendar,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  QrCode,
  RefreshCw,
} from "lucide-react";
import XLSX from "xlsx-js-style";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { CABANG_LIST } from "@/lib/constants";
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

/**
 * Pustaka Excel yang dipakai tidak menulis ukuran kertas, jadi pengaturan cetak
 * (A4 mendatar, muat satu lebar halaman, nomor halaman) disisipkan ke XML lembar kerja.
 * Bila gagal, file asli dikembalikan apa adanya.
 */
function applyA4LandscapePrintSetup(data: ArrayBuffer): BlobPart {
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(data), { type: "array" });
    const entry = XLSX.CFB.find(cfb, "/xl/worksheets/sheet1.xml");
    if (!entry || !entry.content) return data;
    let xml = new TextDecoder().decode(new Uint8Array(entry.content as ArrayLike<number>));
    if (xml.includes("<pageSetup") || !/<pageMargins[^>]*\/>/.test(xml)) return data;
    xml = xml
      .replace("<dimension ", '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ')
      .replace(
        /(<pageMargins[^>]*\/>)/,
        '$1<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
          "<headerFooter><oddFooter>&amp;L&amp;8SIAGA TIARA — Rekap Pengaduan&amp;R&amp;8Halaman &amp;P dari &amp;N</oddFooter></headerFooter>"
      );
    const encoded = new TextEncoder().encode(xml);
    entry.content = encoded as unknown as typeof entry.content;
    entry.size = encoded.length;
    return new Uint8Array(
      XLSX.CFB.write(cfb, { type: "array", fileType: "zip" }) as ArrayLike<number>
    ) as BlobPart;
  } catch {
    return data;
  }
}

export function ReportsView({ user }: ReportsViewProps) {
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState("this_month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cabangId, setCabangId] = useState("Semua");
  const [reportData, setReportData] = useState<any | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (user && !user.canSeeAll && user.cabangNama) {
      setCabangId(user.cabangNama.replace(/^Cabang\s*/i, ""));
    }
  }, [user]);

  const fetchReport = useCallback(async () => {
    if (period === "custom" && (!startDate || !endDate)) return;
    setLoading(true);
    setError("");
    setNotice("");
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
      if (data.meta.barisTerpotong) {
        setNotice(
          `Laporan hanya memuat 5.000 aduan pertama dari ${data.meta.totalBaris}. Persempit periode atau pilih cabang.`
        );
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal memuat data laporan.");
    } finally {
      setLoading(false);
    }
  }, [period, cabangId, startDate, endDate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleDownloadExcel = () => {
    if (!reportData || !reportData.rows) return;
    const { meta, stats, rows } = reportData;

    const aoa: any[][] = [
      ["PERUMDAM TIRTA ARDHIA RINJANI — KABUPATEN LOMBOK TENGAH"],
      ["LAPORAN REKAPITULASI PENGADUAN GANGGUAN LAYANAN (SIAGA TIARA)"],
      [
        `Periode: ${meta.periodLabel || "Semua Periode"}   |   Cabang: ${
          meta.cabangLabel || "Semua Cabang"
        }   |   Tanggal Cetak: ${meta.tanggalCetak || meta.generatedAt}`,
      ],
      [
        `Kode Dokumen: ${meta.reportCode}   |   Verifikasi: ${meta.verificationUrl || "-"}`,
      ],
      [],
      [
        `Ringkasan: Total Aduan ${stats.totalAduan}   •   Tuntas Selesai ${stats.totalSelesai} (${stats.persenSelesai}%)   •   Terlambat SLA ${stats.totalTelatRespon}`,
      ],
      [],
      [
        "No",
        "ID Tiket",
        "Waktu Masuk",
        "Cabang",
        "Pelanggan",
        "No HP",
        "Jenis Gangguan",
        "Sumber Aduan",
        "No Pelanggan (SR)",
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
      ws["A1"].s = { font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "475569" } } };
    }
    if (ws["A2"]) {
      ws["A2"].s = { font: { name: "Calibri", sz: 13, bold: true, color: { rgb: "0F172A" } } };
    }
    ["A3", "A4"].forEach((ref) => {
      if (ws[ref]) ws[ref].s = { font: { name: "Calibri", sz: 10, color: { rgb: "334155" } } };
    });
    if (ws["A6"]) {
      ws["A6"].s = { font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "0F172A" } } };
    }

    const headerCols = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M"];
    headerCols.forEach((col) => {
      const ref = `${col}8`;
      if (ws[ref]) {
        ws[ref].s = {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "1E293B" } },
          alignment: { horizontal: "center", vertical: "center", wrapText: true },
          border: {
            top: { style: "thin", color: { rgb: "1E293B" } },
            bottom: { style: "thin", color: { rgb: "1E293B" } },
            left: { style: "thin", color: { rgb: "334155" } },
            right: { style: "thin", color: { rgb: "334155" } },
          },
        };
      }
    });

    const thinBorder = {
      top: { style: "thin", color: { rgb: "E2E8F0" } },
      bottom: { style: "thin", color: { rgb: "E2E8F0" } },
      left: { style: "thin", color: { rgb: "E2E8F0" } },
      right: { style: "thin", color: { rgb: "E2E8F0" } },
    };

    rows.forEach((_: any, idx: number) => {
      const rowNum = 9 + idx;
      headerCols.forEach((col, cIdx) => {
        const ref = `${col}${rowNum}`;
        if (!ws[ref]) return;
        if (col === "F" || col === "I") ws[ref].t = "s";
        ws[ref].s = {
          font: { name: "Calibri", sz: 10, color: { rgb: "1E293B" } },
          alignment: {
            horizontal: [0, 1, 2, 9, 11].includes(cIdx) ? "center" : "left",
            vertical: "center",
            wrapText: true,
          },
          border: thinBorder,
        };
      });
    });

    // Lebar kolom dijaga ringkas supaya 13 kolom tetap terbaca saat dimuat di satu lebar A4 mendatar.
    const colWidths = [5, 15, 16, 13, 18, 14, 14, 11, 12, 11, 14, 10, 30];
    ws["!cols"] = colWidths.map((wch) => ({ wch }));
    // Tinggi baris dihitung dari teks terpanjang supaya teks yang turun baris tidak bertumpuk.
    ws["!rows"] = [];
    ws["!rows"][7] = { hpt: 30 };
    rows.forEach((_: any, idx: number) => {
      const cells = aoa[8 + idx] || [];
      const lines = cells.reduce((max: number, value: any, cIdx: number) => {
        const perLine = Math.max(1, colWidths[cIdx] - 1);
        return Math.max(max, Math.ceil(String(value ?? "").length / perLine));
      }, 1);
      ws["!rows"]![8 + idx] = { hpt: Math.max(18, lines * 13 + 5) };
    });
    ws["!merges"] = [0, 1, 2, 3, 5].map((r) => ({ s: { r, c: 0 }, e: { r, c: 12 } }));
    ws["!margins"] = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 };
    ws["!autofilter"] = { ref: `A8:M${8 + rows.length}` };

    const sheetName = "Rekap Pengaduan";
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    // Judul kolom (baris 8) berulang di setiap halaman cetak.
    wb.Workbook = {
      Names: [
        { Name: "_xlnm.Print_Titles", Sheet: 0, Ref: `'${sheetName}'!$8:$8` },
        { Name: "_xlnm.Print_Area", Sheet: 0, Ref: `'${sheetName}'!$A$1:$M$${8 + rows.length}` },
      ],
    };

    const cleanCabangFile = (meta.cabangLabel || "Semua").replace(/[^a-zA-Z0-9]/g, "_");
    const bytes = applyA4LandscapePrintSetup(
      XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer
    );
    const url = URL.createObjectURL(
      new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `Laporan_Pengaduan_${cleanCabangFile}_${period}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadPdf = () => {
    if (!reportData || !reportData.rows) return;
    const { meta, stats, rows } = reportData;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageW = doc.internal.pageSize.getWidth(); // 297 mm
    const pageH = doc.internal.pageSize.getHeight(); // 210 mm
    const marginX = 14;

    // 1. Clean Institutional White Letterhead (Zero Slop Colored Blocks, Zero KPI Cards)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text("PERUMDAM TIRTA ARDHIA RINJANI — KABUPATEN LOMBOK TENGAH", marginX, 13.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text("LAPORAN REKAPITULASI PENGADUAN GANGGUAN LAYANAN", marginX, 19.8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Dokumen Resmi Operasional & Pemantauan Kepatuhan SLA — Sistem SIAGA TIARA",
      marginX,
      24.8
    );

    // Formal Double Hairline Rule
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.45);
    doc.line(marginX, 32.5, pageW - marginX, 32.5);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.18);
    doc.line(marginX, 33.4, pageW - marginX, 33.4);

    // 2. Plain-Text Metadata & Summary Line (Zero KPI Cards!)
    const metaY = 38.5;
    const col2X = marginX + 108;

    doc.setFontSize(8.4);

    // Row 1
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Periode Laporan", marginX, metaY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(`:  ${meta.periodLabel || "Semua Periode"}`, marginX + 27, metaY);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Tanggal Cetak", col2X, metaY);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(`:  ${meta.tanggalCetak || meta.generatedAt}`, col2X + 25, metaY);

    // Row 2
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Unit / Cabang", marginX, metaY + 4.8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(`:  ${meta.cabangLabel || "Semua Cabang"}`, marginX + 27, metaY + 4.8);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("Kode Dokumen", col2X, metaY + 4.8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(
      `:  ${meta.reportCode}  (Oleh: ${meta.generatedBy || "Operator"})`,
      col2X + 25,
      metaY + 4.8
    );

    // Plain-Text Statistical Summary Line (Replaces the 4 KPI Cards completely)
    const summaryY = metaY + 10.6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Ringkasan Rekapitulasi :   Total Aduan ${stats.totalAduan}   •   Tuntas Selesai ${stats.totalSelesai} (${stats.persenSelesai}%)   •   Terlambat SLA ${stats.totalTelatRespon}`,
      marginX,
      summaryY
    );

    // 3. Clean Editorial Data Table (Total Column Width = 269mm = 297 - 28)
    const tableBody = rows.map((r: any) => {
      const srPart = r.noPelanggan && r.noPelanggan !== "-" ? `SR: ${r.noPelanggan}` : "";
      const hpPart = r.noHp && r.noHp !== "-" ? `${r.noHp}` : "";
      const subContact = [srPart, hpPart].filter(Boolean).join(" · ");
      const customerCell = subContact ? `${r.pelanggan || "-"}\n${subContact}` : String(r.pelanggan || "-");

      return [
        String(r.no),
        String(r.id || "-"),
        String(r.waktu || "-"),
        String(r.cabang || "-"),
        customerCell,
        String(r.jenis || "-"),
        String(r.sumberAduan || "-"),
        String(r.status || "-"),
        String(r.sla || "-"),
        String(r.petugas || "-"),
        String(r.keterangan || "-"),
      ];
    });

    autoTable(doc, {
      startY: summaryY + 3.8,
      margin: { top: 12, left: marginX, right: marginX, bottom: 13 },
      rowPageBreak: "avoid",
      head: [
        [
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
        ],
      ],
      body:
        tableBody.length > 0
          ? tableBody
          : [["-", "-", "-", "-", "Tidak ada data aduan pada periode ini", "-", "-", "-", "-", "-", "-"]],
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: { top: 1.5, right: 2, bottom: 1.5, left: 2 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: { bottom: 0.18, top: 0, left: 0, right: 0 },
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.2,
        halign: "left",
        lineWidth: 0,
        cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
      },
      alternateRowStyles: {
        fillColor: [249, 250, 251],
      },
      columnStyles: {
        0: { cellWidth: 8, halign: "center" },
        1: { cellWidth: 24, fontStyle: "bold" },
        2: { cellWidth: 26 },
        3: { cellWidth: 21 },
        4: { cellWidth: 42 },
        5: { cellWidth: 20 },
        6: { cellWidth: 21 },
        7: { cellWidth: 17, fontStyle: "bold" },
        8: { cellWidth: 19, fontStyle: "bold" },
        9: { cellWidth: 22 },
        10: { cellWidth: 49 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === "head" && hookData.column.index === 0) {
          hookData.cell.styles.halign = "center";
        }
        if (hookData.section !== "body") return;
        const txt = String(hookData.cell.raw || "").toLowerCase();
        if (hookData.column.index === 7) {
          if (txt.includes("selesai")) hookData.cell.styles.textColor = [5, 150, 105];
          else if (txt.includes("baru")) hookData.cell.styles.textColor = [2, 132, 199];
          else if (txt.includes("kendala") || txt.includes("batal"))
            hookData.cell.styles.textColor = [220, 38, 38];
          else hookData.cell.styles.textColor = [180, 83, 9];
        }
        if (hookData.column.index === 8) {
          if (txt.includes("tepat")) hookData.cell.styles.textColor = [5, 150, 105];
          else if (txt.includes("terlambat") || txt.includes("lewat"))
            hookData.cell.styles.textColor = [220, 38, 38];
          else hookData.cell.styles.textColor = [100, 116, 139];
        }
      },
    });

    // QR verifikasi hanya di halaman terakhir, di bawah tabel.
    if (meta.qrDataUrl) {
      const qrSize = 20;
      let qrY = ((doc as any).lastAutoTable?.finalY ?? summaryY) + 5;
      if (qrY + qrSize + 4 > pageH - 13) {
        doc.addPage();
        qrY = 14;
      }
      const qrX = pageW - marginX - qrSize;
      doc.addImage(meta.qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text("Scan Verifikasi", qrX + qrSize / 2, qrY + qrSize + 2.8, { align: "center" });
      doc.setFontSize(7.2);
      doc.text("Pindai kode QR untuk memeriksa keaslian dokumen ini.", qrX - 4, qrY + qrSize / 2 - 1, {
        align: "right",
      });
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(`Kode Dokumen: ${meta.reportCode}`, qrX - 4, qrY + qrSize / 2 + 3, { align: "right" });
    }

    // 4. Accurate Multi-Page Footer Stamp (Computed after all pages exist)
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(marginX, pageH - 11, pageW - marginX, pageH - 11);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Verifikasi Dokumen: ${meta.verificationUrl || meta.reportCode}   •   PERUMDAM Tirta Ardhia Rinjani`,
        marginX,
        pageH - 6.8
      );
      doc.text(`Halaman ${p} dari ${totalPages}`, pageW - marginX, pageH - 6.8, {
        align: "right",
      });
    }

    const cleanCabangFile = (meta.cabangLabel || "Semua").replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(`Laporan_Pengaduan_${cleanCabangFile}_${period}.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* Unified Filter Strip */}
      <div className="card p-4 space-y-3.5">
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/12 border border-rose-500/20 text-rose-500 text-xs font-medium">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-amber-500/12 border border-amber-500/20 text-amber-600 text-xs font-medium">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Period Tabs */}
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
              <RefreshCw
                className={`w-3.5 h-3.5 text-fg-2 ${loading ? "animate-spin text-primary" : ""}`}
              />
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

      {/* Live Preview Workspace (Plain-Text Summary + QR + Table — Zero KPI Cards) */}
      {loading && !reportData ? (
        <div className="space-y-4">
          <div className="h-24 skeleton rounded-xl" />
          <div className="h-64 skeleton rounded-xl" />
        </div>
      ) : reportData ? (
        <div className="space-y-4">
          {/* Clean Document Summary & Export Header (Plain Text, No KPI Boxes) */}
          <div className="card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={reportData.meta.qrDataUrl}
                alt="QR Verifikasi Laporan"
                className="h-14 w-14 rounded-lg bg-white p-1 border border-line shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold text-fg">
                    {reportData.meta.reportCode}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-500 text-[10.5px] font-medium">
                    <QrCode className="w-3 h-3" />
                    QR Terverifikasi
                  </span>
                  {reportData.meta.verificationUrl && (
                    <a
                      href={reportData.meta.verificationUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-fg-3 hover:text-fg transition-colors truncate max-w-[280px]"
                      title={reportData.meta.verificationUrl}
                    >
                      <span className="truncate font-mono">{reportData.meta.verificationUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>

                <p className="text-xs text-fg-2">
                  Periode <strong className="text-fg font-medium">{reportData.meta.periodLabel}</strong>{" "}
                  • {reportData.meta.cabangLabel}
                </p>

                {/* Plain-Text Summary Line */}
                <p className="text-[12.5px] text-fg-2 pt-0.5 tabular">
                  Total Aduan:{" "}
                  <strong className="text-fg font-semibold">{reportData.stats.totalAduan}</strong>
                  <span className="mx-2 text-fg-3">•</span>
                  Tuntas Selesai:{" "}
                  <strong className="text-emerald-500 font-semibold">
                    {reportData.stats.totalSelesai}
                  </strong>{" "}
                  <span className="text-fg-3">({reportData.stats.persenSelesai}%)</span>
                  <span className="mx-2 text-fg-3">•</span>
                  Terlambat SLA:{" "}
                  <strong className="text-rose-500 font-semibold">
                    {reportData.stats.totalTelatRespon}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">
                Pratinjau Data Rekapitulasi ({reportData.rows.length} baris)
              </span>
              <span className="text-[11px] text-fg-3">
                Menampilkan hingga 25 baris pertama •{" "}
                {reportData.meta.barisTerpotong
                  ? "Ekspor dibatasi hingga 5.000 baris"
                  : "Seluruh baris disertakan saat ekspor"}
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
