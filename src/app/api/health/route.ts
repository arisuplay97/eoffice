import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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
      time: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, db: "error" },
      { status: 500 }
    );
  }
}
