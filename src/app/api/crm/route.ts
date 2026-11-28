import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessCrmInbox, getSession } from "@/lib/auth";
import { isWithinWhatsApp24hWindow, sendKiriminText } from "@/lib/kirimin";
import { sendMetaMessage } from "@/lib/meta-omnichannel";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessCrmInbox(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Akses Inbox CRM khusus Admin Pusat / Direksi." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const queueId = searchParams.get("queueId");

    if (queueId) {
      const messages = await prisma.crmMessage.findMany({
        where: { queueId },
        orderBy: { createdAt: "asc" },
      });
      return NextResponse.json({ ok: true, messages });
    }

    const queues = await prisma.chatAdminQueue.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return NextResponse.json({ ok: true, queues });
  } catch (err: unknown) {
    console.error("[api/crm] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat data CRM." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessCrmInbox(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Akses Inbox CRM khusus Admin Pusat / Direksi." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      queueId?: string;
      message?: string;
      status?: string;
    };
    const { queueId, message, status } = body;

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

    const now = new Date();
    let deliveryStatus: { channel: string; delivered: boolean; note?: string } | null = null;

    if (message && String(message).trim()) {
      const cleanText = String(message).trim();

      // Dispatch outbound reply to corresponding channel (WhatsApp / Facebook Messenger / Instagram DM)
      if (queue.channel === "FACEBOOK" || queue.channel === "INSTAGRAM") {
        const res = await sendMetaMessage({
          channel: queue.channel,
          recipientId: queue.phone,
          text: cleanText,
        });
        deliveryStatus = {
          channel: queue.channel,
          delivered: res.ok,
          note: res.error,
        };
      } else {
        const win = await isWithinWhatsApp24hWindow(queue.phone);
        if (win.open) {
          const res = await sendKiriminText(queue.phone, cleanText, {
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

      await prisma.crmMessage.create({
        data: {
          queueId,
          sender: "ADMIN",
          message: cleanText,
          createdAt: now,
        },
      });

      await prisma.chatAdminQueue.update({
        where: { id: queueId },
        data: {
          lastAdminMessage: cleanText,
          lastAdminAt: now,
          status: status || "IN_PROGRESS",
          unreadCount: 0,
          updatedAt: now,
        },
      });
    } else if (status) {
      await prisma.chatAdminQueue.update({
        where: { id: queueId },
        data: { status, updatedAt: now },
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
