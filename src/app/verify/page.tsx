import { prisma } from "@/lib/prisma";
import { formatWitaDateTime } from "@/lib/phone";
import { CheckCircle2, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function VerifyReportPage({
  searchParams,
}: {
  searchParams: { code?: string; verify?: string };
}) {
  const code = (searchParams.code || searchParams.verify || "").trim();
  const report = code
    ? await prisma.exportReportLog.findUnique({ where: { reportCode: code } }).catch(() => null)
    : null;

  let snapshot: Record<string, unknown> = {};
  if (report?.snapshotJson) {
    try {
      snapshot = JSON.parse(report.snapshotJson);
    } catch {
      snapshot = {};
    }
  }

  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-lg bg-[#17181D] border border-[#252730] p-6 space-y-4">
        <div className="flex items-center gap-3">
          {report ? (
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
          )}
          <div>
            <h1 className="text-sm font-semibold text-[#F3F4F6]">
              Verifikasi Laporan SIAGA TIARA
            </h1>
            <p className="text-xs text-[#9CA3AF]">PERUMDAM Tirta Ardhia Rinjani</p>
          </div>
        </div>

        {report ? (
          <div className="space-y-2.5 text-xs border-t border-[#24262F] pt-4">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Kode Laporan</span>
              <span className="font-mono font-semibold text-emerald-400">{report.reportCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Periode</span>
              <span className="text-[#E5E7EB]">{report.period}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Cabang</span>
              <span className="text-[#E5E7EB]">{report.cabangLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Total Aduan</span>
              <span className="font-mono text-[#F3F4F6]">{report.totalAduan}</span>
            </div>
            {snapshot.totalSelesai !== undefined && (
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Terselesaikan</span>
                <span className="font-mono text-emerald-400">{String(snapshot.totalSelesai)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Dicetak Oleh</span>
              <span className="text-[#E5E7EB]">{report.createdBy}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Waktu Cetak</span>
              <span className="text-[#9CA3AF]">{formatWitaDateTime(report.createdAt)} WITA</span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#9CA3AF] border-t border-[#24262F] pt-4">
            {code
              ? `Kode laporan "${code}" tidak ditemukan dalam arsip verifikasi sistem.`
              : "Sertakan parameter ?code=LAP-... dari QR Code laporan untuk melakukan verifikasi."}
          </div>
        )}
      </div>
    </div>
  );
}
