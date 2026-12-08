import { recordPhoneReply } from "@/lib/wa-phone-echo";
import { NextResponse, type NextRequest } from "next/server";
import { buildMobileCorsHeaders, isMobileApiAction, routeMobileApiRequest } from "@/lib/mobile-api";
import { processWhatsAppWebhook } from "@/lib/whatsapp-bot";
import crypto from "node:crypto";
import { verifyHashedToken } from "@/lib/crypto";
import { checkAndMarkDedup } from "@/lib/rate-limit";

function verifyKiriminSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const got = signature.replace(/^sha256=/i, "").toLowerCase();
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    const rawBody = await req.text();
    const webhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || "").trim();
    const signature = (req.headers.get("x-kirimin-id-signature") || "").trim();
    if (webhookSecret) {
      // Kirimin menandatangani raw body dengan HMAC-SHA256 (header X-Kirimin-ID-Signature).
      // Secret statis lewat header/query tetap diterima untuk pemasangan lama.
      const provided =
        req.headers.get("x-webhook-secret") ||
        req.headers.get("x-api-key") ||
        new URL(req.url).searchParams.get("secret") ||
        "";
      const authorized = signature
        ? verifyKiriminSignature(rawBody, signature, webhookSecret)
        : verifyHashedToken(provided, webhookSecret);
      if (!authorized) {
        return NextResponse.json({ ok: false, error: "Invalid webhook signature" }, { status: 401, headers });
      }
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody || "{}") as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400, headers });
    }

    // Kirimin mengulang pengiriman sampai 5x dengan X-Kirimin-ID-Delivery yang sama.
    const deliveryId = (req.headers.get("x-kirimin-id-delivery") || "").trim();
    if (deliveryId && (await checkAndMarkDedup(`WA_DELIVERY_${deliveryId}`, 86_400))) {
      return NextResponse.json({ ok: true, success: true, action: "WEBHOOK_DELIVERY_DUPLICATE_SKIP", skipped: true }, { status: 200, headers });
    }

    const kiriminEvent = (req.headers.get("x-kirimin-id-event") || "").trim().toLowerCase();
    if (kiriminEvent && kiriminEvent !== "message.received" && kiriminEvent !== "flow.response") {
      if (kiriminEvent === "message.sent") {
        const echo = await recordPhoneReply(body);
        return NextResponse.json({ ok: true, success: true, action: echo.action }, { status: 200, headers });
      }
      if (kiriminEvent === "message.failed") console.warn("[webhook/whatsapp] message.failed:", rawBody.slice(0, 500));
      return NextResponse.json({ ok: true, success: true, action: "WEBHOOK_EVENT_IGNORED", skipped: true }, { status: 200, headers });
    }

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
