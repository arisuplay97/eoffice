import { NextResponse, type NextRequest } from "next/server";
import {
  getMetaConfig,
  processMetaWebhook,
  verifyMetaSignature,
  verifyMetaWebhookChallengeToken,
} from "@/lib/meta-omnichannel";

export const dynamic = "force-dynamic";

/**
 * GET /api/webhook/meta — Official Meta App Webhook Verification Handshake
 * Verifies hub.verify_token against SHA-256 hash using timingSafeEqual (fail-closed)
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && challenge) {
    const valid = await verifyMetaWebhookChallengeToken(token);
    if (valid) {
      return new NextResponse(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }
    return new NextResponse("Forbidden: verify_token invalid or not configured", { status: 403 });
  }

  const cfg = await getMetaConfig();
  return NextResponse.json({
    ok: true,
    service: "SIAGA TIARA Meta Omnichannel Webhook (Facebook Messenger & Instagram DM)",
    facebookConfigured: cfg.facebookConfigured,
    instagramConfigured: cfg.instagramConfigured,
    graphVersion: "v21.0",
  });
}

/**
 * POST /api/webhook/meta — Inbound Facebook Messenger & Instagram DM Events
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const cfg = await getMetaConfig();
    const sig = req.headers.get("x-hub-signature-256");

    // Tanpa App Secret, keaslian pesan tidak bisa dibuktikan: ditolak di production.
    if (!cfg.appSecret) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { ok: false, error: "Meta App Secret belum diisi; webhook ditolak." },
          { status: 401 }
        );
      }
    } else if (!verifyMetaSignature(rawBody, sig, cfg.appSecret)) {
      return NextResponse.json({ ok: false, error: "Invalid X-Hub-Signature-256" }, { status: 401 });
    }

    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    const result = await processMetaWebhook(body);
    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    console.error("[webhook/meta] error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Meta webhook error" },
      { status: 200 }
    );
  }
}
