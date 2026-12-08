import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { offlineLastSeen } from "@/lib/presence";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user?.id) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const offline = searchParams.get("offline") === "1";

    await prisma.user
      .update({
        where: { id: user.id },
        data: { lastSeenAt: offline ? offlineLastSeen() : new Date() },
      })
      .catch(() => {});

    return NextResponse.json({ ok: true, online: !offline, timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
