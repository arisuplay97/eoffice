import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, isAdminRole } from "@/lib/auth";
import { getAllRuntimeSettings, upsertRuntimeSetting } from "@/lib/settings";
import {
  balasKomentar,
  buatDrafBalasan,
  buatRingkasanMingguan,
  getMedsosSettings,
  nilaiUlangDenganAi,
  sinkronMedsos,
} from "@/lib/medsos-center";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SENTIMEN = ["POSITIF", "NETRAL", "NEGATIF"];
const STATUS = ["BARU", "SELESAI", "DIABAIKAN"];
const SUMBER_GRUP: Record<string, string[]> = {
  BERITA: ["BERITA"],
  INSTAGRAM: ["IG_KOMENTAR", "IG_TAG"],
  FACEBOOK: ["FB_KOMENTAR", "FB_TAG"],
};

async function requireAdmin() {
  const user = await getSession();
  if (!user) return { error: NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 }) };
  if (!isAdminRole(user.role)) {
    return { error: NextResponse.json({ ok: false, error: "Hanya admin pusat." }, { status: 403 }) };
  }
  return { user };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const sp = req.nextUrl.searchParams;
    if (sp.get("count") === "1") {
      const baru = await prisma.medsosMention.count({
        where: { status: "BARU", sentimen: "NEGATIF", publishedAt: { gte: new Date(Date.now() - 90 * 86400000) } },
      });
      return NextResponse.json({ ok: true, baru });
    }

    const where: Record<string, unknown> = {};
    const grup = SUMBER_GRUP[String(sp.get("sumber") || "").toUpperCase()];
    if (grup) where.sumber = { in: grup };
    if (String(sp.get("sumber") || "").toUpperCase() === "DIREKSI") where.tentangDireksi = true;
    const sentimen = String(sp.get("sentimen") || "").toUpperCase();
    if (SENTIMEN.includes(sentimen)) where.sentimen = sentimen;
    const status = String(sp.get("status") || "").toUpperCase();
    if (STATUS.includes(status)) where.status = status;
    else where.status = { not: "DIABAIKAN" };

    const now = Date.now();
    const d7 = new Date(now - 30 * 86400000);
    const d14 = new Date(now - 60 * 86400000);
    const aktif = { status: { not: "DIABAIKAN" } };
    // Daftar dan kartu Direksi paling jauh menampilkan sebutan 3 bulan terakhir; yang lebih lama tetap tersimpan.
    const d90 = new Date(now - 90 * 86400000);
    const hariDaftar = [7, 30].find((h) => String(h) === sp.get("hari")) || 90;
    where.publishedAt = { gte: new Date(now - hariDaftar * 86400000) };

    const [items, mingguIni, mingguLalu, harian, perluTindak, kandidatSorotan, direksi, komentar, belumAi] = await Promise.all([
      prisma.medsosMention.findMany({
        where,
        orderBy: [{ mendesak: "desc" }, { publishedAt: "desc" }],
        take: 150,
      }),
      prisma.medsosMention.findMany({
        where: { ...aktif, publishedAt: { gte: d7 } },
        select: { sentimen: true, topik: true, wilayah: true, sumber: true, tentangDireksi: true },
      }),
      prisma.medsosMention.groupBy({
        by: ["sentimen"],
        where: { ...aktif, publishedAt: { gte: d14, lt: d7 } },
        _count: true,
      }),
      prisma.medsosMention.findMany({
        where: { ...aktif, publishedAt: { gte: d7 } },
        select: { sentimen: true, publishedAt: true },
      }),
      prisma.medsosMention.count({ where: { status: "BARU", sentimen: "NEGATIF", publishedAt: { gte: d90 } } }),
      prisma.medsosMention.findMany({
        where: { ...aktif, sumber: "BERITA", gambar: { not: null }, publishedAt: { gte: d7 } },
        orderBy: { publishedAt: "desc" },
        take: 12,
      }),
      prisma.medsosMention.findMany({
        where: { ...aktif, tentangDireksi: true, publishedAt: { gte: d90 } },
        orderBy: { publishedAt: "desc" },
        take: 4,
      }),
      prisma.medsosMention.findMany({
        where: { ...aktif, sumber: { not: "BERITA" }, penulis: { not: null }, publishedAt: { gte: d7 } },
        orderBy: { publishedAt: "desc" },
        select: { penulis: true, sumber: true, sentimen: true, isi: true, publishedAt: true, url: true },
      }),
      prisma.medsosMention.count({ where: { ...aktif, sentimenOleh: "KATA_KUNCI" } }),
    ]);

    // Akun paling vokal: akun medsos dengan sebutan terbanyak dalam 30 hari.
    const akun = new Map<string, { nama: string; platform: string; jumlah: number; positif: number; netral: number; negatif: number; terakhir: string; terakhirAt: Date; url: string | null }>();
    let tanpaNama = 0;
    for (const k of komentar) {
      const nama = k.penulis as string;
      if (/^Pengguna (Instagram|Facebook)$/.test(nama)) {
        tanpaNama++;
        continue;
      }
      const platform = k.sumber.startsWith("IG") ? "INSTAGRAM" : "FACEBOOK";
      const key = `${platform}:${nama.toLowerCase()}`;
      let a = akun.get(key);
      if (!a) {
        a = { nama, platform, jumlah: 0, positif: 0, netral: 0, negatif: 0, terakhir: k.isi.slice(0, 160), terakhirAt: k.publishedAt, url: k.url };
        akun.set(key, a);
      }
      a.jumlah++;
      if (k.sentimen === "POSITIF") a.positif++;
      else if (k.sentimen === "NEGATIF") a.negatif++;
      else a.netral++;
    }
    const vokal = Array.from(akun.values())
      .filter((a) => a.jumlah >= 2)
      .sort((x, y) => y.jumlah - x.jumlah || y.negatif - x.negatif || y.terakhirAt.getTime() - x.terakhirAt.getTime())
      .slice(0, 6);

    // Sorotan: berita bergambar; yang negatif didahulukan, lalu yang terbaru.
    const sorotan = [...kandidatSorotan]
      .sort((a, b) => Number(b.sentimen === "NEGATIF") - Number(a.sentimen === "NEGATIF"))
      .slice(0, 3);

    const hitung = (rows: Array<{ sentimen: string }>, s: string) => rows.filter((r) => r.sentimen === s).length;
    const lalu = (s: string) => mingguLalu.find((r) => r.sentimen === s)?._count ?? 0;
    const peringkat = (key: "topik" | "wilayah") => {
      const m = new Map<string, number>();
      for (const r of mingguIni) if (r[key]) m.set(r[key] as string, (m.get(r[key] as string) || 0) + 1);
      return Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([nama, jumlah]) => ({ nama, jumlah }));
    };

    // Grafik 30 hari, tanggal menurut WITA
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" });
    const hari = new Map<string, { tanggal: string; positif: number; netral: number; negatif: number }>();
    for (let i = 29; i >= 0; i--) {
      const t = fmt.format(new Date(now - i * 86400000));
      hari.set(t, { tanggal: t, positif: 0, netral: 0, negatif: 0 });
    }
    for (const r of harian) {
      const h = hari.get(fmt.format(r.publishedAt));
      if (!h) continue;
      if (r.sentimen === "POSITIF") h.positif++;
      else if (r.sentimen === "NEGATIF") h.negatif++;
      else h.netral++;
    }

    const rt = await getAllRuntimeSettings();
    let ringkasan: { at: string; text: string } | null = null;
    try {
      ringkasan = rt.MEDSOS_RINGKASAN ? JSON.parse(rt.MEDSOS_RINGKASAN) : null;
    } catch {
      ringkasan = null;
    }

    return NextResponse.json({
      ok: true,
      items,
      stats: {
        total: mingguIni.length,
        positif: hitung(mingguIni, "POSITIF"),
        netral: hitung(mingguIni, "NETRAL"),
        negatif: hitung(mingguIni, "NEGATIF"),
        lalu: { positif: lalu("POSITIF"), netral: lalu("NETRAL"), negatif: lalu("NEGATIF") },
        perluTindak,
        perSumber: {
          berita: mingguIni.filter((r) => r.sumber === "BERITA").length,
          instagram: mingguIni.filter((r) => r.sumber.startsWith("IG")).length,
          facebook: mingguIni.filter((r) => r.sumber.startsWith("FB")).length,
        },
        direksi: mingguIni.filter((r) => r.tentangDireksi).length,
        topik: peringkat("topik"),
        wilayah: peringkat("wilayah"),
        harian: Array.from(hari.values()),
      },
      ringkasan,
      sorotan,
      direksi,
      vokal,
      vokalTanpaNama: tanpaNama,
      belumAi,
      settings: await getMedsosSettings(),
    });
  } catch (err) {
    console.error("[GET /api/medsos]", err);
    return NextResponse.json({ ok: false, error: "Terjadi kesalahan server." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "");
    const id = String(body.id || "");

    if (action === "sync") {
      const r = await sinkronMedsos();
      return NextResponse.json({ ok: true, ...r });
    }

    if (action === "settings") {
      const yn = (v: unknown) => (v ? "YA" : "TIDAK");
      if (typeof body.namaDireksi === "string") {
        await upsertRuntimeSetting("MEDSOS_NAMA_DIREKSI", body.namaDireksi.slice(0, 200).trim());
      }
      if (typeof body.kataKunci === "string") {
        await upsertRuntimeSetting("MEDSOS_KATA_KUNCI", body.kataKunci.slice(0, 300).trim());
      }
      for (const [k, key] of [
        ["beritaEnabled", "MEDSOS_BERITA_ENABLED"],
        ["igKomentarEnabled", "MEDSOS_IG_KOMENTAR_ENABLED"],
        ["fbKomentarEnabled", "MEDSOS_FB_KOMENTAR_ENABLED"],
        ["igTagEnabled", "MEDSOS_IG_TAG_ENABLED"],
        ["fbTagEnabled", "MEDSOS_FB_TAG_ENABLED"],
        ["aiEnabled", "MEDSOS_AI_ENABLED"],
      ] as const) {
        if (typeof body[k] === "boolean") await upsertRuntimeSetting(key, yn(body[k]));
      }
      return NextResponse.json({ ok: true, settings: await getMedsosSettings() });
    }

    if (action === "ringkasan") {
      const st = await getMedsosSettings();
      if (!st.aiEnabled || !st.aiSiap) {
        return NextResponse.json({ ok: false, error: "Fitur AI mati atau API AI belum diatur di Integrasi API." }, { status: 400 });
      }
      const r = await buatRingkasanMingguan();
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }

    if (action === "nilaiUlang") {
      const st = await getMedsosSettings();
      if (!st.aiEnabled || !st.aiSiap) {
        return NextResponse.json({ ok: false, error: "Fitur AI mati atau API AI belum diatur di Integrasi API." }, { status: 400 });
      }
      const r = await nilaiUlangDenganAi();
      if (r.dinilai === 0 && r.sisa > 0) {
        return NextResponse.json({ ok: false, error: "AI tidak memberi jawaban yang bisa dibaca. Coba lagi, atau periksa API AI di Integrasi API." }, { status: 400 });
      }
      return NextResponse.json({ ok: true, ...r });
    }

    if (!id) return NextResponse.json({ ok: false, error: "ID sebutan wajib." }, { status: 400 });

    if (action === "status") {
      const status = String(body.status || "").toUpperCase();
      if (!STATUS.includes(status)) return NextResponse.json({ ok: false, error: "Status tidak dikenal." }, { status: 400 });
      const aduanId = typeof body.aduanId === "string" && body.aduanId ? body.aduanId.slice(0, 40) : undefined;
      await prisma.medsosMention.update({ where: { id }, data: { status, ...(aduanId ? { aduanId } : {}) } });
      return NextResponse.json({ ok: true });
    }

    if (action === "sentimen") {
      const sentimen = String(body.sentimen || "").toUpperCase();
      if (!SENTIMEN.includes(sentimen)) return NextResponse.json({ ok: false, error: "Sentimen tidak dikenal." }, { status: 400 });
      await prisma.medsosMention.update({
        where: { id },
        data: { sentimen, sentimenOleh: "ADMIN", ...(sentimen !== "NEGATIF" ? { mendesak: false } : {}) },
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "draf") {
      const st = await getMedsosSettings();
      if (!st.aiEnabled || !st.aiSiap) {
        return NextResponse.json({ ok: false, error: "Fitur AI mati atau API AI belum diatur di Integrasi API." }, { status: 400 });
      }
      const r = await buatDrafBalasan(id);
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }

    if (action === "balas") {
      const pesan = String(body.pesan || "").trim().slice(0, 1000);
      if (!pesan) return NextResponse.json({ ok: false, error: "Balasan masih kosong." }, { status: 400 });
      const r = await balasKomentar(id, pesan);
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }

    return NextResponse.json({ ok: false, error: "Aksi tidak dikenal." }, { status: 400 });
  } catch (err) {
    console.error("[POST /api/medsos]", err);
    return NextResponse.json({ ok: false, error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
