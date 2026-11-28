import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, handleMobileSubmitAduan } from "@/lib/mobile-api";
import { saveUpload } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const ct = req.headers.get("content-type") || "";
    const payload: Record<string, unknown> = {};

    if (ct.includes("multipart/form-data")) {
      const formData = await req.formData();
      const uploadedUrls: string[] = [];
      for (const [k, v] of formData.entries()) {
        if (v instanceof File && v.size > 0) {
          const saved = await saveUpload(v);
          uploadedUrls.push(saved.url);
        } else if (typeof v === "string") {
          payload[k] = v;
        }
      }
      if (uploadedUrls.length > 0) {
        payload.dokumentasi = uploadedUrls;
      }
    } else {
      const json = (await req.json()) as Record<string, unknown>;
      Object.assign(payload, json.payload && typeof json.payload === "object" ? json.payload : json);
    }

    const res = await handleMobileSubmitAduan(payload);
    const httpStatus = res.success
      ? 201
      : res.error?.code === "RATE_LIMITED"
      ? 429
      : res.error?.code === "ACTIVE_LIMIT_REACHED"
      ? 409
      : res.error?.code === "OUTSIDE_BUSINESS_HOURS"
      ? 403
      : 400;

    return NextResponse.json({ ok: res.success, ...res }, { status: httpStatus, headers });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        error: {
          code: "SERVER_ERROR",
          message: err instanceof Error ? err.message : "Gagal memproses pengajuan aduan.",
        },
      },
      { status: 500, headers }
    );
  }
}
