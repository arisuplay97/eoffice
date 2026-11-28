import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders } from "@/lib/mobile-api";
import { saveBase64Image, saveUpload } from "@/lib/storage";
import { incrementRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const rl = await incrementRateLimit(`MOBILE_UPLOAD_${ip}`, 3600, 30);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, success: false, error: { code: "RATE_LIMITED", message: "Terlalu banyak upload foto." } },
        { status: 429, headers }
      );
    }

    const ct = req.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = (formData.get("file") || formData.get("foto") || formData.get("image")) as File | null;
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { ok: false, success: false, error: { code: "VALIDATION_ERROR", message: "Field file wajib diisi." } },
          { status: 400, headers }
        );
      }
      if (!file.type.startsWith("image/")) {
        return NextResponse.json(
          { ok: false, success: false, error: { code: "VALIDATION_ERROR", message: "Hanya file gambar (JPEG/PNG/WebP) yang diizinkan." } },
          { status: 400, headers }
        );
      }
      const saved = await saveUpload(file);
      return NextResponse.json({ ok: true, success: true, data: { url: saved.url, size: saved.ukuran }, url: saved.url }, { status: 201, headers });
    }

    const body = (await req.json()) as { base64?: string; image?: string; filename?: string };
    const b64 = body.base64 || body.image;
    if (!b64) {
      return NextResponse.json(
        { ok: false, success: false, error: { code: "VALIDATION_ERROR", message: "Data gambar wajib diisi." } },
        { status: 400, headers }
      );
    }
    const saved = await saveBase64Image(b64, body.filename || "mobile_upload.jpg");
    return NextResponse.json({ ok: true, success: true, data: { url: saved.url, size: saved.ukuran }, url: saved.url }, { status: 201, headers });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, success: false, error: { code: "VALIDATION_ERROR", message: err instanceof Error ? err.message : "Upload gagal." } },
      { status: 400, headers }
    );
  }
}
