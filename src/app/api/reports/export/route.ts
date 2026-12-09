import crypto from "node:crypto";
import os from "node:os";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { calculateSlaInfo, formatDurasi } from "@/lib/sla";
import { formatWitaDateTime } from "@/lib/phone";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS, SUMBER_ADUAN_LABELS } from "@/lib/constants";
import QRCode from "qrcode";
import { StatusAduan } from "@prisma/client";

export const dynamic = "force-dynamic";

function isLocalhostHost(hostOrUrl: string): boolean {
  return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(
    hostOrUrl.trim()
  );
}

function getLanIpv4(): string | null {
  try {
    const nets = os.networkInterfaces();
    const candidates: string[] = [];
    for (const iface of Object.values(nets)) {
      if (!iface) continue;
      for (const addr of iface) {
        if (addr.family === "IPv4" && !addr.internal && !addr.address.startsWith("169.254.")) {
          candidates.push(addr.address);
        }
      }
    }
    // Prefer standard Wi-Fi / LAN private ranges (192.168.x.x, 10.x.x.x) over virtual adapters
    const preferred = candidates.find(
      (ip) => ip.startsWith("192.168.") || ip.startsWith("10.")
    );
    return preferred || candidates[0] || null;
  } catch {
    return null;
  }
}

function resolveVerificationBaseUrl(req: NextRequest): string {
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_PUBLIC_URL || "")
    .trim()
    .replace(/\/+$/, "");
  if (envUrl && !isLocalhostHost(envUrl)) {
    return envUrl;
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = forwardedHost || req.headers.get("host")?.trim() || "";
  const protoHeader =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (req.url.startsWith("https:") ? "https" : "http");

  if (hostHeader && !isLocalhostHost(hostHeader)) {
    return `${protoHeader}://${hostHeader}`;
  }

  const vercelProd = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ""
  ).trim();
  if (vercelProd && !isLocalhostHost(vercelProd)) {
    return vercelProd.startsWith("http") ? vercelProd : `https://${vercelProd}`;
  }

  // Running on localhost — resolve real LAN IPv4 so phone scanners never see "localhost"
  const portMatch = hostHeader.match(/:(\d+)$/) || req.url.match(/:(\d+)\//);
  const portPart = portMatch?.[1] ? `:${portMatch[1]}` : ":3000";
  const lanIp = getLanIpv4();
  if (lanIp) {
    return `http://${lanIp}${portPart}`;
  }

  return envUrl || `http://${hostHeader || "127.0.0.1:3000"}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const cabangParam = searchParams.get("cabangId");
    const period = searchParams.get("period") || "this_month";
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");

    const now = new Date();
    let startDate: Date | undefined;
    let endDate: Date | undefined;

    if (period === "today") {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "last_7_days") {
      startDate = new Date(now.getTime() - 6 * 86400000);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "last_30_days") {
      startDate = new Date(now.getTime() - 29 * 86400000);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "this_month") {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (period === "last_month") {
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else if (period === "custom" && customStart && customEnd) {
      const s = new Date(customStart);
      const e = new Date(customEnd);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        s.setHours(0, 0, 0, 0);
        e.setHours(23, 59, 59, 999);
        startDate = s;
        endDate = e;
      }
    }

    const where: Record<string, unknown> = {};
    let resolvedCabangName: string | null = null;

    if (!user.canSeeAll && user.cabangId) {
      where.cabangId = user.cabangId;
      resolvedCabangName = user.cabangNama ? user.cabangNama.replace(/^Cabang\s*/i, "") : null;
    } else if (cabangParam && cabangParam !== "Semua") {
      const targetCabang = await prisma.cabang.findFirst({
        where: {
          OR: [
            { id: cabangParam },
            { kode: cabangParam.toUpperCase() },
            { nama: { contains: cabangParam.replace(/^Cabang\s*/i, ""), mode: "insensitive" } },
          ],
        },
      });
      if (targetCabang) {
        where.cabangId = targetCabang.id;
        resolvedCabangName = targetCabang.nama.replace(/^Cabang\s*/i, "");
      }
    }

    if (startDate && endDate) {
      where.waktuMasuk = { gte: startDate, lte: endDate };
    }

    const aduanList = await prisma.aduan.findMany({
      where,
      include: {
        cabang: true,
        penugasan: {
          include: { petugas: true },
          orderBy: { assignedAt: "desc" },
        },
        dokumentasi: {
          where: { isValid: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: [{ cabang: { nama: "asc" } }, { waktuMasuk: "desc" }],
      take: 1000,
    });

    const totalAduan = aduanList.length;
    let totalSelesai = 0;
    let totalTelatRespon = 0;
    let selesaiTepatWaktu = 0;

    // Aduan Instagram/Facebook menyimpan ID chat di noHp; laporan menampilkan nama akunnya.
    const metaKeys = Array.from(
      new Set(aduanList.map((a) => a.noHp.toLowerCase()).filter((k) => /^(fb|ig):/.test(k)))
    );
    const metaQueues = metaKeys.length
      ? await prisma.chatAdminQueue.findMany({
          where: { phone: { in: metaKeys } },
          select: { phone: true, nama: true },
        })
      : [];
    const metaNames = new Map(metaQueues.map((q) => [q.phone, q.nama]));
    const kontakLabel = (noHp: string, namaPelanggan: string) => {
      const key = noHp.toLowerCase();
      if (!/^(fb|ig):/.test(key)) return noHp;
      const kanal = key.startsWith("ig:") ? "Instagram" : "Facebook";
      return `${kanal}: ${metaNames.get(key) || namaPelanggan || "-"}`;
    };

    const rows = aduanList.map((a, idx) => {
      const sla = calculateSlaInfo(a, now.getTime());
      const isSelesai = a.status === StatusAduan.SELESAI;
      const isBatal = a.status === StatusAduan.BATAL;

      if (isSelesai) totalSelesai++;
      if (sla.statusCode === "RESPONDED_LATE" || sla.statusCode === "ACTIVE_LATE") totalTelatRespon++;
      if (isSelesai && sla.lateHours === 0) selesaiTepatWaktu++;

      let slaStatus = "Menunggu";
      if (isBatal) slaStatus = "Batal";
      else if (sla.statusCode === "RESPONDED_ONTIME") slaStatus = "Tepat waktu";
      else if (sla.statusCode === "RESPONDED_LATE") slaStatus = "Terlambat";
      else if (sla.statusCode === "ACTIVE_LATE") slaStatus = `Lewat ${formatDurasi(sla.lateHours)}`;

      const cleanCabang = a.cabang.nama.replace(/^Cabang\s*/i, "");
      const assignedNames = a.penugasan.map((p) => p.petugas.nama).filter(Boolean);
      const namaPetugas = assignedNames.length > 0 ? assignedNames.join(", ") : `Tim ${cleanCabang}`;

      return {
        no: idx + 1,
        id: a.id,
        waktu: formatWitaDateTime(a.waktuMasuk),
        cabang: cleanCabang,
        pelanggan: a.namaPelanggan,
        noHp: kontakLabel(a.noHp, a.namaPelanggan),
        jenis: JENIS_GANGGUAN_LABELS[a.jenisGangguan] || a.jenisGangguan,
        sumberAduan: SUMBER_ADUAN_LABELS[a.sumberAduan] || a.sumberAduan,
        noPelanggan: a.noPelanggan || "-",
        status: STATUS_LABELS[a.status] || a.status,
        petugas: namaPetugas,
        sla: slaStatus,
        keterangan: (a.keterangan || "-").slice(0, 220),
        rawStatus: a.status,
        waktuRespons: sla.waktuResponsText,
        waktuSelesai: sla.waktuSelesaiText,
        durasiRespons: sla.durasiText,
      };
    });

    let periodLabel = "Semua Periode";
    if (period === "today") {
      periodLabel = `Hari Ini (${formatWitaDateTime(now).slice(0, 10)})`;
    } else if (period === "last_7_days") {
      periodLabel = "7 Hari Terakhir";
    } else if (period === "last_30_days") {
      periodLabel = "30 Hari Terakhir";
    } else if (period === "this_month") {
      periodLabel = `Bulan Ini (${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()})`;
    } else if (period === "last_month") {
      const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      periodLabel = `Bulan Lalu (${String(prevDate.getMonth() + 1).padStart(2, "0")}/${prevDate.getFullYear()})`;
    } else if (period === "custom" && customStart && customEnd) {
      periodLabel = `Periode ${customStart} s/d ${customEnd}`;
    }

    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const reportCode = `LAP-${yyyy}${mm}${dd}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const cabangLabel =
      resolvedCabangName ||
      (user.canSeeAll ? "Semua Cabang" : user.cabangNama?.replace(/^Cabang\s*/i, "") || "Semua Cabang");

    const baseUrl = resolveVerificationBaseUrl(req);
    const verificationUrl = `${baseUrl}/verify?code=${reportCode}`;
    const qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 160 });

    // Persist immutable snapshot for QR verification (matching LOG_EXPORT_PDF)
    await prisma.exportReportLog
      .create({
        data: {
          reportCode,
          period: periodLabel,
          cabangLabel,
          totalAduan,
          createdBy: user.nama,
          snapshotJson: JSON.stringify({
            totalAduan,
            totalSelesai,
            totalTelatRespon,
            selesaiTepatWaktu,
            generatedAt: now.toISOString(),
          }),
        },
      })
      .catch(() => {});

    return NextResponse.json({
      ok: true,
      meta: {
        reportCode,
        verificationUrl,
        qrDataUrl,
        tanggalCetak: formatWitaDateTime(now),
        generatedAt: now.toLocaleString("id-ID"),
        generatedBy: user.nama,
        periodLabel,
        cabangLabel,
      },
      stats: {
        totalAduan,
        totalSelesai,
        totalTelatRespon,
        selesaiTepatWaktu,
        persenSelesai: totalAduan > 0 ? Math.round((totalSelesai / totalAduan) * 100) : 0,
      },
      rows,
    });
  } catch (err: unknown) {
    console.error("[api/reports/export] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal menyiapkan laporan." },
      { status: 500 }
    );
  }
}
