import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, isMobileApiAction, routeMobileApiRequest } from "@/lib/mobile-api";
import { processWhatsAppWebhook } from "@/lib/whatsapp-bot";
import { verifyHashedToken } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

/**
 * GET /api/webhook/whatsapp — Healthcheck & ?wa_ping=1 compatibility
 */
export async function GET(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  const { searchParams } = new URL(req.url);
  if (searchParams.get("wa_ping") === "1") {
    return NextResponse.json(
      { success: true, app: "SIAGA TIARA", module: "WHATSAPP_BOT_V12_13", time: new Date().toISOString() },
      { status: 200, headers }
    );
  }
  return NextResponse.json(
    {
      ok: true,
      success: true,
      service: "SIAGA TIARA WhatsApp Bot & Kirimin.id Webhook",
      provider: process.env.WHATSAPP_PROVIDER || "KIRIMIN_ID",
      configured: Boolean(process.env.WHATSAPP_API_TOKEN),
      version: "12.13",
      time: new Date().toISOString(),
    },
    { status: 200, headers }
  );
}

/**
 * POST /api/webhook/whatsapp — Kirimin.id Inbound Webhook + GAS Mobile API Action Router
 * Jika Tiara Mobile & Kirimin.id diarahkan ke 1 URL yang sama seperti Apps Script doPost(),
 * keduanya akan terdeteksi & diarahkan otomatis.
 */
export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const webhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || "").trim();
    if (webhookSecret) {
      const provided =
        req.headers.get("x-webhook-secret") ||
        req.headers.get("x-api-key") ||
        new URL(req.url).searchParams.get("secret") ||
        "";
      if (!verifyHashedToken(provided, webhookSecret)) {
        return NextResponse.json({ ok: false, error: "Invalid webhook secret" }, { status: 401, headers });
      }
    }

    const body = (await req.json()) as Record<string, unknown>;

    // Drop-in Apps Script doPost() compatibility: route Mobile API actions automatically
    if (isMobileApiAction(body?.action)) {
      const mobileRes = await routeMobileApiRequest(body);
      return NextResponse.json(mobileRes, { status: 200, headers });
    }

    const result = await processWhatsAppWebhook(body || {});
    return NextResponse.json({ success: result.ok, ...result }, { status: 200, headers });
  } catch (err: unknown) {
    console.error("[webhook/whatsapp] error:", err);
    return NextResponse.json(
      {
        ok: false,
        success: false,
        error: err instanceof Error ? err.message : "Webhook processing error",
      },
      { status: 200, headers }
    );
  }
}
