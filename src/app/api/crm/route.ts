import { CHAT_GAGAL_MARKER } from "@/lib/utils";
import { bersihkanDataLama } from "@/lib/chat-retensi";
import { chatReplySlaData, getChatSlaMenit } from "@/lib/chat-sla";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessCrmInbox, getSession } from "@/lib/auth";
import { isWithinWhatsApp24hWindow, sendKiriminMedia, sendKiriminText } from "@/lib/kirimin";
import {
  getMetaConfig,
  isMetaFormAduanText,
  isMetaTagihanText,
  metaTagihanKey,
  META_TAGIHAN_TTL_JAM,
  META_FORM_ADUAN_TTL_JAM,
  metaFormAduanKey,
  sendMetaMessage,
} from "@/lib/meta-omnichannel";
import { setBlockKey } from "@/lib/rate-limit";
import { notifyMobileChatReply } from "@/lib/fcm";

export const dynamic = "force-dynamic";

export type NormalizedChannel = "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "MOBILE";

function normalizeCrmChannel(raw?: string | null, phone?: string | null): NormalizedChannel {
  const c = String(raw || "").toUpperCase().trim();
  const p = String(phone || "").toLowerCase();
  if (c === "INSTAGRAM" || c === "IG" || p.startsWith("ig:")) return "INSTAGRAM";
  if (c === "FACEBOOK" || c === "FB" || c === "MESSENGER" || p.startsWith("fb:")) return "FACEBOOK";
  if (
    c === "MOBILE" ||
    c === "APLIKASI" ||
    c === "APP" ||
    c === "TIARA_MOBILE" ||
    p.startsWith("mobile:") ||
    p.startsWith("app:")
  ) {
    return "MOBILE";
  }
  return "WHATSAPP";
}

