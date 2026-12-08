import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";
import { chatReplySlaData } from "@/lib/chat-sla";

/**
 * Balasan yang diketik langsung di aplikasi WhatsApp Business (mode Coexistence) datang sebagai
 * event message.sent ber-direction outbound. Pesan yang dikirim server ini sendiri ditandai dulu
 * supaya event yang sama tidak dicatat dua kali di Chat Pelanggan.
 */
const OWN_SEND_TTL_MS = 10 * 60_000;

function contentKey(content: string): string {
  return `WA_OUT_TXT_${crypto.createHash("sha1").update(content.trim()).digest("hex")}`;
}

async function mark(key: string): Promise<void> {
  const expiresAt = new Date(Date.now() + OWN_SEND_TTL_MS);
  await prisma.rateLimitBucket
    .upsert({ where: { key }, update: { count: 1, expiresAt }, create: { key, count: 1, expiresAt } })
    .catch(() => {});
}

async function isMarked(key: string): Promise<boolean> {
  const row = await prisma.rateLimitBucket.findUnique({ where: { key } }).catch(() => null);
  return Boolean(row && row.expiresAt > new Date());
}

export async function markOwnWaContent(content: unknown): Promise<void> {
  if (typeof content === "string" && content.trim()) await mark(contentKey(content));
}

export async function markOwnWaMessageId(raw: unknown): Promise<void> {
  const top = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const data = (top.data && typeof top.data === "object" ? top.data : {}) as Record<string, unknown>;
  const id = data.message_id || data.id || top.message_id || top.id;
  if (id) await mark(`WA_OUT_ID_${String(id)}`);
}

export async function recordPhoneReply(body: Record<string, unknown>): Promise<{ ok: boolean; action: string }> {
  const data = (body.data && typeof body.data === "object" ? body.data : body) as Record<string, unknown>;
  if (String(data.direction || "").toLowerCase() !== "outbound") return { ok: true, action: "SENT_EVENT_IGNORED" };
  if (data.is_group) return { ok: true, action: "SENT_EVENT_GROUP_IGNORED" };

  const phone = normalizePhone(String(data.customer_phone || data.phone || ""));
  const content = typeof data.content === "string" ? data.content.trim() : "";
  const mediaUrl = typeof data.media_url === "string" && /^https:\/\//i.test(data.media_url) ? data.media_url : null;
  if (!phone || (!content && !mediaUrl)) return { ok: true, action: "SENT_EVENT_NO_CONTENT" };

  const messageId = data.message_id ? String(data.message_id) : "";
  if (messageId && (await isMarked(`WA_OUT_ID_${messageId}`))) return { ok: true, action: "SENT_EVENT_OWN" };
  if (content && (await isMarked(contentKey(content)))) return { ok: true, action: "SENT_EVENT_OWN" };
  if (messageId) {
    const seenKey = `WA_ECHO_${messageId}`;
    if (await isMarked(seenKey)) return { ok: true, action: "SENT_EVENT_DUPLICATE" };
    await mark(seenKey);
  }

  const queue = await prisma.chatAdminQueue.findUnique({ where: { phone } });
  if (!queue) return { ok: true, action: "SENT_EVENT_NO_QUEUE" };

  const now = new Date();
  const message = content || "[Media]";
  await prisma.crmMessage.create({
    data: { queueId: queue.id, sender: "ADMIN", message, mediaUrl, createdAt: now },
  });
  await prisma.chatAdminQueue.update({
    where: { id: queue.id },
    data: {
      lastAdminMessage: message,
      lastAdminAt: now,
      unreadCount: 0,
      ...(queue.status === "OPEN" ? { status: "IN_PROGRESS" } : {}),
      ...(queue.assignedTo ? {} : { assignedTo: "HP WhatsApp" }),
      ...chatReplySlaData(queue, now),
    },
  });
  return { ok: true, action: "PHONE_REPLY_RECORDED" };
}
