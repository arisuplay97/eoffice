import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { StatusAduan } from "@prisma/client";
import { AduanDomainError, createAduan } from "@/lib/aduan-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const cabangId = searchParams.get("cabangId");
    const status = searchParams.get("status");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));

    const where: Record<string, unknown> = {};
    if (!user.canSeeAll && user.cabangId) {
      where.cabangId = user.cabangId;
    } else if (cabangId && cabangId !== "Semua") {
      where.cabangId = cabangId;
    }

    if (status && status !== "Semua" && status in StatusAduan) {
      where.status = status as StatusAduan;
    }

    if (q) {
      where.OR = [
        { id: { contains: q, mode: "insensitive" } },
        { namaPelanggan: { contains: q, mode: "insensitive" } },
        { noPelanggan: { contains: q, mode: "insensitive" } },
        { noHp: { contains: q, mode: "insensitive" } },
        { wilayah: { contains: q, mode: "insensitive" } },
        { keterangan: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.aduan.count({ where }),
      prisma.aduan.findMany({
        where,
        include: {
          cabang: { select: { id: true, kode: true, nama: true } },
          penugasan: { include: { petugas: { select: { id: true, nama: true } } } },
          _count: { select: { dokumentasi: true, statusLogs: true } },
        },
        orderBy: { waktuMasuk: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err: unknown) {
    console.error("[api/aduan] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat aduan." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/aduan — Input Aduan Manual dari Dashboard (V12.13)
 * Memakai unified createAduan() dengan auto-priority, auto-unit, locked branch untuk cabang,
 * notifikasi WA petugas + notifikasi WA pelanggan (jika 24h window aktif).
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as Record<string, unknown>;
    const keterangan = String(body.keterangan || "").trim();
    const namaPelanggan = String(body.namaPelanggan || "").trim();

    if (!namaPelanggan || keterangan.length < 5) {
      return NextResponse.json(
        { ok: false, error: "Nama pelanggan dan keterangan gangguan (minimal 5 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    // Sumber Instagram/Facebook: isian kontak boleh berisi ID chat (angka di Chat Pelanggan).
    const sumber = String(body.sumberAduan || "").toUpperCase();
    let noHp = body.noHp ? String(body.noHp).trim() : "-";
    if (sumber === "INSTAGRAM" || sumber === "FACEBOOK") {
      const prefix = sumber === "INSTAGRAM" ? "ig" : "fb";
      const metaId = noHp.replace(/^(fb|ig):/i, "").trim();
      if (/^\d{6,30}$/.test(metaId)) {
        const key = `${prefix}:${metaId}`;
        const queue = await prisma.chatAdminQueue.findUnique({ where: { phone: key }, select: { id: true } });
        if (queue) noHp = key;
        else if (/^(fb|ig):/i.test(noHp)) noHp = metaId;
      }
    } else if (/^(fb|ig):/i.test(noHp)) {
      noHp = noHp.replace(/^(fb|ig):/i, "");
    }

    const result = await createAduan({
      cabangId: body.cabangId ? String(body.cabangId) : undefined,
      cabang: body.cabang ? String(body.cabang) : undefined,
      wilayah: body.wilayah ? String(body.wilayah) : undefined,
      desa: body.desa ? String(body.desa) : undefined,
      noPelanggan: body.noPelanggan ? String(body.noPelanggan) : "-",
      namaPelanggan,
      noHp,
      jenisGangguan: body.jenisGangguan ? String(body.jenisGangguan) : "LAINNYA",
      prioritas: body.prioritas ? String(body.prioritas) : "OTOMATIS",
      unit: body.unit ? String(body.unit) : undefined,
      sumberAduan: body.sumberAduan ? String(body.sumberAduan) : "LANGSUNG",
      keterangan,
      lokasiDetail: body.lokasiDetail ? String(body.lokasiDetail) : undefined,
      latitude: body.latitude as number | string | undefined,
      longitude: body.longitude as number | string | undefined,
      linkMaps: body.linkMaps ? String(body.linkMaps) : undefined,
      source: "DASHBOARD_MANUAL",
      actorNama: user.nama,
      actorUserId: user.id,
      lockedCabangId: !user.canSeeAll ? user.cabangId : null,
      enforceBusinessHours: false,
      enforceActiveLimit: false,
      strictNoPelanggan: false,
    });

    return NextResponse.json(
      {
        ok: true,
        aduan: result.aduan,
        petugasNotif: result.petugasNotif,
        notifikasiPelangganStatus: result.customerNotifStatus,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus });
    }
    console.error("[api/aduan] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal membuat aduan." },
      { status: 500 }
    );
  }
}
