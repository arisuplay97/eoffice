import { markChatWaiting } from "@/lib/chat-sla";
import crypto from "node:crypto";
import { SumberAduan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAllRuntimeSettings, getRuntimeSettingNumber, upsertRuntimeSetting } from "@/lib/settings";
import {
  decryptSecret,
  encryptSecret,
  hashTokenSha256,
  verifyHashedToken,
} from "@/lib/crypto";
import { checkAndMarkDedup, isBlockedKey, setBlockKey } from "@/lib/rate-limit";
import { createAduan } from "@/lib/aduan-service";
import { buildTrackingUrl } from "@/lib/tracking";

/**
 * Meta Graph API v21.0 Connector — Facebook Messenger & Instagram DM Omnichannel
 * Security Hardened:
 * - ZERO hardcoded verify tokens or access tokens
 * - META_VERIFY_TOKEN disimpan sebagai hash SHA-256 satu arah (timingSafeEqual)
 * - FACEBOOK_PAGE_TOKEN, INSTAGRAM_ACCESS_TOKEN, META_APP_SECRET dienkripsi AES-256-GCM at rest
 * - X-Hub-Signature-256 HMAC-SHA256 validation pada webhook inbound
 */

class MetaTriageOnly extends Error {}

/** Cabang yang nama/wilayah/kodenya disebut di dalam teks pesan (nama terpanjang didahulukan). */
async function findCabangInText(text: string) {
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const all = await prisma.cabang.findMany({ where: { aktif: true } });
  const candidates = all
    .flatMap((c) =>
      [c.nama.replace(/^cabang\s+/i, ""), c.wilayah]
        .map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())
        .filter((n) => n.length >= 4)
        .map((name) => ({ c, name }))
    )
    .sort((a, b) => b.name.length - a.name.length);
  return candidates.find((x) => lower.includes(` ${x.name} `))?.c || null;
}

const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";

export interface MetaOmnichannelConfig {
  verifyTokenHashOrEnv: string;
  hasVerifyToken: boolean;
  appSecret: string;
  facebookPageId: string;
  facebookPageToken: string;
  instagramAccountId: string;
  instagramAccessToken: string;
  autoReplyEnabled: boolean;
  pengumumanEnabled: boolean;
  facebookConfigured: boolean;
  instagramConfigured: boolean;
}

export async function getMetaConfig(): Promise<MetaOmnichannelConfig> {
  const rt = await getAllRuntimeSettings();

  // Verify token: stored hashed (sha256:...) in DB, or from process.env (NO hardcoded default!)
  const verifyTokenHashOrEnv = (
    rt.META_VERIFY_TOKEN_HASH ||
    rt.META_VERIFY_TOKEN ||
    process.env.META_VERIFY_TOKEN ||
    ""
  ).trim();

  // Decrypt AES-256-GCM tokens strictly server-side in memory
  const appSecret = decryptSecret(rt.META_APP_SECRET) || (process.env.META_APP_SECRET || "").trim();
  const facebookPageId = (rt.FACEBOOK_PAGE_ID || process.env.FACEBOOK_PAGE_ID || "").trim();
  const facebookPageToken =
    decryptSecret(rt.FACEBOOK_PAGE_TOKEN) || (process.env.FACEBOOK_PAGE_TOKEN || "").trim();
  const instagramAccountId = (
    rt.INSTAGRAM_ACCOUNT_ID ||
    process.env.INSTAGRAM_ACCOUNT_ID ||
    ""
  ).trim();
  const explicitIgToken =
    decryptSecret(rt.INSTAGRAM_ACCESS_TOKEN) || (process.env.INSTAGRAM_ACCESS_TOKEN || "").trim();
  const instagramAccessToken = explicitIgToken || facebookPageToken;
  const autoReplyEnabled = (rt.META_AUTO_REPLY_ENABLED || "YA").toUpperCase() !== "TIDAK";
  const pengumumanEnabled = (rt.META_PENGUMUMAN_ENABLED || "YA").toUpperCase() !== "TIDAK";

  return {
    verifyTokenHashOrEnv,
    hasVerifyToken: Boolean(verifyTokenHashOrEnv),
    appSecret,
    facebookPageId,
    facebookPageToken,
    instagramAccountId,
    instagramAccessToken,
    autoReplyEnabled,
    pengumumanEnabled,
    facebookConfigured: Boolean(facebookPageToken),
    instagramConfigured: Boolean(explicitIgToken || (instagramAccountId && facebookPageToken)),
  };
}

