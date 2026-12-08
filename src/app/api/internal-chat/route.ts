import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ONLINE_WINDOW_MS } from "@/lib/presence";
import { incrementRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const PUSAT = "PUSAT";
const UMUM = "UMUM";
const MAX_LENGTH = 2000;

function pairKey(a: string, b: string): string {
  return `PAIR:${[a, b].sort().join(":")}`;
}

/** Unit lawan bicara pada kanal berpasangan, atau null bila pengguna bukan anggota kanal tersebut. */
function otherUnitOf(channelKey: string, myUnit: string): string | null {
  const m = channelKey.match(/^PAIR:([^:]+):([^:]+)$/);
  if (!m) return null;
  if (m[1] === myUnit) return m[2];
  if (m[2] === myUnit) return m[1];
  return null;
}

/**
 * GET /api/internal-chat            -> daftar kanal + jumlah belum dibaca
 * GET /api/internal-chat?channel=K  -> pesan kanal K (opsional &after=ISO untuk pesan baru saja)
 */
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const myUnit = user.cabangId || PUSAT;
  const { searchParams } = new URL(req.url);
  const channel = (searchParams.get("channel") || "").trim();

  if (channel) {
    if (channel !== UMUM && !otherUnitOf(channel, myUnit)) {
      return NextResponse.json({ ok: false, error: "Tidak punya akses ke percakapan ini." }, { status: 403 });
    }
    const afterRaw = searchParams.get("after");
    const after = afterRaw ? new Date(afterRaw) : null;
    const validAfter = after && !Number.isNaN(after.getTime()) ? after : null;
    const rows = await prisma.internalChatMessage.findMany({
      where: { channelKey: channel, ...(validAfter ? { createdAt: { gt: validAfter } } : {}) },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    await prisma.internalChatRead.upsert({
      where: { userId_channelKey: { userId: user.id, channelKey: channel } },
      update: { lastReadAt: new Date() },
      create: { userId: user.id, channelKey: channel },
    });
    return NextResponse.json({
      ok: true,
      messages: rows.reverse().map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderNama: m.senderNama,
        senderUnit: m.senderUnit,
        message: m.message,
        createdAt: m.createdAt.toISOString(),
        mine: m.senderId === user.id,
      })),
    });
  }

  const [cabangs, reads, users] = await Promise.all([
    prisma.cabang.findMany({ where: { aktif: true }, orderBy: { nama: "asc" } }),
    prisma.internalChatRead.findMany({ where: { userId: user.id } }),
    prisma.user.findMany({ where: { aktif: true }, select: { cabangId: true, lastSeenAt: true } }),
  ]);
  const readMap = new Map(reads.map((r) => [r.channelKey, r.lastReadAt]));
  const onlineUnits = new Set(
    users
      .filter((u) => u.lastSeenAt && Date.now() - u.lastSeenAt.getTime() <= ONLINE_WINDOW_MS)
      .map((u) => u.cabangId || PUSAT)
  );

  const units = [
    { id: PUSAT, nama: "Admin Pusat" },
    ...cabangs.map((c) => ({ id: c.id, nama: c.nama })),
  ].filter((u) => u.id !== myUnit);

  const defs = [
    { key: UMUM, nama: "Semua Unit", unitId: null as string | null },
    ...units.map((u) => ({ key: pairKey(myUnit, u.id), nama: u.nama, unitId: u.id as string | null })),
  ];

  const channels = await Promise.all(
    defs.map(async (d) => {
      const lastRead = readMap.get(d.key);
      const [last, unread] = await Promise.all([
        prisma.internalChatMessage.findFirst({ where: { channelKey: d.key }, orderBy: { createdAt: "desc" } }),
        prisma.internalChatMessage.count({
          where: {
            channelKey: d.key,
            senderId: { not: user.id },
            ...(lastRead ? { createdAt: { gt: lastRead } } : {}),
          },
        }),
      ]);
      return {
        key: d.key,
        nama: d.nama,
        isGroup: d.key === UMUM,
        online: d.unitId ? onlineUnits.has(d.unitId) : false,
        unread,
        lastMessage: last ? `${last.senderNama}: ${last.message}`.slice(0, 120) : null,
        lastAt: last ? last.createdAt.toISOString() : null,
      };
    })
  );

  // Kanal umum selalu di atas, lalu percakapan dengan pesan terbaru.
  channels.sort((a, b) => {
    if (a.isGroup !== b.isGroup) return a.isGroup ? -1 : 1;
    const at = a.lastAt ? Date.parse(a.lastAt) : 0;
    const bt = b.lastAt ? Date.parse(b.lastAt) : 0;
    if (at !== bt) return bt - at;
    return a.nama.localeCompare(b.nama);
  });

  return NextResponse.json({
    ok: true,
    myUnit: user.cabangNama || "Admin Pusat",
    totalUnread: channels.reduce((n, c) => n + c.unread, 0),
    channels,
  });
}

/** POST /api/internal-chat { channel, message } */
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const myUnit = user.cabangId || PUSAT;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const channel = String(body.channel || "").trim();
  const message = String(body.message || "").trim();
  if (!message) return NextResponse.json({ ok: false, error: "Pesan kosong." }, { status: 400 });
  if (message.length > MAX_LENGTH) {
    return NextResponse.json({ ok: false, error: `Pesan maksimal ${MAX_LENGTH} karakter.` }, { status: 400 });
  }

  if (channel !== UMUM) {
    const other = otherUnitOf(channel, myUnit);
    if (!other) {
      return NextResponse.json({ ok: false, error: "Tidak punya akses ke percakapan ini." }, { status: 403 });
    }
    if (other !== PUSAT && !(await prisma.cabang.findUnique({ where: { id: other }, select: { id: true } }))) {
      return NextResponse.json({ ok: false, error: "Unit tujuan tidak ditemukan." }, { status: 404 });
    }
  }

  const limit = await incrementRateLimit(`INTERNAL_CHAT_${user.id}`, 60, 30);
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, error: "Terlalu banyak pesan. Coba lagi sebentar." }, { status: 429 });
  }

  const now = new Date();
  const saved = await prisma.internalChatMessage.create({
    data: {
      channelKey: channel,
      senderId: user.id,
      senderNama: user.nama,
      senderUnit: user.cabangNama || "Admin Pusat",
      message,
      createdAt: now,
    },
  });
  await prisma.internalChatRead.upsert({
    where: { userId_channelKey: { userId: user.id, channelKey: channel } },
    update: { lastReadAt: now },
    create: { userId: user.id, channelKey: channel, lastReadAt: now },
  });

  return NextResponse.json({ ok: true, id: saved.id, createdAt: saved.createdAt.toISOString() });
}
