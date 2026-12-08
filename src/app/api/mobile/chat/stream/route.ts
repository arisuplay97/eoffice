import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeMobileChatStream, buildMobileCorsHeaders } from "@/lib/mobile-api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POLL_MS = 2_000;
const HEARTBEAT_MS = 15_000;
// Koneksi ditutup sebelum batas waktu server; aplikasi menyambung ulang dengan `after` = lastEventId.
const STREAM_MS = 50_000;

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

/**
 * GET /api/mobile/chat/stream?phone=..&chatToken=..&after=ISO
 * Server-Sent Events: event `message` untuk tiap pesan baru, `reconnect` saat koneksi harus dibuka ulang.
 */
export async function GET(req: NextRequest) {
  const cors = buildMobileCorsHeaders(req.headers.get("origin"));
  const { searchParams } = new URL(req.url);
  const payload: Record<string, unknown> = {};
  searchParams.forEach((v, k) => {
    payload[k] = v;
  });
  const lastEventId = req.headers.get("last-event-id");
  if (lastEventId) payload.after = lastEventId;

  const access = await authorizeMobileChatStream(payload);
  if ("denied" in access) return NextResponse.json(access.denied, { status: 200, headers: cors });

  const { queueKey } = access;
  let cursor = access.after;
  const encoder = new TextEncoder();
  let closed = false;
  req.signal.addEventListener("abort", () => {
    closed = true;
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      send("retry: 2000\n\n");
      const startedAt = Date.now();
      let lastBeat = startedAt;

      while (!closed && Date.now() - startedAt < STREAM_MS) {
        try {
          const queue = await prisma.chatAdminQueue.findUnique({ where: { phone: queueKey }, select: { id: true } });
          const rows = queue
            ? await prisma.crmMessage.findMany({
                where: { queueId: queue.id, createdAt: { gt: cursor } },
                orderBy: { createdAt: "asc" },
                take: 50,
              })
            : [];
          for (const m of rows) {
            cursor = m.createdAt;
            const data = JSON.stringify({
              id: m.id,
              sender: m.sender,
              message: m.message,
              mediaUrl: m.mediaUrl,
              createdAt: m.createdAt.toISOString(),
            });
            send(`id: ${m.createdAt.toISOString()}\nevent: message\ndata: ${data}\n\n`);
            lastBeat = Date.now();
          }
        } catch (e) {
          console.error("[mobile/chat/stream]", e);
        }
        if (Date.now() - lastBeat >= HEARTBEAT_MS) {
          send(": ping\n\n");
          lastBeat = Date.now();
        }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }

      send(`event: reconnect\ndata: ${JSON.stringify({ after: cursor.toISOString() })}\n\n`);
      try {
        controller.close();
      } catch {
        // sudah tertutup
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...cors,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
