import { NextResponse, type NextRequest } from "next/server";
import { getSession, canReassignBranch } from "@/lib/auth";
import { AduanDomainError, alihkanCabangAduan } from "@/lib/aduan-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user || !canReassignBranch(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Hanya Administrator Pusat yang berhak mengalihkan cabang." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      targetCabangId?: string;
      targetCabang?: string;
      alasan?: string;
    };
    const targetInput = String(body.targetCabangId || body.targetCabang || "").trim();

    if (!targetInput) {
      return NextResponse.json({ ok: false, error: "Cabang tujuan wajib dipilih." }, { status: 400 });
    }

    const res = await alihkanCabangAduan({
      aduanId: params.id,
      targetCabangInput: targetInput,
      alasan: body.alasan || "Penyesuaian wilayah pelayanan",
      actorNama: user.nama,
      actorUserId: user.id,
    });

    return NextResponse.json({
      ok: true,
      oldAduanId: res.oldAduanId,
      newAduan: res.newAduan,
      message: `Aduan berhasil dialihkan ke ${res.newAduan.cabang.nama} dengan ID baru ${res.newAduan.id}.`,
    });
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus });
    }
    console.error("[api/aduan/[id]/alihkan] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal mengalihkan cabang." },
      { status: 500 }
    );
  }
}
