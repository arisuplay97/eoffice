import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, handleMobileCekTagihan } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

export async function GET(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  const { searchParams } = new URL(req.url);
  const noPelanggan = searchParams.get("noPelanggan") || searchParams.get("nosamw") || "";
  const res = await handleMobileCekTagihan({ noPelanggan });
  return NextResponse.json({ ok: res.success, ...res }, { status: res.success ? 200 : 400, headers });
}
