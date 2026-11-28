import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, handleMobileGetPengumuman } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function GET(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  const res = await handleMobileGetPengumuman();
  return NextResponse.json({ ok: res.success, ...res }, { status: 200, headers });
}
