import { displayNoHp } from "@/lib/utils";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { StatusAduan, Role } from "@prisma/client";

export const dynamic = "force-dynamic";

const ELIGIBLE_ROLES: Role[] = [
  Role.ADMIN_PUSAT,
  Role.SUPER_ADMIN,
  Role.KEPALA_BAGIAN,
  Role.ADMIN_CABANG,
  Role.DIREKSI,
];

export async function GET() {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!ELIGIBLE_ROLES.includes(user.role)) {
      return NextResponse.json({ ok: true, items: [] });
    }

    const where: Record<string, unknown> = {
      status: StatusAduan.SELESAI,
    };

    if (user.role === Role.ADMIN_CABANG && user.cabangId) {
      where.cabangId = user.cabangId;
    }

    const items = await prisma.aduan.findMany({
      where,
      select: {
        id: true,
        namaPelanggan: true,
        noPelanggan: true,
        noHp: true,
        jenisGangguan: true,
        prioritas: true,
        wilayah: true,
        waktuMasuk: true,
        waktuSelesai: true,
        updatedAt: true,
        sumberAduan: true,
        keterangan: true,
        catatan: true,
        cabang: {
          select: { nama: true },
        },
        penugasan: {
          include: { petugas: { select: { nama: true } } },
        },
      },
      orderBy: [{ waktuSelesai: "desc" }, { updatedAt: "desc" }],
      take: 15,
    });

    const mapped = items.map((item) => ({
      id: item.id,
      namaPelanggan: item.namaPelanggan,
      noPelanggan: item.noPelanggan || "-",
      noHp: displayNoHp(item.noHp),
      jenisGangguan: item.jenisGangguan,
      prioritas: item.prioritas,
      cabangNama: item.cabang?.nama || "-",
      wilayah: item.wilayah,
      waktuMasuk: item.waktuMasuk.toISOString(),
      waktuSelesai: (item.waktuSelesai || item.updatedAt).toISOString(),
      sumberAduan: item.sumberAduan,
      keterangan: item.keterangan || "",
      petugasNama:
        item.penugasan.map((p) => p.petugas?.nama).filter(Boolean).join(", ") || "Tim Teknis",
    }));

    return NextResponse.json({ ok: true, items: mapped });
  } catch (err: unknown) {
    console.error("[aduan/selesai-terbaru] error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat aduan selesai." },
      { status: 500 }
    );
  }
}