export async function verifyMetaWebhookChallengeToken(candidate: string | null): Promise<boolean> {
  if (!candidate) return false;
  const cfg = await getMetaConfig();
  if (!cfg.verifyTokenHashOrEnv) return false; // Fail-closed if not configured
  return verifyHashedToken(candidate, cfg.verifyTokenHashOrEnv);
}

export async function saveMetaConfig(input: Partial<{
  verifyToken: string;
  appId: string;
  appSecret: string;
  facebookPageId: string;
  facebookPageToken: string;
  instagramAccountId: string;
  instagramAccessToken: string;
  autoReplyEnabled: boolean;
}>) {
  // Store verifyToken as ONE-WAY SHA-256 hash
  if (input.verifyToken && input.verifyToken.trim()) {
    await upsertRuntimeSetting(
      "META_VERIFY_TOKEN_HASH",
      hashTokenSha256(input.verifyToken.trim()),
      "SHA-256 hash of Meta webhook verify token"
    );
  }

  if (input.appId !== undefined && input.appId.trim()) {
    await upsertRuntimeSetting("META_APP_ID", input.appId.trim(), "Meta App ID (Login dengan Facebook)");
  }

  // Encrypt all outbound API tokens & app secret with AES-256-GCM before storing in PostgreSQL
  if (input.appSecret && input.appSecret.trim()) {
    await upsertRuntimeSetting(
      "META_APP_SECRET",
      encryptSecret(input.appSecret.trim()),
      "AES-256-GCM encrypted Meta App Secret"
    );
  }
  if (input.facebookPageToken && input.facebookPageToken.trim()) {
    await upsertRuntimeSetting(
      "FACEBOOK_PAGE_TOKEN",
      encryptSecret(input.facebookPageToken.trim()),
      "AES-256-GCM encrypted Facebook Page Access Token"
    );
  }
  if (input.instagramAccessToken && input.instagramAccessToken.trim()) {
    await upsertRuntimeSetting(
      "INSTAGRAM_ACCESS_TOKEN",
      encryptSecret(input.instagramAccessToken.trim()),
      "AES-256-GCM encrypted Instagram Access Token"
    );
  }

  // Non-secret identifiers
  if (input.facebookPageId !== undefined) {
    await upsertRuntimeSetting("FACEBOOK_PAGE_ID", input.facebookPageId.trim());
  }
  if (input.instagramAccountId !== undefined) {
    await upsertRuntimeSetting("INSTAGRAM_ACCOUNT_ID", input.instagramAccountId.trim());
  }
  if (input.autoReplyEnabled !== undefined) {
    await upsertRuntimeSetting(
      "META_AUTO_REPLY_ENABLED",
      input.autoReplyEnabled ? "YA" : "TIDAK"
    );
  }
}

export interface MetaPageCandidate {
  id: string;
  name: string;
  accessToken: string;
  instagramId: string;
  instagramUsername: string;
}

const PENDING_PAGES_TTL_MS = 10 * 60 * 1000;

/** Simpan sementara (terenkripsi) daftar halaman hasil Login Facebook sampai admin memilih satu. */
export async function savePendingMetaPages(pages: MetaPageCandidate[]) {
  await upsertRuntimeSetting(
    "META_OAUTH_PENDING",
    pages.length ? encryptSecret(JSON.stringify({ at: Date.now(), pages })) : "",
    "Halaman Facebook menunggu dipilih (sementara, terenkripsi)"
  );
}

