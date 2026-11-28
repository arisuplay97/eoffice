import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, handleMobileTrackAduan } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function GET(req: NextRequest, ctx: { params: { id: string } }) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  const res = await handleMobileTrackAduan({ id: ctx.params.id });
  const httpStatus = res.success
    ? 200
    : res.error?.code === "RATE_LIMITED"
    ? 429
    : res.error?.code === "NOT_FOUND"
    ? 404
    : 400;
  return NextResponse.json({ ok: res.success, ...res }, { status: httpStatus, headers });
}
