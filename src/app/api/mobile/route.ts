import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, routeMobileApiRequest } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildMobileCorsHeaders(req.headers.get("origin")),
  });
}

/**
 * GET /api/mobile — Supports ?action=getCabangList, ?action=trackAduan&id=..., ?action=getPengumuman, ?wa_ping=1
 */
export async function GET(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  const { searchParams } = new URL(req.url);

  if (searchParams.get("wa_ping") === "1") {
    return NextResponse.json(
      { success: true, app: "SIAGA TIARA", module: "MOBILE_API_V12_13", time: new Date().toISOString() },
      { status: 200, headers }
    );
  }

  const action = searchParams.get("action") || (searchParams.get("track") ? "trackAduan" : "");
  if (!action) {
    return NextResponse.json(
      {
        success: true,
        service: "SIAGA TIARA Mobile API",
        version: "12.13",
        compatibleWith: "Apps Script 12_Mobile_API.gs",
        actions: ["getCabangList", "submitAduan", "trackAduan", "registerDevice", "getPengumuman", "getMeta", "cekTagihan"],
        restEndpoints: [
          "GET /api/mobile/cabang",
          "POST /api/mobile/aduan",
          "GET /api/mobile/aduan/[id]",
          "POST /api/mobile/device",
          "POST /api/mobile/upload",
          "GET /api/mobile/pengumuman",
          "GET /api/mobile/tagihan?noPelanggan=...",
        ],
      },
      { status: 200, headers }
    );
  }

  const payload: Record<string, unknown> = {};
  searchParams.forEach((v, k) => {
    if (k !== "action") payload[k] = v;
  });
  if (searchParams.get("track")) payload.id = searchParams.get("track");

  const result = await routeMobileApiRequest({ action, payload });
  return NextResponse.json(result, { status: 200, headers });
}

/**
 * POST /api/mobile — 100% Drop-In Compatible with Apps Script 12_Mobile_API.gs V12.13
 * Always returns HTTP 200 with { success: true/false, data | error: { code, message } }
 */
export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const result = await routeMobileApiRequest(body || {});
    return NextResponse.json(result, { status: 200, headers });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Body JSON tidak valid." },
      },
      { status: 200, headers }
    );
  }
}
