import { prisma } from "@/lib/prisma";
import { normalizePhone, phoneLookupVariants } from "@/lib/phone";
import { getRuntimeSettingNumber } from "@/lib/settings";
import { markOwnWaContent, markOwnWaMessageId } from "@/lib/wa-phone-echo";

/**
 * Kirimin.id WhatsApp Outbound Gateway Client
 * Diporting dari SIAGA TIARA V12.13 (04_WhatsApp_Core_ChatAdmin_Billing.gs, 08_Admin_Petugas_Notifikasi.gs, 09_WhatsApp_Webhook_Kirimin_Tracking.gs)
 */

export interface KiriminSendResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  httpStatus?: number;
  raw?: unknown;
}

export interface InteractiveListSection {
  title: string;
  rows: Array<{ id: string; title: string; description?: string }>;
}

export interface ReplyButton {
  id: string;
  title: string;
}

function getKiriminConfig() {
  const endpoint =
    process.env.WHATSAPP_API_ENDPOINT || "https://apiapp.kirimin.id/api/v1/public/messages/send";
  const token = (process.env.WHATSAPP_API_TOKEN || "").trim();
  const deviceId = (process.env.WHATSAPP_DEVICE_ID || "").trim();
  const replyMode = (process.env.WHATSAPP_REPLY_MODE || "AUTO").trim().toUpperCase();
  return { endpoint, token, deviceId, replyMode, configured: Boolean(token) };
}

export function isKiriminConfigured(): boolean {
  return getKiriminConfig().configured;
}

export function isKiriminAcceptedResponse(httpStatus: number, json: unknown): boolean {
  if (httpStatus < 200 || httpStatus >= 300) return false;
  if (!json || typeof json !== "object") return true;
  const obj = json as Record<string, unknown>;
  if (obj.success === false || obj.ok === false) return false;
  const statusVal = String(obj.status ?? "").toLowerCase().trim();
  if (["false", "error", "failed", "failure", "rejected"].includes(statusVal)) return false;
  if (obj.error || obj.errors) return false;
  return true;
}

async function logWaOutbound(
  phone: string,
  messageType: string,
  content: string,
  status: string
) {
  try {
    await prisma.whatsAppLog.create({
      data: {
        phone: normalizePhone(phone) || phone || "-",
        direction: "OUTBOUND",
        messageType,
        content: content.slice(0, 4000),
        status,
      },
    });
  } catch (err) {
    console.warn("[kirimin] failed to write WhatsAppLog:", err);
  }
}

async function postKirimin(payload: Record<string, unknown>): Promise<KiriminSendResult> {
  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  try {
    await markOwnWaContent(payload.content);
    const res = await fetch(cfg.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });

    let json: unknown = null;
    const text = await res.text();
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { rawText: text };
    }

    const accepted = isKiriminAcceptedResponse(res.status, json);
    if (accepted) await markOwnWaMessageId(json);
    return {
      ok: accepted,
      httpStatus: res.status,
      raw: json,
      reason: accepted ? undefined : `Kirimin HTTP ${res.status}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Network error",
    };
  }
}

const TYPING_COOLDOWN_MS = 3_000;
const typingLastSent = new Map<string, number>();

/**
 * Indikator "sedang mengetik" (sendKiriminTypingIndicator_). Batas Kirimin: 1 request / 3 detik per pelanggan.
 * Tidak pernah melempar error; pemanggil tidak perlu menunggu hasilnya.
 */
export async function sendKiriminTyping(customerIdentifier: string): Promise<void> {
  try {
    const cfg = getKiriminConfig();
    const identifier = String(customerIdentifier || "").trim();
    if (!cfg.configured || !identifier) return;
    if ((process.env.WHATSAPP_TYPING_ENABLED || "YA").trim().toUpperCase() === "TIDAK") return;

    const now = Date.now();
    if (now - (typingLastSent.get(identifier) || 0) < TYPING_COOLDOWN_MS) return;
    if (typingLastSent.size > 5000) typingLastSent.clear();
    typingLastSent.set(identifier, now);

    const template =
      (process.env.WHATSAPP_TYPING_ENDPOINT || "").trim() ||
      `${cfg.endpoint.replace(/\/messages\/send.*$/i, "")}/conversations/{customerIdentifier}/typing`;
    await fetch(template.replace("{customerIdentifier}", encodeURIComponent(identifier)), {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // diabaikan
  }
}

/**
 * Tandai pesan masuk sebagai dibaca (POST /messages/{messageId}/read).
 * Tidak pernah melempar error; pemanggil tidak perlu menunggu hasilnya.
 */
export async function sendKiriminMarkRead(messageId: string): Promise<void> {
  try {
    const cfg = getKiriminConfig();
    const id = String(messageId || "").trim();
    if (!cfg.configured || !id) return;
    if ((process.env.WHATSAPP_READ_ENABLED || "YA").trim().toUpperCase() === "TIDAK") return;
    const base = cfg.endpoint.replace(/\/messages\/send.*$/i, "");
    await fetch(`${base}/messages/${encodeURIComponent(id)}/read`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // diabaikan
  }
}

export async function resolveKiriminCustomerIdByPhone(phone: string): Promise<string | null> {
  const cfg = getKiriminConfig();
  if (!cfg.configured) return null;

  const variants = phoneLookupVariants(phone);
  if (!variants.normalized) return null;

  const base = cfg.endpoint.replace(/\/messages\/send.*$/i, "");
  const urls = [
    `${base}/customers/phone/${encodeURIComponent(variants.normalized)}`,
    `${base}/customers/by-phone/${encodeURIComponent(variants.normalized)}`,
    `${base}/customers?phone=${encodeURIComponent(variants.normalized)}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as Record<string, unknown>;
      const nested = (data.data ?? data.customer ?? data) as Record<string, unknown>;
      const id =
        nested?.id ??
        nested?.customer_id ??
        (Array.isArray(nested) && nested[0] ? (nested[0] as Record<string, unknown>).id : null);
      if (id) return String(id);
    } catch {
      // try next URL variant
    }
  }
  return null;
}

