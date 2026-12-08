import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { StatusAduan, type Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const AKTIF: StatusAduan[] = Object.values(StatusAduan).filter(
  (s) => s !== "SELESAI" && s !== "BATAL"
) as StatusAduan[];

function validCoord(lat: number | null, lng: number | null): boolean {
  return (
    lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
  );
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const cabangId = searchParams.get("cabangId");
    const status = searchParams.get("status") || "AKTIF";
    const hari = Math.min(365, Math.max(1, parseInt(searchParams.get("hari") || "30", 10) || 30));

    const where: Prisma.AduanWhereInput = {
      waktuMasuk: { gte: new Date(Date.now() - hari * 86_400_000) },
    };
    if (!user.canSeeAll && user.cabangId) where.cabangId = user.cabangId;
    else if (cabangId && cabangId !== "Semua") where.cabangId = cabangId;

    if (status === "AKTIF") where.status = { in: AKTIF };
    else if (status !== "Semua" && status in StatusAduan) where.status = status as StatusAduan;

    const rows = await prisma.aduan.findMany({
      where,
      select: {
        id: true,
        namaPelanggan: true,
        jenisGangguan: true,
        status: true,
        prioritas: true,
        wilayah: true,
        waktuMasuk: true,
        latitude: true,
        longitude: true,
        cabang: { select: { id: true, nama: true } },
      },
      orderBy: { waktuMasuk: "desc" },
      take: 2000,
    });

    const perCabang = new Map<string, { id: string; nama: string; total: number; bertitik: number }>();
    const items = rows.map((r) => {
      const bertitik = validCoord(r.latitude, r.longitude);
      const c = perCabang.get(r.cabang.id) || { id: r.cabang.id, nama: r.cabang.nama, total: 0, bertitik: 0 };
      c.total += 1;
      if (bertitik) c.bertitik += 1;
      perCabang.set(r.cabang.id, c);
      return {
        id: r.id,
        namaPelanggan: r.namaPelanggan,
        jenisGangguan: r.jenisGangguan,
        status: r.status,
        prioritas: r.prioritas,
        lokasi: r.wilayah || "",
        waktuMasuk: r.waktuMasuk,
        cabangNama: r.cabang.nama,
        lat: bertitik ? r.latitude : null,
        lng: bertitik ? r.longitude : null,
      };
    });

    return NextResponse.json({
      ok: true,
      items,
      perCabang: Array.from(perCabang.values()).sort((a, b) => b.total - a.total),
    });
  } catch (e) {
    console.error("[aduan/peta]", e);
    return NextResponse.json({ ok: false, error: "Gagal memuat peta aduan" }, { status: 500 });
  }
}