export async function getPendingMetaPages(): Promise<MetaPageCandidate[]> {
  // Dibaca langsung dari DB: cache pengaturan bisa tertinggal di instance server lain.
  const row = await prisma.systemSetting.findUnique({ where: { key: "META_OAUTH_PENDING" } });
  const raw = decryptSecret(row?.value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { at: number; pages: MetaPageCandidate[] };
    if (!Array.isArray(parsed.pages) || Date.now() - Number(parsed.at) > PENDING_PAGES_TTL_MS) return [];
    return parsed.pages;
  } catch {
    return [];
  }
}

/** Pakai satu halaman: simpan token terenkripsi, tautkan Instagram, daftarkan webhook pesan. */
export async function connectMetaPage(page: MetaPageCandidate): Promise<string> {
  const before = await getMetaConfig();
  await saveMetaConfig({
    facebookPageId: page.id,
    facebookPageToken: page.accessToken,
    ...(page.instagramId
      ? { instagramAccountId: page.instagramId }
      : before.facebookPageId && before.facebookPageId !== page.id
        ? { instagramAccountId: "" }
        : {}),
  });

  let subscribed = true;
  try {
    const sub = await fetch(`${GRAPH_API_BASE}/${page.id}/subscribed_apps`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        subscribed_fields: "messages,messaging_postbacks",
        access_token: page.accessToken,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    subscribed = sub.ok;
  } catch {
    subscribed = false;
  }

  const parts = [`Terhubung ke halaman "${page.name}"`];
  if (page.instagramId) parts.push(`Instagram @${page.instagramUsername || page.instagramId}`);
  else parts.push("tidak ada akun Instagram bisnis yang tertaut");
  if (!subscribed) parts.push("pendaftaran webhook halaman gagal, daftarkan manual di Meta App");
  return parts.join("; ") + ".";
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!appSecret) return false;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected =
    "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function testMetaConnection(channel: "facebook" | "instagram"): Promise<{
  ok: boolean;
  channel: string;
  accountId?: string;
  accountName?: string;
  error?: string;
}> {
  const cfg = await getMetaConfig();
  const token = channel === "facebook" ? cfg.facebookPageToken : cfg.instagramAccessToken;
  if (!token) {
    return {
      ok: false,
      channel,
      error:
        channel === "facebook"
          ? "Facebook Page Access Token belum dikonfigurasi."
          : "Instagram Access Token belum dikonfigurasi.",
    };
  }

  try {
    const nodeId =
      channel === "facebook" ? cfg.facebookPageId || "me" : cfg.instagramAccountId || "me";
    const fields = channel === "facebook" ? "id,name" : "id,username,name";
    // Send token via Authorization header (never leak token in query logs where possible)
    const url = `${GRAPH_API_BASE}/${encodeURIComponent(nodeId)}?fields=${fields}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as Record<string, any>;

    if (!res.ok || json.error) {
      return {
        ok: false,
        channel,
        error: json?.error?.message || `Meta Graph HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      channel,
      accountId: String(json.id || nodeId),
      accountName: String(json.name || json.username || "Connected"),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      channel,
      error: err instanceof Error ? err.message : "Gagal menghubungi Meta Graph API",
    };
  }
}

