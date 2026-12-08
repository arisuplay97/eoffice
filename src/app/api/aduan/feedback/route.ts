import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

/** Feedback pelanggan dari link pantau. Khusus akun pusat. */
export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    if (!user.canSeeAll) {
      return NextResponse.json({ ok: false, error: "Feedback pelanggan khusus akun pusat." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const cabangId = searchParams.get("cabangId");
    const hari = Math.min(3650, Math.max(1, parseInt(searchParams.get("hari") || "30", 10) || 30));
    const bintang = parseInt(searchParams.get("bintang") || "0", 10);
    const hanyaKomentar = searchParams.get("komentar") === "1";

    const sejak = new Date(Date.now() - hari * 86_400_000);
    const cabangFilter: Prisma.AduanWhereInput =
      cabangId && cabangId !== "Semua" ? { cabangId } : {};
    const rated: Prisma.AduanWhereInput = { ...cabangFilter, rating: { not: null }, ratingAt: { gte: sejak } };
    const adaKomentar: Prisma.AduanWhereInput = { NOT: [{ ratingKomentar: null }, { ratingKomentar: "" }] };

    const [perBintang, denganKomentar, totalAduan, perCabangRaw, cabangList, rows] = await Promise.all([
      prisma.aduan.groupBy({ by: ["rating"], where: rated, _count: { _all: true } }),
      prisma.aduan.count({ where: { ...rated, ...adaKomentar } }),
      prisma.aduan.count({ where: { ...cabangFilter, waktuMasuk: { gte: sejak }, status: { not: "BATAL" } } }),
      prisma.aduan.groupBy({
        by: ["cabangId"],
        where: { rating: { not: null }, ratingAt: { gte: sejak } },
        _count: { _all: true },
        _avg: { rating: true },
      }),
      prisma.cabang.findMany({ select: { id: true, nama: true } }),
      prisma.aduan.findMany({
        where: {
          ...rated,
          ...(bintang >= 1 && bintang <= 5 ? { rating: bintang } : {}),
          ...(hanyaKomentar ? adaKomentar : {}),
        },
        select: {
          id: true,
          namaPelanggan: true,
          jenisGangguan: true,
          status: true,
          rating: true,
          ratingKomentar: true,
          ratingAt: true,
          cabang: { select: { nama: true } },
        },
        orderBy: { ratingAt: "desc" },
        take: 300,
      }),
    ]);

    const distribusi = [5, 4, 3, 2, 1].map((n) => ({
      bintang: n,
      jumlah: perBintang.find((g) => g.rating === n)?._count._all || 0,
    }));
    const total = distribusi.reduce((s, d) => s + d.jumlah, 0);
    const jumlahNilai = distribusi.reduce((s, d) => s + d.jumlah * d.bintang, 0);
    const puas = distribusi.filter((d) => d.bintang >= 4).reduce((s, d) => s + d.jumlah, 0);
    const kurang = distribusi.filter((d) => d.bintang <= 2).reduce((s, d) => s + d.jumlah, 0);
    const namaCabang = new Map(cabangList.map((c) => [c.id, c.nama]));

    return NextResponse.json({
      ok: true,
      ringkasan: {
        total,
        rataRata: total ? Math.round((jumlahNilai / total) * 100) / 100 : 0,
        distribusi,
        denganKomentar,
        tanpaKomentar: total - denganKomentar,
        puas,
        kurang,
        totalAduan,
      },
      perCabang: perCabangRaw
        .map((c) => ({
          id: c.cabangId,
          nama: namaCabang.get(c.cabangId) || "-",
          jumlah: c._count._all,
          rataRata: Math.round((c._avg.rating || 0) * 100) / 100,
        }))
        .sort((a, b) => b.jumlah - a.jumlah),
      items: rows.map((r) => ({
        id: r.id,
        namaPelanggan: r.namaPelanggan,
        jenisGangguan: r.jenisGangguan,
        status: r.status,
        cabangNama: r.cabang.nama,
        rating: r.rating,
        komentar: r.ratingKomentar || "",
        waktu: r.ratingAt ? r.ratingAt.toISOString() : null,
      })),
    });
  } catch (err) {
    console.error("[GET /api/aduan/feedback]", err);
    return NextResponse.json({ ok: false, error: "Gagal memuat feedback." }, { status: 500 });
  }
}
