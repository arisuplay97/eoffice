import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import {
  calculateSlaInfo,
  formatDurasi,
  isStatusAktif,
  isStatusAktifDitangani,
} from "@/lib/sla";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import { isKiriminConfigured } from "@/lib/kirimin";
import { isFcmConfigured } from "@/lib/fcm";
import { getMetaConfig } from "@/lib/meta-omnichannel";
import { StatusAduan, SumberAduan } from "@prisma/client";

export const dynamic = "force-dynamic";

function calcPercentDelta(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

function toDayKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const filterCabang = searchParams.get("cabang") || "Semua";
    const filterWilayah = searchParams.get("wilayah") || "Semua";
    const period = searchParams.get("period") || "this_month";
    const selesaiPeriod = searchParams.get("selesaiPeriod") || "bulan_ini";
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");

    const now = new Date();
    const nowMs = now.getTime();

    // Determine period date window + comparison previous window for real delta %
    let rangeStart: Date;
    let rangeEnd: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let trendDays = 7;

    if (period === "today") {
      rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      trendDays = 7;
    } else if (period === "last_7_days") {
      rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0);
      trendDays = 7;
    } else if (period === "last_30_days") {
      rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0);
      trendDays = 14;
    } else if (period === "last_month") {
      rangeStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
      rangeEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      trendDays = 14;
    } else if (period === "custom" && customStart && customEnd) {
      const s = new Date(customStart);
      const e = new Date(customEnd);
      rangeStart = isNaN(s.getTime()) ? new Date(now.getFullYear(), now.getMonth(), 1) : s;
      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd = isNaN(e.getTime()) ? rangeEnd : e;
      rangeEnd.setHours(23, 59, 59, 999);
      const span = Math.max(1, Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86400000) + 1);
      trendDays = Math.min(30, Math.max(7, span));
    } else if (period === "all") {
      rangeStart = new Date(2020, 0, 1);
      trendDays = 14;
    } else {
      // default this_month
      rangeStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      trendDays = 14;
    }

    const spanMs = Math.max(86400000, rangeEnd.getTime() - rangeStart.getTime());
    const prevStart = new Date(rangeStart.getTime() - spanMs);
    const prevEnd = new Date(rangeStart.getTime() - 1);

    // Branch scoping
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

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const trendStart = new Date(rangeEnd.getTime() - (trendDays - 1) * 86400000);
    trendStart.setHours(0, 0, 0, 0);

    // Parallel DB queries — 100% REAL DATA
    const [
      allAduan,
      prevPeriodCount,
      prevResolvedCount,
      chatQueues,
      waLogsTrend,
      recentStatusLogs,
      recentDocs,
      recentCrmMessages,
      activePetugas,
      allCabang,
      deviceTokenCount,
      metaCfg,
    ] = await Promise.all([
      prisma.aduan.findMany({
        where: {
          ...baseScopeWhere,
          OR: [
            { waktuMasuk: { gte: rangeStart, lte: rangeEnd } },
            { status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] } },
          ],
        },
        include: {
          cabang: true,
          penugasan: { include: { petugas: { select: { id: true, nama: true, role: true } } } },
          statusLogs: { orderBy: { waktu: "asc" }, take: 5 },
          dokumentasi: { where: { isValid: true }, orderBy: { createdAt: "desc" }, take: 2 },
        },
        orderBy: { waktuMasuk: "desc" },
        take: 1500,
      }),
      prisma.aduan.count({
        where: { ...baseScopeWhere, waktuMasuk: { gte: prevStart, lte: prevEnd } },
      }),
      prisma.aduan.count({
        where: {
          ...baseScopeWhere,
          status: StatusAduan.SELESAI,
          waktuMasuk: { gte: prevStart, lte: prevEnd },
        },
      }),
      prisma.chatAdminQueue.findMany({
        orderBy: { updatedAt: "desc" },
        take: 100,
      }),
      prisma.whatsAppLog.findMany({
        where: { createdAt: { gte: trendStart, lte: rangeEnd } },
        select: { direction: true, createdAt: true },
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
      prisma.crmMessage.findMany({
        include: { queue: { select: { nama: true, phone: true, aduanId: true } } },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      prisma.petugas.findMany({
        where: {
          aktif: true,
          ...(!user.canSeeAll && user.cabangId ? { cabangId: user.cabangId } : {}),
        },
        include: {
          cabang: { select: { id: true, kode: true, nama: true } },
          penugasan: {
            include: {
              aduan: {
                select: {
                  id: true,
                  status: true,
                  waktuMasuk: true,
                  waktuRespons: true,
                  waktuSelesai: true,
                  slaJam: true,
                },
              },
            },
          },
        },
        orderBy: { nama: "asc" },
        take: 50,
      }),
      prisma.cabang.findMany({ where: { aktif: true }, orderBy: { kode: "asc" } }),
      prisma.deviceToken.count().catch(() => 0),
      getMetaConfig(),
    ]);

    // Filter period-matched rows vs active backlog
    const periodAduan = allAduan.filter((a) => {
      const t = a.waktuMasuk.getTime();
      return t >= rangeStart.getTime() && t <= rangeEnd.getTime();
    });

    // Enrich with authoritative V12.13 SLA info (locked first response from statusLogs if waktuRespons missing)
    const enriched = allAduan.map((a) => {
      const firstRespLog = a.statusLogs.find(
        (l) =>
          l.statusBaru !== StatusAduan.BARU &&
          l.statusBaru !== StatusAduan.BATAL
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

    const periodEnriched = enriched.filter((a) => {
      const t = a.waktuMasuk.getTime();
      return t >= rangeStart.getTime() && t <= rangeEnd.getTime();
    });

    // Core counts & V11.10.5 metrics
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

    const channelCounts = {
      whatsapp: 0,
      mobileApp: 0,
      facebook: 0,
      instagram: 0,
      callCenter: 0,
      langsung: 0,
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

      // Workload breakdown (6 statuses matching Tessera + PDAM)
      if (isStatusAktif(a.status)) {
        if (a.penugasan.length === 0 && a.status !== StatusAduan.BARU) {
          workload.notAssigned++;
        } else if (a.status === StatusAduan.BARU && a.penugasan.length === 0) {
          workload.notAssigned++;
        }
        if (a.penugasan.length > 0 && a.status === StatusAduan.BARU) {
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

      // SLA evaluation
      if (a.sla.statusCode === "ACTIVE_LATE") lewatSlaCount++;
      if (a.sla.statusCode === "ACTIVE_NEAR") nearSlaCount++;
      if (a.sla.responded) {
        respondedTotal++;
        totalResponseHours += a.sla.responseHours;
        responseSamples++;
        if (a.sla.statusCode === "RESPONDED_ONTIME") respondedOnTime++;
      }

      // Channel distribution
      if (a.sumberAduan === SumberAduan.WHATSAPP) channelCounts.whatsapp++;
      else if (a.sumberAduan === SumberAduan.APLIKASI) channelCounts.mobileApp++;
      else if (a.sumberAduan === SumberAduan.FACEBOOK) channelCounts.facebook++;
      else if (a.sumberAduan === SumberAduan.INSTAGRAM) channelCounts.instagram++;
      else if (a.sumberAduan === SumberAduan.TELEPON) channelCounts.callCenter++;
      else channelCounts.langsung++;

      jenisMap.set(a.jenisGangguan, (jenisMap.get(a.jenisGangguan) || 0) + 1);
    }

    // Add CRM channel counts if queues exist without linked aduan
    const openChats = chatQueues.filter((q) => q.status === "OPEN" || q.status === "IN_PROGRESS");
    const waitingChats = chatQueues.filter((q) => q.status === "OPEN" && !q.lastAdminAt);
    const resolvedChats = chatQueues.filter((q) => q.status === "RESOLVED" || q.status === "DONE");

    for (const q of chatQueues) {
      if (q.channel === "FACEBOOK") channelCounts.facebook++;
      else if (q.channel === "INSTAGRAM") channelCounts.instagram++;
    }

    // Average Response Time & CSAT / SLA Score (real calculations)
    const avgResponseHours = responseSamples > 0 ? totalResponseHours / responseSamples : 0;
    const avgResponseText = responseSamples > 0 ? formatDurasi(avgResponseHours) : "-";
    const responsDinilai = respondedTotal + lewatSlaCount;
    const persenResponsTepatWaktu =
      responsDinilai > 0 ? Math.round((respondedOnTime / responsDinilai) * 100) : 100;

    // CSAT: average explicit ratings if available, else SLA satisfaction compliance
    const rated = periodEnriched.filter((a) => typeof a.rating === "number" && a.rating > 0);
    const csatPercent =
      rated.length > 0
        ? Math.round((rated.reduce((sum, a) => sum + (a.rating || 0), 0) / (rated.length * 5)) * 100)
        : persenResponsTepatWaktu;

    const totalConversations = periodEnriched.length + chatQueues.length;
    const openConversations = aduanAktifDitangani + openChats.length;
    const waitingForResponse = aduanBaruCount + waitingChats.length;
    const resolvedConversations = aduanSelesaiCount + resolvedChats.length;
    const resolutionRate =
      totalConversations > 0 ? Math.round((resolvedConversations / totalConversations) * 100) : 0;

    // Conversation Trends (real daily buckets for Incoming, Outgoing, Resolved)
    const trendBuckets: Array<{
      dateKey: string;
      label: string;
      incoming: number;
      outgoing: number;
      resolved: number;
    }> = [];
    const bucketIndex = new Map<string, number>();

    for (let i = 0; i < trendDays; i++) {
      const d = new Date(trendStart.getTime() + i * 86400000);
      const key = toDayKey(d);
      const label = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
      bucketIndex.set(key, i);
      trendBuckets.push({ dateKey: key, label, incoming: 0, outgoing: 0, resolved: 0 });
    }

    for (const a of enriched) {
      const inKey = toDayKey(a.waktuMasuk);
      const inIdx = bucketIndex.get(inKey);
      if (inIdx !== undefined) trendBuckets[inIdx].incoming++;

      if (a.waktuSelesai) {
        const resKey = toDayKey(a.waktuSelesai);
        const resIdx = bucketIndex.get(resKey);
        if (resIdx !== undefined) trendBuckets[resIdx].resolved++;
      }
      if (a.effectiveResponse) {
        const outKey = toDayKey(a.effectiveResponse);
        const outIdx = bucketIndex.get(outKey);
        if (outIdx !== undefined) trendBuckets[outIdx].outgoing++;
      }
    }

    for (const w of waLogsTrend) {
      const idx = bucketIndex.get(toDayKey(w.createdAt));
      if (idx === undefined) continue;
      if (w.direction === "INBOUND") trendBuckets[idx].incoming++;
      else trendBuckets[idx].outgoing++;
    }

    // 7-day mini sparklines from real buckets
    const last7 = trendBuckets.slice(-7);
    const sparklines = {
      total: last7.map((b) => b.incoming),
      resolved: last7.map((b) => b.resolved),
      outgoing: last7.map((b) => b.outgoing),
    };

    // Agent / Petugas Performance (real from PenugasanAduan; falls back to Cabang performance if no explicit assignments yet)
    let agentPerformance = activePetugas
      .map((p) => {
        const handled = p.penugasan.length;
        const resolved = p.penugasan.filter((x) => x.aduan.status === StatusAduan.SELESAI).length;
        const activeCount = p.penugasan.filter((x) => isStatusAktif(x.aduan.status)).length;
        const respTimes = p.penugasan
          .filter((x) => x.aduan.waktuRespons)
          .map(
            (x) =>
              Math.max(0, (x.aduan.waktuRespons!.getTime() - x.aduan.waktuMasuk.getTime()) / 3600000)
          );
        const avgResp =
          respTimes.length > 0 ? respTimes.reduce((s, v) => s + v, 0) / respTimes.length : 0;
        const rate = handled > 0 ? Math.round((resolved / handled) * 100) : 0;
        return {
          id: p.id,
          name: p.nama,
          role: p.role,
          cabang: p.cabang.nama.replace(/^Cabang\s+/i, ""),
          handled,
          resolved,
          activeCount,
          avgResponseHours: Math.round(avgResp * 10) / 10,
          avgResponseText: respTimes.length > 0 ? formatDurasi(avgResp) : "-",
          resolutionRate: rate,
        };
      })
      .sort((a, b) => b.resolutionRate - a.resolutionRate || b.handled - a.handled);

    // Branch Performance Ranking (authoritative ZZ_Final response SLA sort)
    const cabangRanking = allCabang
      .map((c) => {
        const rows = periodEnriched.filter((a) => a.cabangId === c.id);
        const total = rows.length;
        const aktif = rows.filter((a) => isStatusAktif(a.status)).length;
        const selesai = rows.filter((a) => a.status === StatusAduan.SELESAI).length;
        const responded = rows.filter((a) => a.sla.responded);
        const onTime = responded.filter((a) => a.sla.statusCode === "RESPONDED_ONTIME").length;
        const lateActive = rows.filter((a) => a.sla.statusCode === "ACTIVE_LATE").length;
        const denom = responded.length + lateActive;
        const onTimePercent = denom > 0 ? Math.round((onTime / denom) * 100) : total > 0 ? 100 : 0;
        const avgResp =
          responded.length > 0
            ? responded.reduce((s, r) => s + r.sla.responseHours, 0) / responded.length
            : 0;
        const resolutionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
        return {
          id: c.id,
          kode: c.kode,
          nama: c.nama.replace(/^Cabang\s+/i, ""),
          fullNama: c.nama,
          total,
          aktif,
          selesai,
          lewatSla: lateActive,
          onTimePercent,
          resolutionRate,
          avgResponseHours: Math.round(avgResp * 10) / 10,
          avgResponseText: responded.length > 0 ? formatDurasi(avgResp) : "-",
        };
      })
      .sort((a, b) => b.onTimePercent - a.onTimePercent || a.avgResponseHours - b.avgResponseHours || b.total - a.total);

    // If no petugas have explicit PenugasanAduan yet, populate chart with top active branches so chart shows real operational performance
    const topAgentChart =
      agentPerformance.some((p) => p.handled > 0)
        ? agentPerformance.filter((p) => p.handled > 0).slice(0, 6)
        : cabangRanking
            .filter((c) => c.total > 0)
            .slice(0, 6)
            .map((c) => ({
              id: c.id,
              name: c.nama,
              role: "Tim Cabang",
              cabang: c.nama,
              handled: c.total,
              resolved: c.selesai,
              activeCount: c.aktif,
              avgResponseHours: c.avgResponseHours,
              avgResponseText: c.avgResponseText,
              resolutionRate: c.resolutionRate || c.onTimePercent,
            }));

    // Recent Activity Feed (unified real events from StatusLog + Dokumentasi + CRM)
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
        description: log.keterangan || `Memperbarui tiket ${log.aduan.id} menjadi ${STATUS_LABELS[log.statusBaru]}`,
        meta: `${log.aduan.id} • ${log.aduan.cabang.nama.replace(/^Cabang\s+/i, "")}`,
        timestamp: log.waktu.toISOString(),
        tsMs: log.waktu.getTime(),
        category: log.source?.includes("PETUGAS") || log.source === "DASHBOARD_PENUGASAN" ? "petugas" : "aduan",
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

    for (const msg of recentCrmMessages) {
      activityItems.push({
        id: `crm-${msg.id}`,
        actor: msg.sender === "ADMIN" ? "Admin Layanan" : msg.queue.nama,
        description:
          msg.sender === "ADMIN"
            ? `Membalas percakapan ${msg.queue.nama}: "${msg.message.slice(0, 60)}"`
            : `Mengirim pesan WhatsApp: "${msg.message.slice(0, 60)}"`,
        meta: msg.queue.aduanId || msg.queue.phone,
        timestamp: msg.createdAt.toISOString(),
        tsMs: msg.createdAt.getTime(),
        category: "chat",
        badge: msg.sender === "ADMIN" ? "Balasan" : "Chat Masuk",
        badgeTone: msg.sender === "ADMIN" ? "blue" : "amber",
        aduanId: msg.queue.aduanId || undefined,
      });
    }

    activityItems.sort((a, b) => b.tsMs - a.tsMs);

    // Operational Tables (strictly disjoint fokus vs terbaru, matching V11.10.7)
    const mapRow = (a: (typeof enriched)[number]) => ({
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
    });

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

    const curMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const selesai = enriched
      .filter((a) => {
        if (a.status !== StatusAduan.SELESAI) return false;
        const done = a.waktuSelesai || a.updatedAt || a.waktuMasuk;
        if (selesaiPeriod === "bulan_lalu") {
          return done >= prevMonthStart && done < curMonthStart;
        }
        return done >= curMonthStart;
      })
      .sort((a, b) => (b.waktuSelesai?.getTime() || 0) - (a.waktuSelesai?.getTime() || 0))
      .slice(0, 100)
      .map(mapRow);

    // Upcoming Tasks for Right Information Panel
    const upcomingTasks = [
      ...fokus.slice(0, 4).map((f) => ({
        id: f.id,
        title: `${f.id} • ${f.namaPelanggan}`,
        subtitle: `${f.cabangNama.replace(/^Cabang\s+/i, "")} • ${f.sla.selisihText}`,
        type: f.sla.statusCode === "ACTIVE_LATE" ? ("sla_late" as const) : ("sla_near" as const),
        aduanId: f.id,
      })),
      ...activeAll
        .filter((a) => !fokusIds.has(a.id) && (a.prioritas === "DARURAT" || a.prioritas === "TINGGI"))
        .slice(0, 3)
        .map((a) => ({
          id: `prio-${a.id}`,
          title: `${a.id} • ${JENIS_GANGGUAN_LABELS[a.jenisGangguan]}`,
          subtitle: `${a.prioritas} • ${a.cabang.nama.replace(/^Cabang\s+/i, "")}`,
          type: "high_priority" as const,
          aduanId: a.id,
        })),
      ...waitingChats.slice(0, 2).map((q) => ({
        id: `chat-${q.id}`,
        title: `Chat: ${q.nama}`,
        subtitle: q.lastCustomerMessage?.slice(0, 45) || "Menunggu respons admin",
        type: "unanswered_chat" as const,
        aduanId: q.aduanId || undefined,
      })),
    ].slice(0, 6);

    const dominantDisturbances = Array.from(jenisMap.entries())
      .map(([jenis, count]) => ({
        jenis,
        label: JENIS_GANGGUAN_LABELS[jenis as keyof typeof JENIS_GANGGUAN_LABELS] || jenis,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const pulseSignature = `${allAduan.length}~${activeAll.length}~${aduanBaruCount}~${allAduan[0]?.id || "none"}`;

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
      },
      // New Omnichannel Dark SaaS Dashboard payload
      kpis: {
        totalConversations: {
          value: totalConversations,
          delta: calcPercentDelta(periodAduan.length, prevPeriodCount),
          sparkline: sparklines.total,
        },
        openConversations: {
          value: openConversations,
          delta: calcPercentDelta(openConversations, Math.max(1, prevPeriodCount - prevResolvedCount)),
        },
        waitingForResponse: {
          value: waitingForResponse,
          overdueCount: lewatSlaCount,
          nearSlaCount,
        },
        resolvedConversations: {
          value: resolvedConversations,
          delta: calcPercentDelta(aduanSelesaiCount, prevResolvedCount),
          resolutionRate,
          sparkline: sparklines.resolved,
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
        total:
          channelCounts.whatsapp +
          channelCounts.mobileApp +
          channelCounts.facebook +
          channelCounts.instagram +
          channelCounts.callCenter +
          channelCounts.langsung,
        channels: [
          { key: "whatsapp", label: "WhatsApp", count: channelCounts.whatsapp, color: "#22C55E" },
          { key: "mobileApp", label: "Mobile App", count: channelCounts.mobileApp, color: "#3B82F6" },
          { key: "facebook", label: "Facebook Messenger", count: channelCounts.facebook, color: "#6366F1" },
          { key: "instagram", label: "Instagram", count: channelCounts.instagram, color: "#F59E0B" },
        ],
        otherChannels: {
          callCenter: channelCounts.callCenter,
          langsung: channelCounts.langsung,
        },
      },
      agentPerformance: topAgentChart,
      recentActivity: activityItems.slice(0, 15),
      rightPanel: {
        systemStatus: [
          {
            key: "whatsapp",
            label: "WhatsApp Bot API",
            status: isKiriminConfigured() ? "online" : "standby",
            detail: isKiriminConfigured() ? "Kirimin.id aktif" : "Token belum diisi",
          },
          {
            key: "mobile",
            label: "Mobile App API",
            status: "online",
            detail: `V12.13 • ${deviceTokenCount} device`,
          },
          {
            key: "facebook",
            label: "Facebook Messenger",
            status: metaCfg.facebookConfigured ? "online" : "standby",
            detail: metaCfg.facebookConfigured
              ? `Page ${metaCfg.facebookPageId || "terhubung"}`
              : "Siap hubungkan Meta",
          },
          {
            key: "instagram",
            label: "Instagram DM",
            status: metaCfg.instagramConfigured ? "online" : "standby",
            detail: metaCfg.instagramConfigured
              ? `IG ${metaCfg.instagramAccountId || "terhubung"}`
              : "Siap hubungkan Meta",
          },
          {
            key: "realtime",
            label: "Live Sync & Push",
            status: "online",
            detail: isFcmConfigured() ? "Sync + FCM v1" : "Auto-sync 30s",
          },
        ],
        agentsOnline: activePetugas.slice(0, 6).map((p) => ({
          id: p.id,
          name: p.nama,
          role: p.role,
          cabang: p.cabang.nama.replace(/^Cabang\s+/i, ""),
          online: p.aktif,
          activeChats: p.penugasan.filter((x) => isStatusAktif(x.aduan.status)).length,
        })),
        upcomingTasks,
        quickInsights: {
          totalCustomersServed: uniqueCustomers.size,
          aduanToday: aduanHariIniCount,
          resolutionPercent: resolutionRate,
          slaOnTimePercent: persenResponsTepatWaktu,
        },
      },
      // Backward-compatible fields for TV Mode & existing widgets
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
        openCount: openChats.length,
        waitingCount: waitingChats.length,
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
