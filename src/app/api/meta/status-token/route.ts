import { NextRequest, NextResponse } from "next/server";
import { getSession, isSuperRole } from "@/lib/auth";
import { cekStatusTokenMeta } from "@/lib/meta-omnichannel";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user || !isSuperRole(user.role)) {
    return NextResponse.json({ ok: false, error: "Khusus Administrator Pusat." }, { status: 403 });
  }
  try {
    const paksa = new URL(req.url).searchParams.get("paksa") === "1";
    const hasil = await cekStatusTokenMeta(paksa);
    return NextResponse.json({ ok: true, ...hasil });
  } catch {
    return NextResponse.json({ ok: true, diperiksa: null, token: [], peringatan: [] });
  }
}
