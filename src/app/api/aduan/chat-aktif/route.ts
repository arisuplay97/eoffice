import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessCrmInbox, getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/aduan/chat-aktif?channel=INSTAGRAM|FACEBOOK
 * Chat Instagram/Facebook yang jendela 24 jam-nya masih terbuka, untuk dipilih di input aduan manual.
 */
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!canAccessCrmInbox(user.role)) {
    return NextResponse.json(
      { ok: false, error: "Hanya admin pusat yang bisa melihat chat Instagram/Facebook." },
      { status: 403 }
    );
  }

  const channel = (new URL(req.url).searchParams.get("channel") || "").toUpperCase();
  if (channel !== "INSTAGRAM" && channel !== "FACEBOOK") {
    return NextResponse.json({ ok: false, error: "Channel tidak valid." }, { status: 400 });
  }
  const prefix = channel === "INSTAGRAM" ? "ig:" : "fb:";

  const queues = await prisma.chatAdminQueue.findMany({
    where: { phone: { startsWith: prefix }, windowExpiresAt: { gt: new Date() } },
    orderBy: { lastCustomerAt: "desc" },
    select: { phone: true, nama: true, lastCustomerAt: true },
    take: 50,
  });

  return NextResponse.json({
    ok: true,
    items: queues.map((q) => ({
      id: q.phone.slice(prefix.length),
      nama: q.nama,
      lastCustomerAt: q.lastCustomerAt,
    })),
  });
}
