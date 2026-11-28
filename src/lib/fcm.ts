import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normalizePhone, phoneLookupVariants } from "@/lib/phone";

/**
 * Firebase Cloud Messaging (FCM HTTP v1 API) Push Notification Service
 * Diporting dari 12_Mobile_API.gs V12.13 (notifyMobileAduanStatusChanged_)
 */

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function getFcmConfig() {
  const projectId = (process.env.FCM_PROJECT_ID || "").trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FCM_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  return {
    projectId,
    clientEmail,
    privateKey,
    configured: Boolean(projectId && clientEmail && privateKey),
  };
}

export function isFcmConfigured(): boolean {
  return getFcmConfig().configured;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getFcmAccessToken(): Promise<string | null> {
  const cfg = getFcmConfig();
  if (!cfg.configured) return null;

  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = base64UrlEncode(
      JSON.stringify({
        iss: cfg.clientEmail,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      })
    );
    const unsigned = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsigned);
    signer.end();
    const signature = base64UrlEncode(signer.sign(cfg.privateKey));
    const assertion = `${unsigned}.${signature}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;

    cachedAccessToken = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3500) * 1000,
    };
    return data.access_token;
  } catch (err) {
    console.warn("[fcm] token exchange failed:", err);
    return null;
  }
}

/**
 * Kirim push notification ke Tiara Mobile saat status aduan berubah.
 * Non-blocking: tidak pernah melempar error ke caller jika FCM belum disetel.
 */
export async function notifyMobileAduanStatusChanged(
  phone: string,
  aduanId: string,
  newStatusLabel: string
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const cfg = getFcmConfig();
    if (!cfg.configured) return { sent: false, reason: "FCM_NOT_CONFIGURED" };

    const v = phoneLookupVariants(phone);
    if (!v.normalized) return { sent: false, reason: "NO_PHONE" };

    const device = await prisma.deviceToken.findFirst({
      where: {
        OR: [{ phone: v.normalized }, { phone: v.localZero }, { phone: normalizePhone(phone) }],
      },
    });
    if (!device?.fcmToken) return { sent: false, reason: "NO_DEVICE_TOKEN" };

    const accessToken = await getFcmAccessToken();
    if (!accessToken) return { sent: false, reason: "TOKEN_FAILED" };

    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${cfg.projectId}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.fcmToken,
            notification: {
              title: `Aduan ${aduanId} diperbarui`,
              body: `Status terbaru: ${newStatusLabel}`,
            },
            data: {
              aduanId,
              status: newStatusLabel,
            },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );

    return { sent: res.ok, reason: res.ok ? undefined : `HTTP_${res.status}` };
  } catch (err) {
    console.warn("[fcm] push failed:", err);
    return { sent: false, reason: "EXCEPTION" };
  }
}

/**
 * Kirim push notification balasan chat Admin ke pengguna Tiara Mobile.
 */
export async function notifyMobileChatReply(
  phone: string,
  adminName: string,
  messagePreview: string
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const cfg = getFcmConfig();
    if (!cfg.configured) return { sent: false, reason: "FCM_NOT_CONFIGURED" };

    const cleanPhone = phone.replace(/^(mobile|app):/i, "").trim();
    const v = phoneLookupVariants(cleanPhone);
    if (!v.normalized) return { sent: false, reason: "NO_PHONE" };

    const device = await prisma.deviceToken.findFirst({
      where: {
        OR: [{ phone: v.normalized }, { phone: v.localZero }, { phone: normalizePhone(cleanPhone) }],
      },
    });
    if (!device?.fcmToken) return { sent: false, reason: "NO_DEVICE_TOKEN" };

    const accessToken = await getFcmAccessToken();
    if (!accessToken) return { sent: false, reason: "TOKEN_FAILED" };

    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${cfg.projectId}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.fcmToken,
            notification: {
              title: `Pesan Baru dari ${adminName || "Admin PDAM"}`,
              body: messagePreview.slice(0, 140),
            },
            data: {
              type: "CRM_CHAT_REPLY",
            },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );

    return { sent: res.ok, reason: res.ok ? undefined : `HTTP_${res.status}` };
  } catch (err) {
    console.warn("[fcm] chat reply push failed:", err);
    return { sent: false, reason: "EXCEPTION" };
  }
}
