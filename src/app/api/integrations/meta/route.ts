import { NextResponse, type NextRequest } from "next/server";
import { getSession, canManageIntegrations } from "@/lib/auth";
import {
  connectMetaPage,
  getMetaConfig,
  getPendingMetaPages,
  savePendingMetaPages,
  saveMetaConfig,
  sendMetaMessage,
  testMetaConnection,
} from "@/lib/meta-omnichannel";
import { generateSecureToken } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { getAllRuntimeSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

function maskSecret(val: string) {
  if (!val) return "";
  if (val.length <= 8) return "••••••••";
  return `${val.slice(0, 4)}••••••${val.slice(-4)}`;
}

export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!canManageIntegrations(user.role)) {
    return NextResponse.json(
      { ok: false, error: "Integrasi API khusus Administrator Pusat." },
      { status: 403 }
    );
  }

  const [cfg, pending, rt, fbCount, igCount] = await Promise.all([
    getMetaConfig(),
    getPendingMetaPages(),
    getAllRuntimeSettings(),
    prisma.chatAdminQueue.count({ where: { channel: "FACEBOOK" } }).catch(() => 0),
    prisma.chatAdminQueue.count({ where: { channel: "INSTAGRAM" } }).catch(() => 0),
  ]);

  // NEVER return raw tokens or verify tokens to the frontend!
  return NextResponse.json({
    ok: true,
    config: {
      hasVerifyToken: cfg.hasVerifyToken,
      hasAppSecret: Boolean(cfg.appSecret),
      appId: (rt.META_APP_ID || process.env.META_APP_ID || "").trim(),
      encryptionMode: "AES-256-GCM + SHA-256",
      facebookPageId: cfg.facebookPageId,
      facebookTokenPreview: maskSecret(cfg.facebookPageToken),
      facebookConfigured: cfg.facebookConfigured,
      instagramAccountId: cfg.instagramAccountId,
      instagramTokenPreview: maskSecret(cfg.instagramAccessToken),
      instagramConfigured: cfg.instagramConfigured,
      autoReplyEnabled: cfg.autoReplyEnabled,
    },
    pendingPages: pending.map((p) => ({
      id: p.id,
      name: p.name,
      instagramUsername: p.instagramUsername,
      hasInstagram: Boolean(p.instagramId),
    })),
    stats: {
      facebookThreads: fbCount,
      instagramThreads: igCount,
    },
  });
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || !canManageIntegrations(user.role)) {
    return NextResponse.json(
      { ok: false, error: "Hanya Administrator Pusat yang dapat mengelola integrasi Meta." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "generate_verify_token") {
      // Generate cryptographically secure verify token, store ONLY its SHA-256 hash in DB, return once for copy
      const plainToken = `st_meta_${generateSecureToken(20)}`;
      await saveMetaConfig({ verifyToken: plainToken });
      return NextResponse.json({
        ok: true,
        generatedVerifyToken: plainToken,
        message: "Verify token baru dibuat & disimpan sebagai hash SHA-256. Salin sekarang (tidak akan ditampilkan lagi).",
      });
    }

    if (action === "save_meta_config") {
      await saveMetaConfig({
        verifyToken: typeof body.verifyToken === "string" && body.verifyToken.trim() ? body.verifyToken : undefined,
        appId: typeof body.appId === "string" && body.appId.trim() ? body.appId : undefined,
        appSecret: typeof body.appSecret === "string" && body.appSecret.trim() ? body.appSecret : undefined,
        facebookPageId: typeof body.facebookPageId === "string" ? body.facebookPageId : undefined,
        facebookPageToken:
          typeof body.facebookPageToken === "string" && body.facebookPageToken.trim()
            ? body.facebookPageToken
            : undefined,
        instagramAccountId:
          typeof body.instagramAccountId === "string" ? body.instagramAccountId : undefined,
        instagramAccessToken:
          typeof body.instagramAccessToken === "string" && body.instagramAccessToken.trim()
            ? body.instagramAccessToken
            : undefined,
        autoReplyEnabled:
          body.autoReplyEnabled !== undefined ? Boolean(body.autoReplyEnabled) : undefined,
      });
      return NextResponse.json({
        ok: true,
        message: "Konfigurasi Meta Facebook Messenger & Instagram DM berhasil disimpan.",
      });
    }

    if (action === "select_page") {
      const pending = await getPendingMetaPages();
      const page = pending.find((p) => p.id === String(body.pageId || ""));
      if (!page) {
        return NextResponse.json(
          { ok: false, error: "Pilihan halaman sudah kedaluwarsa. Ulangi Login dengan Facebook." },
          { status: 400 }
        );
      }
      const message = await connectMetaPage(page);
      await savePendingMetaPages([]);
      return NextResponse.json({ ok: true, message });
    }

    if (action === "cancel_select_page") {
      await savePendingMetaPages([]);
      return NextResponse.json({ ok: true, message: "Pemilihan halaman dibatalkan." });
    }

    if (action === "test_facebook") {
      const res = await testMetaConnection("facebook");
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    if (action === "test_instagram") {
      const res = await testMetaConnection("instagram");
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    if (action === "send_reply") {
      const channel = String(body.channel || "FACEBOOK").toUpperCase() === "INSTAGRAM" ? "INSTAGRAM" : "FACEBOOK";
      const recipientId = String(body.recipientId || "");
      const text = String(body.text || "").trim();
      if (!recipientId || !text) {
        return NextResponse.json({ ok: false, error: "recipientId dan text wajib diisi." }, { status: 400 });
      }
      const res = await sendMetaMessage({ channel, recipientId, text });
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    return NextResponse.json({ ok: false, error: "Action tidak dikenali." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses integrasi Meta." },
      { status: 500 }
    );
  }
}
