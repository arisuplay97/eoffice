import { buildTrackingUrl, trackingKey } from "@/lib/tracking";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isAdminRole } from "@/lib/auth";
import { deleteStored } from "@/lib/storage";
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
                { content: { contains: aduan.id } },
              ],
            },
            orderBy: { createdAt: "desc" },
            take: 25,
          })
        : Promise.resolve([]),
    ]);

    const validation = buildAduanValidationInfo(aduan);

    // Link pantau yang sama dengan yang diterima pelanggan; relatif bila alamat aplikasi belum diatur.
    let trackingUrl = buildTrackingUrl(aduan.id);
    if (!trackingUrl) {
      try {
        trackingUrl = `/lacak/${encodeURIComponent(aduan.id)}?k=${trackingKey(aduan.id)}`;
      } catch {
        trackingUrl = "";
      }
    }

    return NextResponse.json({
      ok: true,
      aduan: {
        ...aduan,
        trackingUrl,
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

/**
 * Hapus aduan secara permanen (khusus Admin Pusat). Riwayat status, penugasan,
 * dan dokumentasi ikut terhapus; tidak ada pesan yang dikirim ke pelanggan.
 */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Hanya Administrator Pusat yang berhak menghapus aduan." },
        { status: 403 }
      );
    }

    const aduan = await prisma.aduan.findUnique({
      where: { id: params.id },
      select: { id: true, dokumentasi: { select: { fotoUrl: true } } },
    });
    if (!aduan) {
      return NextResponse.json({ ok: false, error: "Aduan tidak ditemukan" }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.chatAdminQueue.updateMany({ where: { aduanId: aduan.id }, data: { aduanId: null } }),
      prisma.aduan.delete({ where: { id: aduan.id } }),
    ]);
    console.info(`[aduan] ${aduan.id} dihapus oleh ${user.nama} (${user.id})`);

    await Promise.all(
      aduan.dokumentasi.map((d) => {
        const url = String(d.fotoUrl || "");
        const local = url.match(/^\/uploads\/([\w.-]+)$/);
        if (/^https?:\/\/[^/]*blob\.vercel-storage\.com\//.test(url)) return deleteStored(url, "");
        if (local) return deleteStored(url, local[1]);
        return null;
      })
    );

    return NextResponse.json({ ok: true, message: `Aduan ${aduan.id} telah dihapus.` });
  } catch (error) {
    console.error("[aduan delete]", error);
    return NextResponse.json({ ok: false, error: "Gagal menghapus aduan." }, { status: 500 });
  }
}
