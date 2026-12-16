import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { AduanDomainError, updateAduanStatus } from "@/lib/aduan-service";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as Record<string, unknown>;

    const result = await updateAduanStatus({
      aduanId: params.id,
      status: body.status ? String(body.status) : undefined,
      prioritas: body.prioritas ? String(body.prioritas) : undefined,
      unit: body.unit ? String(body.unit) : undefined,
      noHp: body.noHp ? String(body.noHp) : undefined,
      catatan: body.catatan !== undefined ? String(body.catatan ?? "") : undefined,
      fotoUrl: body.fotoUrl ? String(body.fotoUrl) : undefined,
      tipeFoto: body.tipeFoto ? String(body.tipeFoto) : undefined,
      petugasId: body.petugasId ? String(body.petugasId) : undefined,
      petugasIds: Array.isArray(body.petugasIds) ? (body.petugasIds as string[]) : undefined,
      actorNama: user.nama,
      actorUserId: user.id,
      source: "DASHBOARD_WEB",
      enforceMandatoryPhoto: body.enforceMandatoryPhoto === true,
      lockedCabangId: !user.canSeeAll ? user.cabangId : null,
      requireHoldReason: true,
    });

    return NextResponse.json({
      ok: true,
      aduan: result.aduan,
      statusChanged: result.statusChanged,
      notifResult: result.notifResult,
    });
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus });
    }
    console.error("[api/aduan/[id]/status] PATCH error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memperbarui status aduan." },
      { status: 500 }
    );
  }
}