export async function sendMetaMessage(params: {
  channel: "FACEBOOK" | "INSTAGRAM";
  recipientId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  /** Tombol link di bawah pesan (maks. 3). Bila ditolak Meta, `text` dikirim sebagai teks biasa. */
  linkButtons?: { title: string; url: string }[];
  /** Isi pesan saat tombol dipakai (maks. 640 karakter); bawaan: `text`. */
  buttonText?: string;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const cfg = await getMetaConfig();
  const token =
    params.channel === "FACEBOOK" ? cfg.facebookPageToken : cfg.instagramAccessToken;
  if (!token) {
    return { ok: false, skipped: true, error: `Token ${params.channel} belum dikonfigurasi.` };
  }

  const cleanRecipient = params.recipientId.replace(/^(fb|ig):/i, "").trim();
  const endpointNode =
    params.channel === "FACEBOOK" ? cfg.facebookPageId || "me" : cfg.instagramAccountId || "me";

  try {
    if (params.mediaUrl && /^https?:\/\//i.test(params.mediaUrl)) {
      const isImage = params.mediaType !== "video";
      const mediaUrl = isImage
        ? await (await import("@/lib/storage")).toMetaCompatibleImageUrl(params.mediaUrl)
        : params.mediaUrl;
      // Instagram: kirim lampiran lewat akun IG lebih dulu; bila ditolak, coba jalur Halaman Facebook
      // yang terhubung (jalur resmi Messenger Platform untuk Instagram).
      const routes: { node: string; token: string }[] = [{ node: endpointNode, token }];
      if (params.channel === "INSTAGRAM") {
        if (endpointNode !== "me") routes.push({ node: "me", token });
        if (cfg.facebookPageToken && cfg.facebookPageId) {
          routes.push({ node: cfg.facebookPageId, token: cfg.facebookPageToken });
        }
      }
      const errors: string[] = [];
      let attached = false;
      for (const route of routes) {
        const attachRes = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(route.node)}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${route.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_type: "RESPONSE",
            recipient: { id: cleanRecipient },
            message: {
              attachment: {
                type: isImage ? "image" : "video",
                payload: { url: mediaUrl },
              },
            },
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const attachJson = (await attachRes.json().catch(() => ({}))) as Record<string, any>;
        if (attachRes.ok && !attachJson.error) {
          attached = true;
          break;
        }
        const msg = attachJson?.error?.message || `HTTP ${attachRes.status}`;
        if (!errors.includes(msg)) errors.push(msg);
      }
      if (!attached) {
        console.warn("[meta] lampiran ditolak:", errors.join(" | "));
        return { ok: false, error: errors.join(" | ") };
      }
      if (!params.text.trim()) {
        return { ok: true };
      }
    }

    const buttons = (params.linkButtons || [])
      .filter((b) => /^https:\/\//i.test(b.url))
      .slice(0, 3);
    if (buttons.length) {
      const btnRes = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(endpointNode)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_type: "RESPONSE",
          recipient: { id: cleanRecipient },
          message: {
            attachment: {
              type: "template",
              payload: {
                template_type: "button",
                text: (params.buttonText || params.text).slice(0, 640),
                buttons: buttons.map((b) => ({
                  type: "web_url",
                  url: b.url,
                  title: b.title.slice(0, 20),
                })),
              },
            },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const btnJson = (await btnRes.json().catch(() => ({}))) as Record<string, any>;
      if (btnRes.ok && !btnJson.error) return { ok: true };
      console.warn("[meta] tombol ditolak, kirim teks biasa:", btnJson?.error?.message || btnRes.status);
    }

    const res = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(endpointNode)}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_type: "RESPONSE",
        recipient: { id: cleanRecipient },
        message: { text: params.text.slice(0, 1900) },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as Record<string, any>;
    if (!res.ok || json.error) {
      return { ok: false, error: json?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

async function fetchMetaSenderName(
  channel: "FACEBOOK" | "INSTAGRAM",
  senderId: string,
  token: string
): Promise<string> {
  if (!token) {
    return channel === "FACEBOOK"
      ? `FB User ${senderId.slice(-4)}`
      : `IG User ${senderId.slice(-4)}`;
  }
  try {
    const fields = channel === "FACEBOOK" ? "name,first_name,last_name" : "name,username";
    const res = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(senderId)}?fields=${fields}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5_000),
      }
    );
    if (!res.ok) throw new Error("profile fetch failed");
    const json = (await res.json()) as Record<string, string>;
    return (
      json.name ||
      [json.first_name, json.last_name].filter(Boolean).join(" ") ||
      (json.username ? `@${json.username}` : "") ||
      `${channel === "FACEBOOK" ? "FB" : "IG"} ${senderId.slice(-4)}`
    );
  } catch {
    return `${channel === "FACEBOOK" ? "FB" : "IG"} User ${senderId.slice(-4)}`;
  }
}

/** Balas Pengumuman Layanan yang sedang aktif, paling sering sekali per PENGUMUMAN_REPEAT_HOURS per akun. */
async function sendMetaPengumuman(params: {
  channel: "FACEBOOK" | "INSTAGRAM";
  senderId: string;
  queueKey: string;
  queueId: string;
}) {
  const repeatHours = await getRuntimeSettingNumber("PENGUMUMAN_REPEAT_HOURS", 6);
  const shownKey = `META_PENGUMUMAN_SHOWN_${params.queueKey}`;
  if (repeatHours > 0 && (await isBlockedKey(shownKey))) return;

  const now = new Date();
  const active = await prisma.pengumumanLayanan.findMany({
    where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
    orderBy: { mulai: "desc" },
    take: 3,
  });
  if (active.length === 0) return;

  const text = [
    ...active.map((p) => `📢 INFO LAYANAN: ${p.judul}\n${p.isi}`),
    "Pesan Anda tetap kami terima dan akan dibalas petugas.",
  ]
    .join("\n\n")
    .slice(0, 1000);

  const res = await sendMetaMessage({ channel: params.channel, recipientId: params.senderId, text });
  if (!res.ok) {
    console.warn("[meta] pengumuman tidak terkirim:", res.error);
    return;
  }
  if (repeatHours > 0) await setBlockKey(shownKey, repeatHours * 3600);
  await prisma.crmMessage.create({
    data: { queueId: params.queueId, sender: "ADMIN", message: text },
  });
}

export async function processMetaWebhook(body: Record<string, any>): Promise<{
  ok: boolean;
  channel: string;
  processed: number;
  ticketsCreated: string[];
}> {
  const objectType = String(body.object || "").toLowerCase();
  const channel: "FACEBOOK" | "INSTAGRAM" =
    objectType === "instagram" ? "INSTAGRAM" : "FACEBOOK";
  const prefix = channel === "INSTAGRAM" ? "ig" : "fb";
  const cfg = await getMetaConfig();
  const token = channel === "FACEBOOK" ? cfg.facebookPageToken : cfg.instagramAccessToken;

  const entries = Array.isArray(body.entry) ? body.entry : [];
  let processed = 0;
  const ticketsCreated: string[] = [];

  for (const entry of entries) {
    const messagingEvents = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const ev of messagingEvents) {
      const msg = ev.message;
      if (!msg || msg.is_echo) continue;

      const senderId = String(ev.sender?.id || "").trim();
      if (!senderId) continue;

      const mid = String(msg.mid || `${senderId}_${ev.timestamp || Date.now()}`);
      const isDup = await checkAndMarkDedup(`META_DEDUP_${mid}`, 600);
      if (isDup) continue;

      const text = String(msg.text || "").trim();
      const attachments = Array.isArray(msg.attachments) ? msg.attachments : [];
      const firstAttachment = attachments.find(
        (a: any) => a?.payload?.url || a?.url || a?.file_url
      );
      const firstMediaUrl =
        firstAttachment?.payload?.url || firstAttachment?.url || firstAttachment?.file_url || null;
      const isInboundVideo =
        String(firstAttachment?.type || "").toLowerCase().includes("video") ||
        /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(firstMediaUrl || ""));
      const fallbackMediaLabel = isInboundVideo ? "[Video Pelanggan]" : "[Foto Pelanggan]";
      // Instagram: sebutan di story datang sebagai lampiran "story_mention", balasan story lewat reply_to.story.
      const isStoryMention = attachments.some(
        (a: any) => String(a?.type || "").toLowerCase() === "story_mention"
      );
      const isStoryReply = Boolean(msg.reply_to?.story);
      const storyReplyUrl = isStoryReply ? String(msg.reply_to.story.url || "") || null : null;
      const displayText = isStoryMention
        ? ["Menyebut akun Anda di story", text].filter(Boolean).join("\n")
        : isStoryReply
        ? ["Membalas story Anda", text].filter(Boolean).join("\n")
        : text || fallbackMediaLabel;

      if (!text && !firstMediaUrl) continue;

      const queueKey = `${prefix}:${senderId}`;
      const senderName = await fetchMetaSenderName(channel, senderId, token);
      const now = new Date();
      const windowExpiresAt = new Date(now.getTime() + 24 * 3600 * 1000);

      let createdTicketId: string | undefined;
      const looksLikeComplaint =
        text.length >= 12 &&
        /(#lapor|lapor|aduan|air mati|pipa bocor|air keruh|tekanan rendah|meter rusak|tidak mengalir)/i.test(
          text
        );

      if (looksLikeComplaint) {
        try {
          // Tiket hanya dibuat bila cabang/kecamatan disebut; selain itu pesan masuk inbox untuk ditangani admin.
          const cabang = await findCabangInText(text);
          // Tanpa tanya-jawab: pesan tetap masuk inbox dan admin yang menindaklanjuti.
          if (!cabang) throw new MetaTriageOnly();
          const nopelMatch = text.match(/\b\d{5,20}\b/);
          const created = await createAduan({
            cabangId: cabang.id,
            wilayah: cabang.wilayah,
            namaPelanggan: senderName,
            noPelanggan: nopelMatch ? nopelMatch[0] : "-",
            noHp: queueKey,
            jenisGangguan: text,
            keterangan: text,
            sumberAduan:
              channel === "FACEBOOK" ? SumberAduan.FACEBOOK : SumberAduan.INSTAGRAM,
            photoUrls: firstMediaUrl ? [firstMediaUrl] : [],
            source: "WEBHOOK_ADUAN",
            actorNama: `${channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM"} (${senderName})`,
            enforceBusinessHours: false,
            enforceActiveLimit: false,
          });
          createdTicketId = created.aduan.id;
          ticketsCreated.push(createdTicketId);

          const trackingUrl = buildTrackingUrl(createdTicketId);
          if (cfg.autoReplyEnabled && token) {
            await sendMetaMessage({
              channel,
              recipientId: senderId,
              text: [
                `Halo ${senderName}, laporan gangguan Anda telah tercatat di SIAGA TIARA PERUMDAM Tirta Ardhia Rinjani dengan ID Tiket: ${createdTicketId}. Tim kami akan segera menindaklanjuti.`,
                ...(trackingUrl ? [``, `Pantau progres aduan: ${trackingUrl}`] : []),
              ].join("\n"),
            });
          }
        } catch (err) {
          if (!(err instanceof MetaTriageOnly)) console.warn("[meta] auto-ticket failed:", err);
        }
      }

      const queue = await prisma.chatAdminQueue.upsert({
        where: { phone: queueKey },
        update: {
          nama: senderName,
          channel,
          status: "OPEN",
          aduanId: createdTicketId || undefined,
          context: channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM",
          lastCustomerMessage: displayText,
          lastCustomerAt: now,
          windowExpiresAt,
          unreadCount: { increment: 1 },
        },
        create: {
          phone: queueKey,
          nama: senderName,
          channel,
          status: "OPEN",
          aduanId: createdTicketId || null,
          context: channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM",
          lastCustomerMessage: displayText,
          lastCustomerAt: now,
          windowExpiresAt,
          unreadCount: 1,
        },
      });

      await markChatWaiting(queue.id, now);

      await prisma.crmMessage.create({
        data: {
          queueId: queue.id,
          sender: "CUSTOMER",
          message: displayText,
          mediaUrl: firstMediaUrl || storyReplyUrl,
        },
      });

      if (cfg.pengumumanEnabled && token) {
        try {
          await sendMetaPengumuman({ channel, senderId, queueKey, queueId: queue.id });
        } catch (err) {
          console.warn("[meta] pengumuman gagal:", err);
        }
      }

      processed++;
    }
  }

  return { ok: true, channel, processed, ticketsCreated };
}