function resolveAbsoluteMediaUrl(req: NextRequest, mediaUrl: string): string {
  if (/^https?:\/\//i.test(mediaUrl)) return mediaUrl;
  const envBase = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (envBase && !/localhost|127\.0\.0\.1/i.test(envBase)) {
    return `${envBase}${mediaUrl.startsWith("/") ? "" : "/"}${mediaUrl}`;
  }
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host")?.trim() ||
    "localhost:3000";
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (req.url.startsWith("https:") ? "https" : "http");
  return `${proto}://${host}${mediaUrl.startsWith("/") ? "" : "/"}${mediaUrl}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessCrmInbox(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Akses Chat Pelanggan (CRM) khusus Administrator Pusat." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const queueId = searchParams.get("queueId");
    const channelParam = searchParams.get("channel")?.toUpperCase();

    if (queueId) {
      const [queue, rawMessages] = await Promise.all([
        prisma.chatAdminQueue.findUnique({ where: { id: queueId } }),
        prisma.crmMessage.findMany({
          where: { queueId },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      if (queue && queue.unreadCount > 0) {
        await prisma.chatAdminQueue
          .update({
            where: { id: queueId },
            data: { unreadCount: 0 },
          })
          .catch(() => {});
      }

      const linkedAduan = queue?.aduanId
        ? await prisma.aduan.findUnique({
            where: { id: queue.aduanId },
            select: {
              id: true,
              status: true,
              prioritas: true,
              jenisGangguan: true,
              noPelanggan: true,
              wilayah: true,
              waktuMasuk: true,
              cabang: { select: { nama: true, kode: true } },
            },
          })
        : null;

      const messages = rawMessages.map((m) => ({
        ...m,
        isOutgoing: m.sender === "ADMIN" || m.sender === "OUTBOUND" || m.sender === "SYSTEM",
      }));

      return NextResponse.json({ ok: true, messages, linkedAduan });
    }

    // Hapus chat dan foto tiket lama (bila diaktifkan) berjalan di latar; daftar tidak menunggunya.
    void bersihkanDataLama().catch((e) => console.warn("[chat-retensi]", e));

    const rawQueues = await prisma.chatAdminQueue.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: "desc" },
        },
      },
      take: 200,
    });

    const channelCounts = {
      ALL: rawQueues.length,
      WHATSAPP: 0,
      INSTAGRAM: 0,
      FACEBOOK: 0,
      MOBILE: 0,
    };

    const normalizedQueues = rawQueues.map((q) => {
      const channel = normalizeCrmChannel(q.channel, q.phone);
      channelCounts[channel]++;
      return {
        ...q,
        channel,
      };
    });

    const queues =
      channelParam && channelParam !== "ALL"
        ? normalizedQueues.filter((q) => q.channel === channelParam)
        : normalizedQueues;

    const slaMenit = await getChatSlaMenit();
    const batas = Date.now() - slaMenit * 60_000;
    const menunggu = normalizedQueues.filter((q) => q.waitingSince && q.status !== "RESOLVED");
    const dibalas = normalizedQueues.reduce((n, q) => n + q.responseCount, 0);
    const totalDetik = normalizedQueues.reduce((n, q) => n + q.responseTotalSec, 0);
    const pertama = normalizedQueues.filter((q) => q.firstResponseSec !== null);

    return NextResponse.json({
      ok: true,
      queues,
      channelCounts,
      sla: {
        targetMenit: slaMenit,
        menunggu: menunggu.length,
        lewat: menunggu.filter((q) => q.waitingSince!.getTime() < batas).length,
        rataBalasDetik: dibalas ? Math.round(totalDetik / dibalas) : null,
        rataBalasPertamaDetik: pertama.length
          ? Math.round(pertama.reduce((n, q) => n + (q.firstResponseSec || 0), 0) / pertama.length)
          : null,
      },
      user: {
        id: user.id,
        nama: user.nama,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err: unknown) {
    console.error("[api/crm] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat data CRM." },
      { status: 500 }
    );
  }
}

function jelaskanGagalKirim(channel: string, note?: string): string {
  const raw = String(note || "").trim();
  if (channel !== "WHATSAPP" && /outside of (the )?allowed window|24[\s-]?h/i.test(raw)) {
    return "di luar batas 24 jam Meta. Pelanggan harus mengirim pesan lebih dulu, baru bisa dibalas.";
  }
  if (/token|session|expired|OAuth/i.test(raw) && channel !== "WHATSAPP") {
    return `token ${channel === "FACEBOOK" ? "Facebook" : "Instagram"} bermasalah (${raw}). Periksa Pengaturan → Integrasi API.`;
  }
  return raw || "ditolak oleh kanal tujuan.";
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessCrmInbox(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Akses Chat Pelanggan (CRM) khusus Administrator Pusat." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      queueId?: string;
      message?: string;
      mediaUrl?: string | null;
      mediaType?: "image" | "video";
      status?: string;
      aduanId?: string;
    };
    const { queueId, message, mediaUrl, mediaType, status, aduanId } = body;

    if (!queueId) {
      return NextResponse.json(
        { ok: false, error: "ID antrean chat wajib disertakan." },
        { status: 400 }
      );
    }

    const queue = await prisma.chatAdminQueue.findUnique({ where: { id: queueId } });
    if (!queue) {
      return NextResponse.json({ ok: false, error: "Antrean chat tidak ditemukan." }, { status: 404 });
    }

    const normalizedChannel = normalizeCrmChannel(queue.channel, queue.phone);
    const now = new Date();
    let deliveryStatus: { channel: string; delivered: boolean; note?: string } | null = null;

    const cleanText = String(message || "").trim();
    const cleanMediaUrl = mediaUrl ? String(mediaUrl).trim() : "";

    if (cleanText || cleanMediaUrl) {
      const resolvedKind: "image" | "video" =
        mediaType ||
        (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(cleanMediaUrl) ? "video" : "image");
      const storedMessage =
        cleanText || (resolvedKind === "video" ? "[Video]" : "[Foto]");
      const publicMediaUrl = cleanMediaUrl
        ? resolveAbsoluteMediaUrl(req, cleanMediaUrl)
        : undefined;

      // Dispatch outbound reply to corresponding channel
      if (normalizedChannel === "FACEBOOK" || normalizedChannel === "INSTAGRAM") {
        const res = await sendMetaMessage({
          channel: normalizedChannel,
          recipientId: queue.phone,
          text: cleanText,
          mediaUrl: publicMediaUrl,
          mediaType: resolvedKind,
        });
        deliveryStatus = {
          channel: normalizedChannel,
          delivered: res.ok,
          note: res.error,
        };
        // Templat "Minta Data Pelanggan": balasan pelanggan yang lengkap dijadikan tiket.
        if (res.ok && isMetaFormAduanText(cleanText) && (await getMetaConfig()).autoReplyEnabled) {
          await setBlockKey(metaFormAduanKey(queue.phone), META_FORM_ADUAN_TTL_JAM * 3600);
          deliveryStatus.note = "Formulir data terkirim. Balasan pelanggan yang lengkap otomatis menjadi tiket.";
        } else if (res.ok && isMetaTagihanText(cleanText) && (await getMetaConfig()).autoReplyEnabled) {
          // Templat "Cek Tagihan": nomor pelanggan yang diketik pelanggan dibalas otomatis dengan tagihannya.
          await setBlockKey(metaTagihanKey(queue.phone), META_TAGIHAN_TTL_JAM * 3600);
          deliveryStatus.note = "Permintaan nomor pelanggan terkirim. Nomor yang diketik pelanggan otomatis dibalas dengan tagihannya.";
        }
      } else if (normalizedChannel === "MOBILE") {
        const pushRes = await notifyMobileChatReply(
          queue.phone,
          user.nama,
          storedMessage
        );
        deliveryStatus = {
          channel: "MOBILE",
          delivered: pushRes.sent,
          note: pushRes.sent
            ? "Terkirim ke aplikasi Tiara Mobile (notifikasi push)"
            : `Tersimpan di inbox; notifikasi push tidak terkirim (${pushRes.reason || "gagal"}). Pelanggan melihatnya saat membuka chat.`,
        };
      } else {
        const win = await isWithinWhatsApp24hWindow(queue.phone);
        if (win.open) {
          const res = publicMediaUrl
            ? await sendKiriminMedia(
                queue.phone,
                publicMediaUrl,
                cleanText || "",
                resolvedKind
              )
            : await sendKiriminText(queue.phone, cleanText, {
                messageType: "AGENT_CHAT_REPLY",
                fallbackCustomerLookup: true,
              });
          deliveryStatus = {
            channel: "WHATSAPP",
            delivered: res.ok,
            note: res.reason,
          };
        } else {
          deliveryStatus = {
            channel: "WHATSAPP",
            delivered: false,
            note: "Di luar jendela layanan 24 jam WhatsApp — tersimpan di log lokal.",
          };
        }
      }

      // Balasan yang ditolak Meta/WhatsApp tetap disimpan, tetapi ditandai gagal beserta alasannya.
      let tersimpan = storedMessage;
      if (deliveryStatus && !deliveryStatus.delivered && deliveryStatus.channel !== "MOBILE") {
        const alasan = jelaskanGagalKirim(deliveryStatus.channel, deliveryStatus.note);
        deliveryStatus.note = `Gagal terkirim: ${alasan}`;
        tersimpan = `${storedMessage}${CHAT_GAGAL_MARKER}${alasan}`;
      }

      await prisma.crmMessage.create({
        data: {
          queueId,
          sender: "ADMIN",
          message: tersimpan,
          mediaUrl: cleanMediaUrl || null,
          createdAt: now,
        },
      });

      await prisma.chatAdminQueue.update({
        where: { id: queueId },
        data: {
          lastAdminMessage: tersimpan,
          lastAdminAt: now,
          status: status || "IN_PROGRESS",
          assignedTo: user.nama,
          unreadCount: 0,
          updatedAt: now,
          ...(tersimpan === storedMessage ? chatReplySlaData(queue, now) : {}),
        },
      });
    } else if (status || aduanId !== undefined) {
      await prisma.chatAdminQueue.update({
        where: { id: queueId },
        data: {
          ...(status ? { status } : {}),
          ...(status === "RESOLVED" ? { waitingSince: null } : {}),
          ...(aduanId !== undefined ? { aduanId: aduanId || null } : {}),
          updatedAt: now,
        },
      });
    }

    return NextResponse.json({ ok: true, deliveryStatus });
  } catch (err: unknown) {
    console.error("[api/crm] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses aksi CRM." },
      { status: 500 }
    );
  }
}