/**
 * Kirim pesan teks via Kirimin.id (primary: phone_number, fallback: customer_id + device_id)
 */
export async function sendKiriminText(
  phone: string,
  content: string,
  opts?: { customerId?: string; messageType?: string; fallbackCustomerLookup?: boolean }
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  const logType = opts?.messageType || "TEXT";
  if (!norm) {
    return { ok: false, skipped: true, reason: "Nomor HP kosong" };
  }

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, logType, content, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  // Primary fast path: direct phone_number
  let result = await postKirimin({
    phone_number: norm,
    channel: "whatsapp",
    message_type: "text",
    content,
  });

  // Fallback via customer_id + whatsapp_device_id
  if (!result.ok && cfg.deviceId) {
    const cid =
      opts?.customerId ||
      (opts?.fallbackCustomerLookup ? await resolveKiriminCustomerIdByPhone(norm) : null);
    if (cid) {
      result = await postKirimin({
        channel: "whatsapp",
        whatsapp_device_id: cfg.deviceId,
        customer_id: cid,
        message_type: "text",
        content,
      });
    }
  }

  await logWaOutbound(norm, logType, content, result.ok ? "SENT" : "FAILED");
  return result;
}

/**
 * Kirim Interactive List Message (max 10 rows, fallback plain text jika gagal)
 */
export async function sendKiriminInteractiveList(
  phone: string,
  bodyText: string,
  buttonText: string,
  sections: InteractiveListSection[],
  fallbackText?: string
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  if (!norm) return { ok: false, skipped: true, reason: "Nomor HP kosong" };

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, "INTERACTIVE_LIST", fallbackText || bodyText, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  // Enforce WhatsApp Cloud API length limits
  let remaining = 10;
  const cleanSections = sections
    .map((sec) => {
      const rows = sec.rows.slice(0, remaining).map((r) => ({
        id: r.id.slice(0, 200),
        title: r.title.slice(0, 24),
        ...(r.description ? { description: r.description.slice(0, 72) } : {}),
      }));
      remaining -= rows.length;
      return { title: sec.title.slice(0, 24), rows };
    })
    .filter((s) => s.rows.length > 0);

  const res = await postKirimin({
    phone_number: norm,
    channel: "whatsapp",
    message_type: "interactive",
    interactive: {
      type: "list",
      body: { text: bodyText.slice(0, 1024) },
      action: {
        button: buttonText.slice(0, 20),
        sections: cleanSections,
      },
    },
  });

  if (res.ok) {
    await logWaOutbound(norm, "INTERACTIVE_LIST", bodyText, "SENT");
    return res;
  }

  // Fallback to plain text
  return sendKiriminText(norm, fallbackText || bodyText, { messageType: "TEXT_FALLBACK" });
}

