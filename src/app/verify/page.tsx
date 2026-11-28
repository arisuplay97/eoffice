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
    <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-5">
      <div className="w-full max-w-md card p-6 space-y-5">
        <div className="flex items-center gap-3.5">
          {report ? (
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          ) : (
            <div className="w-11 h-11 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
          )}
          <div>
            <h1 className="text-sm font-bold text-fg">Verifikasi Laporan SIAGA TIARA</h1>
            <p className="text-xs text-fg-2">PERUMDAM Tirta Ardhia Rinjani</p>
          </div>
        </div>

        {report ? (
          <div className="inset-panel p-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-fg-3">Kode Laporan</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {report.reportCode}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Periode</span>
              <span className="text-fg font-medium">{report.period}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Cabang</span>
              <span className="text-fg font-medium">{report.cabangLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Total Aduan</span>
              <span className="font-mono font-semibold text-fg tabular">{report.totalAduan}</span>
            </div>
            {snapshot.totalSelesai !== undefined && (
              <div className="flex justify-between">
                <span className="text-fg-3">Terselesaikan</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular">
                  {String(snapshot.totalSelesai)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-fg-3">Dicetak Oleh</span>
              <span className="text-fg font-medium">{report.createdBy}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-fg-3">Waktu Cetak</span>
              <span className="text-fg-2 tabular">{formatWitaDateTime(report.createdAt)} WITA</span>
            </div>
          </div>
        ) : (
          <div className="inset-panel p-4 text-xs text-fg-2 leading-relaxed">
            {code
              ? `Kode laporan "${code}" tidak ditemukan dalam arsip verifikasi sistem.`
              : "Sertakan parameter ?code=LAP-... dari QR Code laporan untuk melakukan verifikasi."}
          </div>
        )}
      </div>
    </div>
  );
}
