import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ONLINE_WINDOW_MS } from "@/lib/presence";
import { getSession, isAdminRole, isSuperRole } from "@/lib/auth";
import {
  calculateSlaInfo,
  formatDurasi,
  isStatusAktif,
  isStatusAktifDitangani,
} from "@/lib/sla";
import {
  JENIS_GANGGUAN_LABELS,
  STATUS_LABELS,
  SUMBER_ADUAN_LABELS,
} from "@/lib/constants";
import { Role, StatusAduan, SumberAduan } from "@prisma/client";
import { bersihkanLogTeknis } from "@/lib/chat-retensi";

export const dynamic = "force-dynamic";


function calcPercentDelta(current: number, previous: number | null): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

// Semua batas hari dihitung dalam WITA (UTC+8), bukan jam server.
const WITA_MS = 8 * 3600000;
function wita(y: number, m: number, d: number, h = 0, mi = 0, sec = 0, ms = 0): Date {
  return new Date(Date.UTC(y, m, d, h, mi, sec, ms) - WITA_MS);
}
function awalHariWita(d: Date): Date {
  const w = new Date(d.getTime() + WITA_MS);
  return wita(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate());
}

const MAKS_HARI_GRAFIK = 90;
// Batas pengaman hitungan kartu & ranking (setahun pada 50 aduan/hari ≈ 18.000).
const BATAS_HITUNG = 25_000;

function toHourKey(d: Date): string {
  return new Date(d.getTime() + WITA_MS).toISOString().slice(0, 13);
}