/**
 * Kirim Interactive Reply Buttons (max 3 tombol, fallback plain text)
 */
export async function sendKiriminReplyButtons(
  phone: string,
  bodyText: string,
  buttons: ReplyButton[],
  messageType = "INTERACTIVE_BUTTON"
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  if (!norm) return { ok: false, skipped: true, reason: "Nomor HP kosong" };

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, messageType, bodyText, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  const cleanButtons = buttons.slice(0, 3).map((b) => ({
    type: "reply",
    reply: {
      id: b.id.slice(0, 256),
      title: b.title.slice(0, 20),
    },
  }));

  const res = await postKirimin({
    phone_number: norm,
    channel: "whatsapp",
    message_type: "interactive",
    interactive: {
      type: "button",
      body: { text: bodyText.slice(0, 1024) },
      action: { buttons: cleanButtons },
    },
  });

  if (res.ok) {
    await logWaOutbound(norm, messageType, bodyText, "SENT");
    return res;
  }

  return sendKiriminText(norm, bodyText, { messageType: `${messageType}_FALLBACK` });
}

/**
 * Satu pesan dengan tombol yang membuka tautan (WhatsApp "cta_url"). WhatsApp tidak mengizinkan tombol tautan
 * dicampur dengan tombol balasan, jadi bila ditolak penyedia, pesan dikirim ulang dalam bentuk lama
 * (tautan di dalam teks + tombol balasan). Tetap satu pesan yang sampai ke pelanggan.
 */
export async function sendKiriminUrlButton(
  phone: string,
  bodyText: string,
  tombol: { title: string; url: string },
  cadangan: { text: string; buttons: ReplyButton[] },
  messageType = "INTERACTIVE_URL"
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  const cfg = getKiriminConfig();
  if (!norm || !cfg.configured || !/^https:\/\//i.test(tombol.url)) {
    return sendKiriminReplyButtons(phone, cadangan.text, cadangan.buttons, messageType);
  }

  const res = await postKirimin({
    phone_number: norm,
    channel: "whatsapp",
    message_type: "interactive",
    interactive: {
      type: "cta_url",
      body: { text: bodyText.slice(0, 1024) },
      action: { name: "cta_url", parameters: { display_text: tombol.title.slice(0, 20), url: tombol.url } },
    },
  });

  if (res.ok) {
    await logWaOutbound(norm, messageType, bodyText, "SENT");
    return res;
  }
  return sendKiriminReplyButtons(norm, cadangan.text, cadangan.buttons, `${messageType}_FALLBACK`);
}

/**
 * Kirim Gambar / Media via Kirimin.id (multi-variant payload compatibility)
 */
export async function sendKiriminImage(
  phone: string,
  mediaUrl: string,
  caption: string
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  if (!norm || !mediaUrl) return { ok: false, skipped: true, reason: "Phone/mediaUrl kosong" };

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, "MEDIA_IMAGE", `${caption} [${mediaUrl}]`, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  const variants: Array<Record<string, unknown>> = [
    { phone_number: norm, channel: "whatsapp", message_type: "media", media_url: mediaUrl, caption },
    { phone_number: norm, channel: "whatsapp", message_type: "image", media_url: mediaUrl, caption },
    {
      phone_number: norm,
      channel: "whatsapp",
      message_type: "media",
      media_url: mediaUrl,
      media_type: "image",
      caption,
    },
  ];

  for (const payload of variants) {
    const res = await postKirimin(payload);
    if (res.ok) {
      await logWaOutbound(norm, "MEDIA_IMAGE", `${caption} [${mediaUrl}]`, "SENT");
      return res;
    }
  }

  await logWaOutbound(norm, "MEDIA_IMAGE", `${caption} [${mediaUrl}]`, "FAILED");
  return { ok: false, reason: "Semua varian Kirimin media gagal" };
}

