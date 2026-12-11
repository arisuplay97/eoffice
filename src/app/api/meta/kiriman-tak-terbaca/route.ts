import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isSuperRole } from "@/lib/auth";
import { META_KIRIMAN_TAK_TERBACA_KEY } from "@/lib/meta-omnichannel";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSession();
  if (!user || !isSuperRole(user.role)) {
    return NextResponse.json({ ok: false, error: "Khusus Administrator Pusat." }, { status: 403 });
  }
  const row = await prisma.systemSetting.findUnique({ where: { key: META_KIRIMAN_TAK_TERBACA_KEY } });
  let items: { waktu: string; kanal: string; isi: unknown }[] = [];
  try {
    items = JSON.parse(row?.value || "[]").map((x: any) => {
      let isi: unknown = x.isi;
      try {
        isi = JSON.parse(x.isi);
      } catch {}
      return { ...x, isi };
    });
  } catch {}
  return NextResponse.json({ ok: true, items });
}
