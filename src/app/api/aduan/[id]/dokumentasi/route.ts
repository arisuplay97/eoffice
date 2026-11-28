import { NextResponse, type NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { getSession } from "@/lib/auth";
import {
  AduanDomainError,
  rejectAduanDocumentation,
  uploadAduanDocumentation,
} from "@/lib/aduan-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/aduan/[id]/dokumentasi
 * Mendukung multipart/form-data (file + tipeFoto + caption) ATAU JSON ({ base64 / fotoUrl, tipeFoto, caption })
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const ct = req.headers.get("content-type") || "";
    let tipeFoto = "FOTO_PROSES";
    let caption = "";
    let file: File | null = null;
    let base64DataUrl: string | null = null;
    let remoteUrl: string | null = null;

    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      tipeFoto = String(fd.get("tipeFoto") || "FOTO_PROSES");
      caption = String(fd.get("caption") || "");
      const f = fd.get("file") || fd.get("foto");
      if (f instanceof File && f.size > 0) file = f;
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      tipeFoto = String(body.tipeFoto || "FOTO_PROSES");
      caption = String(body.caption || "");
      if (typeof body.base64 === "string" && body.base64.trim()) {
        base64DataUrl = body.base64.trim();
      } else if (typeof body.fotoUrl === "string" && body.fotoUrl.trim()) {
        if (body.fotoUrl.startsWith("data:image/")) base64DataUrl = body.fotoUrl.trim();
        else remoteUrl = body.fotoUrl.trim();
      }
    }

    const res = await uploadAduanDocumentation({
      aduanId: params.id,
      tipeFoto,
      file,
      base64DataUrl,
      remoteUrl,
      caption,
      actorNama: user.nama,
      actorUserId: user.id,
      source: "DASHBOARD_UPLOAD",
      lockedCabangId: !user.canSeeAll ? user.cabangId : null,
    });

    return NextResponse.json({ ok: true, ...res }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal mengunggah dokumentasi." },
      { status: 400 }
    );
  }
}

/**
 * DELETE /api/aduan/[id]/dokumentasi?dokumentasiId=...
 * Tolak foto (Admin Pusat / Super Admin / Direksi) + rollback status otomatis
 */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const canReject =
      user.canSeeAll ||
      user.role === Role.ADMIN_PUSAT ||
      user.role === Role.SUPER_ADMIN ||
      user.role === Role.DIREKSI;

    if (!canReject) {
      return NextResponse.json(
        { ok: false, error: "Hanya Admin Pusat atau Direksi yang dapat menolak dokumentasi." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const dokumentasiId = searchParams.get("dokumentasiId") || "";
    const alasan = searchParams.get("alasan") || "";

    if (!dokumentasiId) {
      return NextResponse.json({ ok: false, error: "dokumentasiId wajib diisi." }, { status: 400 });
    }

    const res = await rejectAduanDocumentation({
      aduanId: params.id,
      dokumentasiId,
      alasan,
      actorNama: user.nama,
      actorUserId: user.id,
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal menolak dokumentasi." },
      { status: 500 }
    );
  }
}