function toDayKey(d: Date): string {
  const w = new Date(d.getTime() + WITA_MS);
  const yyyy = w.getUTCFullYear();
  const mm = String(w.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(w.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toSumberCategory(
  sumber: SumberAduan
): "LANGSUNG" | "WHATSAPP" | "APLIKASI" | "FACEBOOK" | "INSTAGRAM" {
  if (sumber === SumberAduan.APLIKASI) return "APLIKASI";
  if (sumber === SumberAduan.FACEBOOK) return "FACEBOOK";
  if (sumber === SumberAduan.INSTAGRAM) return "INSTAGRAM";
  if (sumber === SumberAduan.LANGSUNG || sumber === SumberAduan.DASHBOARD) return "LANGSUNG";
  return "WHATSAPP";
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    void bersihkanLogTeknis().catch((e) => console.warn("[log-teknis]", e));

    const isAdmin = isAdminRole(user.role);
    const { searchParams } = new URL(req.url);
    const filterCabang = searchParams.get("cabang") || "Semua";
    const filterWilayah = searchParams.get("wilayah") || "Semua";
    const period = searchParams.get("period") || "this_month";
    const selesaiPeriod = searchParams.get("selesaiPeriod") || "bulan_ini";
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");

    const now = new Date();
    const nowMs = now.getTime();
    const nowWita = new Date(nowMs + WITA_MS);
    const Y = nowWita.getUTCFullYear();
    const M = nowWita.getUTCMonth();
    const D = nowWita.getUTCDate();

    // Record real online presence for the currently authenticated user
    await prisma.user
      .update({
        where: { id: user.id },
        data: { lastSeenAt: now },
      })
      .catch(() => {});

    // Determine period date window + comparison previous window for real delta %
    let rangeStart: Date;
    let rangeEnd: Date = wita(Y, M, D, 23, 59, 59, 999);
    let trendDays = 7;

    if (period === "today") {
      rangeStart = wita(Y, M, D, 0, 0, 0);
      trendDays = 1;
    } else if (period === "last_7_days") {
      rangeStart = wita(Y, M, D - 6, 0, 0, 0);
      trendDays = 7;
    } else if (period === "last_30_days") {
      rangeStart = wita(Y, M, D - 29, 0, 0, 0);
      trendDays = 30;
    } else if (period === "last_month") {
      rangeStart = wita(Y, M - 1, 1, 0, 0, 0);
      rangeEnd = wita(Y, M, 0, 23, 59, 59, 999);
      trendDays = Math.round((rangeEnd.getTime() + 1 - rangeStart.getTime()) / 86400000);
    } else if (period === "custom" && customStart && customEnd) {
      const s = new Date(customStart);
      const e = new Date(customEnd);
      // "YYYY-MM-DD" terbaca sebagai tengah malam UTC; pakai tanggalnya sebagai hari WITA.
      rangeStart = isNaN(s.getTime())
        ? wita(Y, M, 1)
        : wita(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
      rangeEnd = isNaN(e.getTime())
        ? rangeEnd
        : wita(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate(), 23, 59, 59, 999);
      const span = Math.max(1, Math.round((rangeEnd.getTime() + 1 - rangeStart.getTime()) / 86400000));
      trendDays = Math.min(MAKS_HARI_GRAFIK, span);
    } else if (period === "all") {
      rangeStart = wita(2020, 0, 1);
      trendDays = MAKS_HARI_GRAFIK;
    } else {
      rangeStart = wita(Y, M, 1, 0, 0, 0);
      trendDays = D;
    }

    const spanMs = Math.max(86400000, rangeEnd.getTime() + 1 - rangeStart.getTime());
    const prevStart = new Date(rangeStart.getTime() - spanMs);
    const previousWindow = { gte: prevStart, lt: rangeStart };

    // Branch scoping for tickets/KPIs
    const baseScopeWhere: Record<string, unknown> = {};
    if (!user.canSeeAll && user.cabangId) {
      baseScopeWhere.cabangId = user.cabangId;
    } else if (filterCabang !== "Semua") {
      const c = await prisma.cabang.findFirst({
        where: {
          OR: [
            { id: filterCabang },
            { kode: { equals: filterCabang, mode: "insensitive" } },
            { nama: { contains: filterCabang.replace(/^Cabang\s+/i, ""), mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });
      if (c) baseScopeWhere.cabangId = c.id;
    }
    if (filterWilayah !== "Semua") {
      baseScopeWhere.wilayah = { contains: filterWilayah, mode: "insensitive" };
    }

    const startOfToday = wita(Y, M, D, 0, 0, 0);
    const trendStart = awalHariWita(new Date(rangeEnd.getTime() - (trendDays - 1) * 86400000));

    const rincianAduan = {
      cabang: true,
      penugasan: { include: { petugas: { select: { id: true, nama: true, role: true } } } },
      statusLogs: { orderBy: { waktu: "asc" as const }, take: 5 },
      dokumentasi: { where: { isValid: true }, orderBy: { createdAt: "desc" as const }, take: 2 },
    };

    // Parallel DB queries — 100% REAL DATA, strictly RBAC-isolated for chat
    const [
      metrikAduan,
      aduanAktifRinci,
      aduanSelesaiRinci,
      rankingAduanAllBranches,
      activeCountsByBranch,
      prevPeriodCount,
      prevResolvedCount,
      selesaiDalamRentang,
      chatQueues,
      trendAduan,
      recentStatusLogs,
      recentDocs,
      recentCrmMessages,
      activeUsers,
      allCabang,
    ] = await Promise.all([
      // Hitungan kartu: semua tiket pada rentang, kolom seperlunya saja supaya tidak perlu dipotong.
      prisma.aduan.findMany({
        where: { ...baseScopeWhere, waktuMasuk: { gte: rangeStart, lte: rangeEnd } },
        select: {
          id: true,
          status: true,
          waktuMasuk: true,
          waktuRespons: true,
          waktuSelesai: true,
          slaJam: true,
          sumberAduan: true,
          noPelanggan: true,
          noHp: true,
          namaPelanggan: true,
          jenisGangguan: true,
          rating: true,
          statusLogs: {
            select: { statusBaru: true, waktu: true },
            orderBy: { waktu: "asc" },
            take: 5,
          },
          _count: { select: { penugasan: true } },
        },
        orderBy: { waktuMasuk: "desc" },
        take: BATAS_HITUNG,
      }),
      // Tabel kerja: tiket aktif (kapan pun masuknya) dengan rincian lengkap.
      prisma.aduan.findMany({
        where: { ...baseScopeWhere, status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] } },
        include: rincianAduan,
        orderBy: { waktuMasuk: "desc" },
        take: 1500,
      }),
      // Tabel Selesai: 100 tiket terakhir yang selesai pada bulan yang dipilih.
      prisma.aduan.findMany({
        where: {
          ...baseScopeWhere,
          status: StatusAduan.SELESAI,
          waktuSelesai:
            selesaiPeriod === "bulan_lalu"
              ? { gte: wita(Y, M - 1, 1), lt: wita(Y, M, 1) }
              : { gte: wita(Y, M, 1) },
        },
        include: rincianAduan,
        orderBy: { waktuSelesai: "desc" },
        take: 100,
      }),
      // Aggregated non-PII metrics across all branches for Ranking Cabang leaderboard
      prisma.aduan.findMany({
        where: {
          waktuMasuk: { gte: rangeStart, lte: rangeEnd },
        },
        select: {
          id: true,
          cabangId: true,
          status: true,
          prioritas: true,
          jenisGangguan: true,
          waktuMasuk: true,
          waktuRespons: true,
          waktuSelesai: true,
          slaJam: true,
          rating: true,
          statusLogs: {
            select: { statusBaru: true, waktu: true },
            orderBy: { waktu: "asc" },
            take: 4,
          },
        },
        take: BATAS_HITUNG,
      }),
      // Real open/active ticket counts per branch
      prisma.aduan.groupBy({
        by: ["cabangId"],
        where: {
          status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] },
        },
        _count: { _all: true },
      }),
      period === "all" ? null : prisma.aduan.count({
        where: { ...baseScopeWhere, waktuMasuk: previousWindow },
      }),
      period === "all" ? null : prisma.aduan.count({
        where: {
          ...baseScopeWhere,
          status: StatusAduan.SELESAI,
          waktuSelesai: previousWindow,
        },
      }),
      // Aduan Selesai: tiket yang diselesaikan pada rentang ini (sama dengan garis Selesai di grafik).
      prisma.aduan.count({
        where: {
          ...baseScopeWhere,
          status: StatusAduan.SELESAI,
          waktuSelesai: { gte: rangeStart, lte: rangeEnd },
        },
      }),
      // STRICT RBAC: only Admin receives customer chat queues
      isAdmin
        ? prisma.chatAdminQueue.findMany({
            orderBy: { updatedAt: "desc" },
            take: 150,
          })
        : Promise.resolve([]),
      // Grafik Volume Pengaduan: hanya tiket, dihitung pada hari kejadiannya.
      prisma.aduan.findMany({
        where: {
          ...baseScopeWhere,
          OR: [
            { waktuMasuk: { gte: trendStart, lte: rangeEnd } },
            { waktuRespons: { gte: trendStart, lte: rangeEnd } },
            { waktuSelesai: { gte: trendStart, lte: rangeEnd } },
            { statusLogs: { some: { waktu: { gte: trendStart, lte: rangeEnd } } } },
          ],
        },
        select: {
          status: true,
          waktuMasuk: true,
          waktuRespons: true,
          waktuSelesai: true,
          statusLogs: {
            where: { statusBaru: { notIn: [StatusAduan.BARU, StatusAduan.BATAL] } },
            orderBy: { waktu: "asc" },
            take: 1,
            select: { waktu: true },
          },
        },
        take: 5000,
      }),
      prisma.statusLog.findMany({
        where: !user.canSeeAll && user.cabangId ? { aduan: { cabangId: user.cabangId } } : {},
        include: {
          aduan: { select: { id: true, namaPelanggan: true, cabang: { select: { nama: true } } } },
        },
        orderBy: { waktu: "desc" },
        take: 25,
      }),
      prisma.dokumentasiAduan.findMany({
        where: {
          isValid: true,
          ...(!user.canSeeAll && user.cabangId ? { aduan: { cabangId: user.cabangId } } : {}),
        },
        include: { aduan: { select: { id: true, cabang: { select: { nama: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      // STRICT RBAC: only Admin receives CRM chat activity
      isAdmin
        ? prisma.crmMessage.findMany({
            include: { queue: { select: { nama: true, phone: true, aduanId: true, channel: true } } },
            orderBy: { createdAt: "desc" },
            take: 12,
          })
        : Promise.resolve([]),
      // Real User Login Presence (Admin sees all active operators/branches; Branch sees only own branch)
      prisma.user.findMany({
        where: {
          aktif: true,
          ...(!isAdmin && !user.canSeeAll && user.cabangId ? { cabangId: user.cabangId } : {}),
        },
        include: {
          cabang: { select: { id: true, kode: true, nama: true } },
        },
        orderBy: [{ lastSeenAt: "desc" }, { lastLoginAt: "desc" }, { nama: "asc" }],
      }),
      prisma.cabang.findMany({ where: { aktif: true }, orderBy: { kode: "asc" } }),
    ]);

    const branchActiveCountMap = new Map<string, number>();
    for (const grp of activeCountsByBranch) {
      branchActiveCountMap.set(grp.cabangId, grp._count._all);
    }

    // Build real logged-in presence sessions
    const onlineBranchIds = new Set<string>();
    const branchLastLoginMap = new Map<string, Date>();

    const branchSessions = activeUsers
      .map((u) => {
        const lastSeenMs = u.lastSeenAt ? u.lastSeenAt.getTime() : 0;
        const online = lastSeenMs > 0 && nowMs - lastSeenMs <= ONLINE_WINDOW_MS;
        const isBranchAccount = u.role === Role.ADMIN_CABANG || Boolean(u.cabangId);
        if (online && u.cabangId) {
          onlineBranchIds.add(u.cabangId);
        }
        // Terakhir aktif = heartbeat terakhir; login terakhir hanya cadangan untuk akun lama.
        const lastActive = u.lastSeenAt || u.lastLoginAt;
        if (u.cabangId && lastActive) {
          const prev = branchLastLoginMap.get(u.cabangId);
          if (!prev || lastActive.getTime() > prev.getTime()) {
            branchLastLoginMap.set(u.cabangId, lastActive);
          }
        }
        return {
          id: u.id,
          name: u.nama,
          username: u.username,
          role: u.role,
          cabangId: u.cabangId,
          cabang: u.cabang ? u.cabang.nama.replace(/^Cabang\s+/i, "") : "Pusat",
          isBranchAccount,
          online,
          isSelf: u.id === user.id,
          lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
          lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
          activeTickets: u.cabangId ? branchActiveCountMap.get(u.cabangId) || 0 : 0,
        };
      })
      .sort((a, b) => {
        // 1. Online first
        if (a.online !== b.online) return a.online ? -1 : 1;
        // 2. Branch accounts highlighted for Admin visibility
        if (a.isBranchAccount !== b.isBranchAccount) return a.isBranchAccount ? -1 : 1;
        // 3. Most recently seen / logged in
        const aTime = new Date(a.lastSeenAt || a.lastLoginAt || 0).getTime();
        const bTime = new Date(b.lastSeenAt || b.lastLoginAt || 0).getTime();
        if (aTime !== bTime) return bTime - aTime;
        return a.cabang.localeCompare(b.cabang);
      });

    const onlineBranchCount = branchSessions.filter((s) => s.online && s.isBranchAccount).length;
    const onlineTotalCount = branchSessions.filter((s) => s.online).length;

    // Enrich scoped aduan rows with authoritative SLA info
    const denganSla = <
      T extends {
        status: StatusAduan;
        waktuMasuk: Date;
        waktuRespons: Date | null;
        waktuSelesai: Date | null;
        slaJam: number;
        statusLogs?: Array<{ statusBaru: StatusAduan; waktu: Date }>;
      },
    >(
      a: T
    ) => {
      const firstRespLog = a.statusLogs?.find(
        (l) => l.statusBaru !== StatusAduan.BARU && l.statusBaru !== StatusAduan.BATAL
      );
      const effectiveResponse = a.waktuRespons || firstRespLog?.waktu || null;
      const sla = calculateSlaInfo(
        {
          status: a.status,
          waktuMasuk: a.waktuMasuk,
          waktuRespons: effectiveResponse,
          waktuSelesai: a.waktuSelesai,
          slaJam: a.slaJam,
        },
        nowMs
      );
      return { ...a, effectiveResponse, sla };
    };

    const enriched = aduanAktifRinci.map(denganSla);
    const selesaiEnriched = aduanSelesaiRinci.map(denganSla);
    const periodEnriched = metrikAduan.map(denganSla);

    // Core counts & metrics
    let aduanAktifDitangani = 0;
    let aduanBaruCount = 0;
    let aduanSelesaiCount = 0;
    let lewatSlaCount = 0;
    let nearSlaCount = 0;
    let respondedOnTime = 0;
    let respondedTotal = 0;
    let totalResponseHours = 0;
    let responseSamples = 0;
    let aduanHariIniCount = 0;

    const statusCounts: Record<string, number> = {
      BARU: 0,
      DIRESPONS: 0,
      PROSES: 0,
      DALAM_PENGERJAAN: 0,
      KENDALA: 0,
      SELESAI: 0,
      DITUNDA: 0,
      BATAL: 0,
    };

    const workload = {
      new: 0,
      notAssigned: 0,
      assigned: 0,
      inProgress: 0,
      pending: 0,
      resolved: 0,
    };

    // Unified 3-Source + Omnichannel counts
    const channelCounts = {
      whatsapp: 0, // Call Center / WhatsApp
      mobileApp: 0, // Tiara Mobile
      langsung: 0, // Langsung
      facebook: 0,
      instagram: 0,
    };

    const uniqueCustomers = new Set<string>();
    const jenisMap = new Map<string, number>();

    for (const a of periodEnriched) {
      statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
      uniqueCustomers.add(a.noPelanggan !== "-" ? a.noPelanggan : a.noHp || a.namaPelanggan);

      if (a.waktuMasuk >= startOfToday) aduanHariIniCount++;
      if (a.status === StatusAduan.SELESAI) {
        aduanSelesaiCount++;
        workload.resolved++;
      } else if (a.status === StatusAduan.BARU) {
        aduanBaruCount++;
        workload.new++;
      } else if (isStatusAktifDitangani(a.status)) {
        aduanAktifDitangani++;
      }

      if (isStatusAktif(a.status)) {
        if (a._count.penugasan === 0) {
          workload.notAssigned++;
        } else if (a.status === StatusAduan.BARU) {
          workload.assigned++;
        }
        if (
          a.status === StatusAduan.DIRESPONS ||
          a.status === StatusAduan.PROSES ||
          a.status === StatusAduan.DALAM_PENGERJAAN
        ) {
          workload.inProgress++;
        }
        if (a.status === StatusAduan.KENDALA || a.status === StatusAduan.DITUNDA) {
          workload.pending++;
        }
      }

      if (a.sla.statusCode === "ACTIVE_LATE") lewatSlaCount++;
      if (a.sla.statusCode === "ACTIVE_NEAR") nearSlaCount++;
      if (a.sla.responded) {
        respondedTotal++;
        totalResponseHours += a.sla.responseHours;
        responseSamples++;
        if (a.sla.statusCode === "RESPONDED_ONTIME") respondedOnTime++;
      }

      const cat = toSumberCategory(a.sumberAduan);
      if (cat === "APLIKASI") channelCounts.mobileApp++;
      else if (cat === "FACEBOOK") channelCounts.facebook++;
      else if (cat === "INSTAGRAM") channelCounts.instagram++;
      else if (cat === "LANGSUNG") channelCounts.langsung++;
      else channelCounts.whatsapp++;

      jenisMap.set(a.jenisGangguan, (jenisMap.get(a.jenisGangguan) || 0) + 1);
    }

    const openChats = chatQueues.filter((q) => q.status === "OPEN" || q.status === "IN_PROGRESS");
    const waitingChats = chatQueues.filter((q) => q.status === "OPEN" && !q.lastAdminAt);

    const avgResponseHours = responseSamples > 0 ? totalResponseHours / responseSamples : 0;
    const avgResponseText = responseSamples > 0 ? formatDurasi(avgResponseHours) : "-";
    const responsDinilai = respondedTotal + lewatSlaCount;
    const persenResponsTepatWaktu =
      responsDinilai > 0 ? Math.round((respondedOnTime / responsDinilai) * 100) : 100;

    const rated = periodEnriched.filter((a) => typeof a.rating === "number" && a.rating > 0);
    const csatPercent =
      rated.length > 0
        ? Math.round((rated.reduce((sum, a) => sum + (a.rating || 0), 0) / (rated.length * 5)) * 100)
        : persenResponsTepatWaktu;

    // Kartu KPI hanya menghitung tiket; chat pelanggan punya hitungannya sendiri di Chat Pelanggan.
    const totalConversations = periodEnriched.length;
    const openConversations = aduanAktifDitangani;
    const waitingForResponse = aduanBaruCount;
    const resolvedConversations = selesaiDalamRentang;
    const resolutionRate =
      totalConversations > 0 ? Math.round((aduanSelesaiCount / totalConversations) * 100) : 0;

    // Conversation Trends
    const trendBuckets: Array<{
      dateKey: string;
      label: string;
      incoming: number;
      outgoing: number;
      resolved: number;
    }> = [];
    const bucketIndex = new Map<string, number>();

    // Rentang satu hari ditampilkan per jam; selebihnya per hari.
    const perJam = trendDays === 1;
    const bucketKey = perJam ? toHourKey : toDayKey;
    const jumlahBucket = perJam ? 24 : trendDays;
    for (let i = 0; i < jumlahBucket; i++) {
      const d = new Date(trendStart.getTime() + i * (perJam ? 3600000 : 86400000));
      const key = bucketKey(d);
      const label = perJam
        ? `${String(i).padStart(2, "0")}.00`
        : d.toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "short",
            timeZone: "Asia/Makassar",
          });
      bucketIndex.set(key, i);
      trendBuckets.push({ dateKey: key, label, incoming: 0, outgoing: 0, resolved: 0 });
    }

    for (const a of trendAduan) {
      const inIdx = bucketIndex.get(bucketKey(a.waktuMasuk));
      if (inIdx !== undefined) trendBuckets[inIdx].incoming++;

      if (a.waktuSelesai && a.status === StatusAduan.SELESAI) {
        const resIdx = bucketIndex.get(bucketKey(a.waktuSelesai));
        if (resIdx !== undefined) trendBuckets[resIdx].resolved++;
      }
      const responsPertama = a.waktuRespons || a.statusLogs[0]?.waktu || null;
      if (responsPertama) {
        const outIdx = bucketIndex.get(bucketKey(responsPertama));
        if (outIdx !== undefined) trendBuckets[outIdx].outgoing++;
      }
    }

    // Comprehensive Branch Ranking across ALL 12 branches (real data)
    const enrichedAllBranches = rankingAduanAllBranches.map((a) => {
      const firstRespLog = a.statusLogs.find(
        (l) => l.statusBaru !== StatusAduan.BARU && l.statusBaru !== StatusAduan.BATAL
      );
      const effectiveResponse = a.waktuRespons || firstRespLog?.waktu || null;
      const sla = calculateSlaInfo(
        {
          status: a.status,
          waktuMasuk: a.waktuMasuk,
          waktuRespons: effectiveResponse,
          waktuSelesai: a.waktuSelesai,
          slaJam: a.slaJam,
        },
        nowMs
      );
      return { ...a, effectiveResponse, sla };
    });

    const cabangRankingRaw = allCabang
      .map((c) => {
        const rows = enrichedAllBranches.filter((a) => a.cabangId === c.id);
        const total = rows.length;
        const aktif = rows.filter((a) => isStatusAktif(a.status)).length;
        const baru = rows.filter((a) => a.status === StatusAduan.BARU).length;
        const selesaiRows = rows.filter((a) => a.status === StatusAduan.SELESAI);
        const selesai = selesaiRows.length;
        const darurat = rows.filter((a) => a.prioritas === "DARURAT").length;
        const responded = rows.filter((a) => a.sla.responded);
        const onTime = responded.filter((a) => a.sla.statusCode === "RESPONDED_ONTIME").length;
        const lateActive = rows.filter((a) => a.sla.statusCode === "ACTIVE_LATE").length;
        const denom = responded.length + lateActive;
        const onTimePercent = denom > 0 ? Math.round((onTime / denom) * 100) : total > 0 ? 100 : 0;

        const avgResp =
          responded.length > 0
            ? responded.reduce((s, r) => s + r.sla.responseHours, 0) / responded.length
            : 0;

        const resolvedWithDuration = selesaiRows.filter((r) => r.waktuSelesai);
        const avgResHours =
          resolvedWithDuration.length > 0
            ? resolvedWithDuration.reduce(
                (s, r) =>
                  s + Math.max(0, (r.waktuSelesai!.getTime() - r.waktuMasuk.getTime()) / 3600000),
                0
              ) / resolvedWithDuration.length
            : 0;

        const branchResolutionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;

        const ratedRows = rows.filter((r) => typeof r.rating === "number" && r.rating > 0);
        const avgRating =
          ratedRows.length > 0
            ? Math.round(
                (ratedRows.reduce((s, r) => s + (r.rating || 0), 0) / ratedRows.length) * 10
              ) / 10
            : null;

        // Skor komposit (0-100): 30% kepatuhan SLA + 35% penyelesaian + 25% kecepatan respons + 10% rating pelanggan
        const speedScore =
          responded.length > 0
            ? Math.max(0, Math.min(100, Math.round(100 - (avgResp / 24) * 50)))
            : total > 0
            ? 50
            : 0;
        // Cabang tanpa rating: porsi rating dikembalikan ke kepatuhan SLA agar tidak dirugikan.
        const ratingScore = avgRating !== null ? Math.min(100, (avgRating / 5) * 100) : null;
        const performanceScore =
          total > 0
            ? Math.round(
                ratingScore !== null
                  ? onTimePercent * 0.3 +
                      branchResolutionRate * 0.35 +
                      speedScore * 0.25 +
                      ratingScore * 0.1
                  : onTimePercent * 0.4 + branchResolutionRate * 0.35 + speedScore * 0.25
              )
            : 0;

        // Top disturbance in this branch
        const distCount = new Map<string, number>();
        for (const r of rows) {
          distCount.set(r.jenisGangguan, (distCount.get(r.jenisGangguan) || 0) + 1);
        }
        let topDistKey = "";
        let topDistVal = 0;
        distCount.forEach((v, k) => {
          if (v > topDistVal) {
            topDistVal = v;
            topDistKey = k;
          }
        });
        const topDisturbance = topDistKey
          ? JENIS_GANGGUAN_LABELS[topDistKey as keyof typeof JENIS_GANGGUAN_LABELS] || topDistKey
          : "-";

        return {
          id: c.id,
          kode: c.kode,
          nama: c.nama.replace(/^Cabang\s+/i, ""),
          fullNama: c.nama,
          wilayah: c.wilayah,
          total,
          aktif,
          baru,
          selesai,
          lewatSla: lateActive,
          darurat,
          onTimePercent,
          resolutionRate: branchResolutionRate,
          avgResponseHours: Math.round(avgResp * 10) / 10,
          avgResponseText: responded.length > 0 ? formatDurasi(avgResp) : "-",
          avgResolutionHours: Math.round(avgResHours * 10) / 10,
          avgResolutionText: resolvedWithDuration.length > 0 ? formatDurasi(avgResHours) : "-",
          avgRating,
          performanceScore,
          topDisturbance,
          isOnline: onlineBranchIds.has(c.id),
          lastLoginAt: branchLastLoginMap.get(c.id)?.toISOString() || null,
        };
      })
      .sort((a, b) => {
        const aHas = a.total > 0 ? 1 : 0;
        const bHas = b.total > 0 ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        if (b.performanceScore !== a.performanceScore) return b.performanceScore - a.performanceScore;
        if (b.onTimePercent !== a.onTimePercent) return b.onTimePercent - a.onTimePercent;
        if (a.avgResponseHours !== b.avgResponseHours) return a.avgResponseHours - b.avgResponseHours;
        return b.total - a.total;
      });

    const cabangRankingFull = cabangRankingRaw.map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));

    // Akun cabang hanya boleh melihat urutan peringkat cabang lain, bukan angkanya.
    const rankingLimited = !user.canSeeAll && Boolean(user.cabangId);
    const cabangRanking = rankingLimited
      ? cabangRankingFull.map((item) =>
          item.id === user.cabangId
            ? item
            : {
                ...item,
                total: 0,
                aktif: 0,
                baru: 0,
                selesai: 0,
                lewatSla: 0,
                darurat: 0,
                onTimePercent: 0,
                resolutionRate: 0,
                avgResponseHours: 0,
                avgResponseText: "-",
                avgResolutionHours: 0,
                avgResolutionText: "-",
                avgRating: null,
                performanceScore: 0,
                topDisturbance: "-",
                isOnline: false,
                lastLoginAt: null,
                restricted: true,
              }
        )
      : cabangRankingFull;

    // Performa Cabang chart (always uses real branch ranking!)
    const branchPerfChart = cabangRanking
      .filter((c) => c.total > 0)
      .slice(0, 6)
      .map((c) => ({
        id: c.id,
        name: c.nama,
        role: `Cabang ${c.kode}`,
        cabang: c.nama,
        handled: c.total,
        resolved: c.selesai,
        activeCount: c.aktif,
        avgResponseHours: c.avgResponseHours,
        avgResponseText: c.avgResponseText,
        resolutionRate: c.resolutionRate,
        onTimePercent: c.onTimePercent,
        performanceScore: c.performanceScore,
      }));

    // Recent Activity Feed
    const activityItems: Array<{
      id: string;
      actor: string;
      description: string;
      meta: string;
      timestamp: string;
      tsMs: number;
      category: "aduan" | "petugas" | "sistem" | "chat";
      badge: string;
      badgeTone: "blue" | "emerald" | "amber" | "rose" | "violet" | "zinc";
      aduanId?: string;
    }> = [];

    for (const log of recentStatusLogs) {
      const tone =
        log.statusBaru === StatusAduan.SELESAI
          ? "emerald"
          : log.statusBaru === StatusAduan.KENDALA || log.statusBaru === StatusAduan.BATAL
          ? "rose"
          : log.statusBaru === StatusAduan.BARU
          ? "blue"
          : "amber";

      activityItems.push({
        id: `log-${log.id}`,
        actor: log.actorNama,
        description:
          log.keterangan || `Memperbarui tiket ${log.aduan.id} menjadi ${STATUS_LABELS[log.statusBaru]}`,
        meta: `${log.aduan.id} • ${log.aduan.cabang.nama.replace(/^Cabang\s+/i, "")}`,
        timestamp: log.waktu.toISOString(),
        tsMs: log.waktu.getTime(),
        category:
          log.source?.includes("PETUGAS") || log.source === "DASHBOARD_PENUGASAN" ? "petugas" : "aduan",
        badge: STATUS_LABELS[log.statusBaru] || log.statusBaru,
        badgeTone: tone,
        aduanId: log.aduan.id,
      });
    }

    for (const doc of recentDocs) {
      activityItems.push({
        id: `doc-${doc.id}`,
        actor: doc.uploadedBy,
        description: `Mengunggah dokumentasi foto untuk tiket ${doc.aduan.id}`,
        meta: `${doc.aduan.id} • ${doc.aduan.cabang.nama.replace(/^Cabang\s+/i, "")}`,
        timestamp: doc.createdAt.toISOString(),
        tsMs: doc.createdAt.getTime(),
        category: "petugas",
        badge: "Foto",
        badgeTone: "violet",
        aduanId: doc.aduan.id,
      });
    }

    if (isAdmin) {
      for (const msg of recentCrmMessages) {
        const chLabel =
          msg.queue.channel === "INSTAGRAM"
            ? "Instagram DM"
            : msg.queue.channel === "FACEBOOK"
            ? "Facebook Messenger"
            : msg.queue.channel === "MOBILE"
            ? "Tiara Mobile"
            : "WhatsApp";
        activityItems.push({
          id: `crm-${msg.id}`,
          actor: msg.sender === "ADMIN" ? "Admin Layanan" : msg.queue.nama,
          description:
            msg.sender === "ADMIN"
              ? `Membalas ${chLabel} ${msg.queue.nama}: "${msg.message.slice(0, 60)}"`
              : `Mengirim pesan ${chLabel}: "${msg.message.slice(0, 60)}"`,
          meta: msg.queue.aduanId || msg.queue.phone,
          timestamp: msg.createdAt.toISOString(),
          tsMs: msg.createdAt.getTime(),
          category: "chat",
          badge: msg.sender === "ADMIN" ? "Balasan" : chLabel,
          badgeTone: msg.sender === "ADMIN" ? "blue" : "amber",
          aduanId: msg.queue.aduanId || undefined,
        });
      }
    }

    activityItems.sort((a, b) => b.tsMs - a.tsMs);

    // Operational Tables (strictly disjoint fokus vs terbaru)
    const mapRow = (a: (typeof enriched)[number]) => {
      const cat = toSumberCategory(a.sumberAduan);
      return {
        id: a.id,
        cabangId: a.cabangId,
        cabangNama: a.cabang.nama,
        cabangKode: a.cabang.kode,
        wilayah: a.wilayah,
        noPelanggan: a.noPelanggan,
        namaPelanggan: a.namaPelanggan,
        noHp: a.noHp,
        jenisGangguan: a.jenisGangguan,
        jenisLabel: JENIS_GANGGUAN_LABELS[a.jenisGangguan] || a.jenisGangguan,
        prioritas: a.prioritas,
        status: a.status,
        statusLabel: STATUS_LABELS[a.status] || a.status,
        sumberAduan: a.sumberAduan,
        sumberLabel: SUMBER_ADUAN_LABELS[a.sumberAduan] || "Langsung",
        sumberCategory: cat,
        unit: a.unit,
        keterangan: a.keterangan,
        catatan: a.catatan,
        lokasiDetail: a.lokasiDetail,
        linkMaps: a.linkMaps,
        waktuMasuk: a.waktuMasuk.toISOString(),
        waktuRespons: a.effectiveResponse?.toISOString() || null,
        waktuSelesai: a.waktuSelesai?.toISOString() || null,
        petugasNames: a.penugasan.map((p) => p.petugas.nama),
        fotoCount: a.dokumentasi.length,
        sla: a.sla,
      };
    };

    const activeAll = enriched.filter((a) => isStatusAktif(a.status));
    const fokus = activeAll
      .filter((a) => a.sla.statusCode === "ACTIVE_LATE" || a.sla.statusCode === "ACTIVE_NEAR")
      .sort((a, b) => a.waktuMasuk.getTime() - b.waktuMasuk.getTime())
      .slice(0, 100)
      .map(mapRow);

    const fokusIds = new Set(fokus.map((f) => f.id));
    const terbaru = activeAll
      .filter((a) => !fokusIds.has(a.id))
      .sort((a, b) => b.waktuMasuk.getTime() - a.waktuMasuk.getTime())
      .slice(0, 100)
      .map(mapRow);

    const aduanBaruList = activeAll.filter((a) => a.status === StatusAduan.BARU).slice(0, 50).map(mapRow);
    const aduanProsesList = activeAll.filter((a) => isStatusAktifDitangani(a.status)).slice(0, 50).map(mapRow);

    const selesai = selesaiEnriched.map(mapRow);

    const dominantDisturbances = Array.from(jenisMap.entries())
      .map(([jenis, count]) => ({
        jenis,
        label: JENIS_GANGGUAN_LABELS[jenis as keyof typeof JENIS_GANGGUAN_LABELS] || jenis,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const pulseSignature = `${metrikAduan.length}~${activeAll.length}~${aduanBaruCount}~${metrikAduan[0]?.id || enriched[0]?.id || "none"}`;

    // Channel distribution aligned with all 5 official aduan sources
    const channelsList = [
      { key: "whatsapp", label: "Call Center / WhatsApp", count: channelCounts.whatsapp, color: "#22C55E" },
      { key: "mobileApp", label: "Tiara Mobile", count: channelCounts.mobileApp, color: "#38BDF8" },
      { key: "facebook", label: "Facebook", count: channelCounts.facebook, color: "#1877F2" },
      { key: "instagram", label: "Instagram", count: channelCounts.instagram, color: "#E1306C" },
      { key: "langsung", label: "Langsung", count: channelCounts.langsung, color: "#F59E0B" },
    ];

    const totalChannelInteractions = channelsList.reduce((sum, c) => sum + c.count, 0);

    return NextResponse.json({
      ok: true,
      generatedAt: now.toISOString(),
      pulseSignature,
      user: {
        id: user.id,
        username: user.username,
        nama: user.nama,
        role: user.role,
        cabangId: user.cabangId,
        cabangNama: user.cabangNama,
        canSeeAll: user.canSeeAll,
        isAdmin,
        isSuper: isSuperRole(user.role),
      },
      kpis: {
        totalConversations: {
          value: totalConversations,
          previous: prevPeriodCount,
          delta: calcPercentDelta(totalConversations, prevPeriodCount),
          sparkline: trendBuckets.map((b) => b.incoming),
        },
        openConversations: {
          value: openConversations,
          delta: prevPeriodCount !== null && prevResolvedCount !== null
            ? calcPercentDelta(openConversations, Math.max(0, prevPeriodCount - prevResolvedCount))
            : null,
        },
        waitingForResponse: {
          value: waitingForResponse,
          overdueCount: lewatSlaCount,
          nearSlaCount,
        },
        resolvedConversations: {
          value: resolvedConversations,
          previous: prevResolvedCount,
          delta: calcPercentDelta(resolvedConversations, prevResolvedCount),
          resolvedFromIncoming: aduanSelesaiCount,
          resolutionRate,
          sparkline: trendBuckets.map((b) => b.resolved),
        },
        avgResponseTime: {
          hours: Math.round(avgResponseHours * 10) / 10,
          label: avgResponseText,
          targetHours: 24,
          onTimePercent: persenResponsTepatWaktu,
        },
        customerSatisfaction: {
          percent: csatPercent,
          ratedCount: rated.length,
          slaCompliance: persenResponsTepatWaktu,
        },
      },
      workload,
      conversationTrends: trendBuckets,
      channelDistribution: {
        total: totalChannelInteractions,
        channels: channelsList,
        otherChannels: {
          callCenter: 0,
          langsung: channelCounts.langsung,
        },
      },
      agentPerformance: branchPerfChart,
      recentActivity: activityItems.slice(0, 15),
      rightPanel: {
        branchSessions,
        onlineBranchCount,
        onlineTotalCount,
        quickInsights: {
          totalCustomersServed: uniqueCustomers.size,
          aduanToday: aduanHariIniCount,
          resolutionPercent: resolutionRate,
          slaOnTimePercent: persenResponsTepatWaktu,
        },
      },
      cards: {
        totalAduan: periodEnriched.length,
        aduanAktif: aduanAktifDitangani,
        aduanBaru: aduanBaruCount,
        lewatSla: lewatSlaCount,
        selesai: aduanSelesaiCount,
        responsAwal: persenResponsTepatWaktu,
      },
      statusCounts,
      dominantDisturbances,
      cabangRanking,
      branches: allCabang.map((c) => ({ id: c.id, kode: c.kode, nama: c.nama, wilayah: c.wilayah })),
      tables: {
        fokus,
        terbaru,
        aduanBaru: aduanBaruList,
        aduanProses: aduanProsesList,
        selesai,
      },
      chatAdmin: {
        openCount: isAdmin ? openChats.length : 0,
        waitingCount: isAdmin ? waitingChats.length : 0,
      },
    });
  } catch (err: unknown) {
    console.error("[api/dashboard] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat data dashboard." },
      { status: 500 }
    );
  }
}
