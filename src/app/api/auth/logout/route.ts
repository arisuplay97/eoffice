import { NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { offlineLastSeen } from "@/lib/presence";

export async function POST() {
  const user = await getSession();
  if (user?.id) {
    // Immediately mark user as offline upon logout
    await prisma.user
      .update({
        where: { id: user.id },
        data: { lastSeenAt: offlineLastSeen() },
      })
      .catch(() => {});
  }
  clearSessionCookie();
  return NextResponse.json({ ok: true });
}
