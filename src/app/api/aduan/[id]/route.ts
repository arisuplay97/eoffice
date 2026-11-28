import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { buildAduanValidationInfo } from "@/lib/aduan-service";
import { phoneLookupVariants } from "@/lib/phone";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const aduan = await prisma.aduan.findUnique({
      where: { id: params.id },
      include: {
        cabang: true,
        statusLogs: {
          orderBy: { waktu: "desc" },
          include: { user: { select: { nama: true, role: true } } },
        },
        dokumentasi: {
          where: { isValid: true },
          orderBy: { createdAt: "desc" },
        },
        penugasan: {
          include: { petugas: { select: { id: true, nama: true, noHp: true, role: true } } },
          orderBy: { assignedAt: "desc" },
        },
      },
    });

    if (!aduan) {
      return NextResponse.json({ ok: false, error: "Aduan tidak ditemukan" }, { status: 404 });
    }
    if (!user.canSeeAll && user.cabangId && aduan.cabangId !== user.cabangId) {
      return NextResponse.json({ ok: false, error: "Akses ditolak" }, { status: 403 });
    }

    // Fetch available active Petugas for this branch + WhatsApp logs for customer phone
    const v = phoneLookupVariants(aduan.noHp);
    const [availablePetugas, whatsAppLogs] = await Promise.all([
      prisma.petugas.findMany({
        where: { cabangId: aduan.cabangId, aktif: true },
        orderBy: { nama: "asc" },
        select: { id: true, nama: true, noHp: true, role: true },
      }),
      v.normalized
        ? prisma.whatsAppLog.findMany({
            where: {
              OR: [
                { phone: v.normalized },
                { phone: v.localZero },
                ...(v.last8.length >= 8 ? [{ phone: { endsWith: v.last8 } }] : []),
                { content: { contains: aduan.id } },
              ],
            },
            orderBy: { createdAt: "desc" },
            take: 25,
          })
        : Promise.resolve([]),
    ]);

    const validation = buildAduanValidationInfo(aduan);

    return NextResponse.json({
      ok: true,
      aduan: {
        ...aduan,
        sla: validation.sla,
        validation: { valid: validation.valid, issues: validation.issues },
        availablePetugas,
        whatsAppLogs,
      },
    });
  } catch (err: unknown) {
    console.error("[api/aduan/[id]] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat detail aduan" },
      { status: 500 }
    );
  }
}
