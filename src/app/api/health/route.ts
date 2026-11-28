import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isKiriminConfigured } from "@/lib/kirimin";
import { isFcmConfigured } from "@/lib/fcm";

export const dynamic = "force-dynamic";

export async function GET() {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      service: "SIAGA TIARA",
      version: "12.13",
      db: "connected",
      latencyMs: Date.now() - start,
      integrations: {
        whatsapp: isKiriminConfigured(),
        fcm: isFcmConfigured(),
        billing: Boolean(process.env.BILLING_API_TOKEN),
      },
      time: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, db: "error", error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
