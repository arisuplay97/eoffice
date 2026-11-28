import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, handleMobileRegisterDevice } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const payload =
      body.payload && typeof body.payload === "object"
        ? (body.payload as Record<string, unknown>)
        : body;
    const res = await handleMobileRegisterDevice(payload);
    return NextResponse.json({ ok: res.success, ...res }, { status: res.success ? 200 : 400, headers });
  } catch {
    return NextResponse.json(
      { ok: false, success: false, error: { code: "VALIDATION_ERROR", message: "Body JSON tidak valid." } },
      { status: 400, headers }
    );
  }
}