export async function sendKiriminMedia(
  phone: string,
  mediaUrl: string,
  caption: string,
  mediaType: "image" | "video" = "image"
): Promise<KiriminSendResult> {
  if (mediaType === "image") {
    return sendKiriminImage(phone, mediaUrl, caption);
  }
  const norm = normalizePhone(phone);
  if (!norm || !mediaUrl) return { ok: false, skipped: true, reason: "Phone/mediaUrl kosong" };

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, "MEDIA_VIDEO", `${caption} [${mediaUrl}]`, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  const variants: Array<Record<string, unknown>> = [
    {
      phone_number: norm,
      channel: "whatsapp",
      message_type: "media",
      media_url: mediaUrl,
      media_type: "video",
      caption,
    },
    { phone_number: norm, channel: "whatsapp", message_type: "video", media_url: mediaUrl, caption },
    { phone_number: norm, channel: "whatsapp", message_type: "media", media_url: mediaUrl, caption },
  ];

  for (const payload of variants) {
    const res = await postKirimin(payload);
    if (res.ok) {
      await logWaOutbound(norm, "MEDIA_VIDEO", `${caption} [${mediaUrl}]`, "SENT");
      return res;
    }
  }

  await logWaOutbound(norm, "MEDIA_VIDEO", `${caption} [${mediaUrl}]`, "FAILED");
  return { ok: false, reason: "Pengiriman video WhatsApp gagal" };
}

/**
 * Single-bubble completion notification: Image Header + Caption + Reply Buttons
 * Fallback chain: Image+Buttons -> Image-only -> Text+Buttons
 */
export async function sendKiriminImageButtons(
  phone: string,
  mediaUrl: string,
  bodyText: string,
  buttons: ReplyButton[]
): Promise<KiriminSendResult> {
  const norm = normalizePhone(phone);
  if (!norm) return { ok: false, skipped: true, reason: "Phone kosong" };

  const cfg = getKiriminConfig();
  if (!cfg.configured) {
    await logWaOutbound(norm, "COMPLETION_IMAGE_BUTTONS", bodyText, "SKIPPED_NO_CONFIG");
    return { ok: false, skipped: true, reason: "WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }

  const cleanButtons = buttons.slice(0, 3).map((b) => ({
    type: "reply",
    reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) },
  }));

  if (mediaUrl && /^https?:\/\//i.test(mediaUrl)) {
    const headerVariants = [
      { type: "image", image: { link: mediaUrl } },
      { type: "image", image: { url: mediaUrl } },
    ];
    for (const header of headerVariants) {
      const res = await postKirimin({
        phone_number: norm,
        channel: "whatsapp",
        message_type: "interactive",
        interactive: {
          type: "button",
          header,
          body: { text: bodyText.slice(0, 1024) },
          action: { buttons: cleanButtons },
        },
      });
      if (res.ok) {
        await logWaOutbound(norm, "COMPLETION_IMAGE_BUTTONS", bodyText, "SENT");
        return res;
      }
    }

    const imgRes = await sendKiriminImage(norm, mediaUrl, bodyText);
    if (imgRes.ok) return imgRes;
  }

  return sendKiriminReplyButtons(norm, bodyText, buttons, "COMPLETION_TEXT_BUTTONS");
}

/**
 * Cek apakah pelanggan berada dalam jendela 24 jam layanan WhatsApp
 * (memeriksa WhatsAppLog INBOUND atau ChatAdminQueue.lastCustomerAt)
 */
export async function isWithinWhatsApp24hWindow(phone: string): Promise<{
  open: boolean;
  lastInboundAt: Date | null;
  expiresAt: Date | null;
}> {
  const v = phoneLookupVariants(phone);
  if (!v.normalized) return { open: false, lastInboundAt: null, expiresAt: null };

  const windowHours = await getRuntimeSettingNumber("STATUS_NOTIF_WINDOW_HOURS", 24);
  const windowMs = windowHours * 3600 * 1000;

  try {
    const [latestLog, queueRow] = await Promise.all([
      prisma.whatsAppLog.findFirst({
        where: {
          direction: "INBOUND",
          OR: [{ phone: v.normalized }, { phone: v.localZero }, { phone: v.plus62 }],
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.chatAdminQueue.findFirst({
        where: {
          OR: [{ phone: v.normalized }, { phone: v.localZero }, { phone: v.plus62 }],
        },
        select: { lastCustomerAt: true },
      }),
    ]);

    const t1 = latestLog?.createdAt?.getTime() ?? 0;
    const t2 = queueRow?.lastCustomerAt?.getTime() ?? 0;
    const latestMs = Math.max(t1, t2);
    if (!latestMs) return { open: false, lastInboundAt: null, expiresAt: null };

    const expiresMs = latestMs + windowMs;
    return {
      open: Date.now() < expiresMs,
      lastInboundAt: new Date(latestMs),
      expiresAt: new Date(expiresMs),
    };
  } catch {
    return { open: false, lastInboundAt: null, expiresAt: null };
  }
}
