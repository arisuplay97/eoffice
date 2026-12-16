import { NextResponse, type NextRequest } from "next/server";
import { StatusAduan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import { checkRateLimit, incrementRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { isValidTrackingKey } from "@/lib/tracking";
import { ALASAN_LABEL, alasanStatus } from "@/lib/wa-shared";

export const dynamic = "force-dynamic";

function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w : `${w.slice(0, 2)}${"*".repeat(Math.min(w.length - 2, 4))}`))
    .join(" ");
}

const MAX_FAIL_PER_IP = 20;
const MAX_FAIL_GLOBAL = 500;

/** Blokir percobaan menebak kode link pantau. */
async function isBlocked(req: NextRequest) {
  const [ip, global] = await Promise.all([
    checkRateLimit(`LACAK_FAIL_${getClientIp(req)}`, MAX_FAIL_PER_IP),
    checkRateLimit("LACAK_FAIL", MAX_FAIL_GLOBAL),
  ]);
  return !ip.allowed || !global.allowed;
}

async function recordFail(req: NextRequest) {
  await Promise.all([
    incrementRateLimit(`LACAK_FAIL_${getClientIp(req)}`, 3600),
    incrementRateLimit("LACAK_FAIL", 3600),
  ]);
}

const TOO_MANY = () =>
  NextResponse.json({ ok: false, error: "Terlalu banyak percobaan. Coba lagi nanti." }, { status: 429 });

async function loadAduan(id: string, key: string) {
  if (!id || !isValidTrackingKey(id, key)) return null;
  return prisma.aduan.findUnique({
    where: { id },
    include: {
      cabang: { select: { nama: true } },
      statusLogs: { orderBy: { waktu: "asc" } },
      dokumentasi: { where: { isValid: true }, orderBy: { createdAt: "asc" } },
    },
  });
}

/** Data publik link pantau: tanpa nomor HP, nama disamarkan, nama petugas tidak ditampilkan. */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim().toUpperCase();
  const key = searchParams.get("k") || "";
  if (await isBlocked(req)) return TOO_MANY();

  const aduan = await loadAduan(id, key);
  if (!aduan) {
    await recordFail(req);
    return NextResponse.json({ ok: false, error: "Link pantau tidak valid." }, { status: 404 });
  }

  const reason = alasanStatus(aduan.status, aduan.statusLogs);
  const reasonLabel =
    aduan.status === StatusAduan.KENDALA || aduan.status === StatusAduan.DITUNDA
      ? ALASAN_LABEL[aduan.status]
      : null;

  return NextResponse.json({
    ok: true,
    aduan: {
      id: aduan.id,
      cabang: aduan.cabang.nama,
      nama: maskName(aduan.namaPelanggan),
      jenis: JENIS_GANGGUAN_LABELS[aduan.jenisGangguan],
      keterangan: aduan.keterangan,
      status: aduan.status,
      statusLabel: STATUS_LABELS[aduan.status],
      alasanStatus: reason,
      alasanStatusLabel: reason ? reasonLabel : null,
      waktuMasuk: aduan.waktuMasuk.toISOString(),
      waktuSelesai: aduan.waktuSelesai ? aduan.waktuSelesai.toISOString() : null,
      rating: aduan.rating,
      timeline: aduan.statusLogs.map((l) => ({
        status: l.statusBaru,
        label: STATUS_LABELS[l.statusBaru],
        waktu: l.waktu.toISOString(),
        keterangan: l.keterangan,
      })),
      wilayah: Array.from(new Set([aduan.desa, aduan.wilayah].flatMap((v) => (v || "").split(",")).map((v) => v.trim()).filter(Boolean))).join(", "),
      sumber: aduan.sumberAduan,
      slaJam: aduan.slaJam,
      waktuRespons: aduan.waktuRespons ? aduan.waktuRespons.toISOString() : null,
      ratingKomentar: aduan.ratingKomentar,
      foto: aduan.dokumentasi.slice(-24).map((d) => ({
        id: d.id,
        url: d.fotoUrl,
        tipe: d.tipeFoto,
        caption: d.caption,
        waktu: d.createdAt.toISOString(),
      })),
    },
    serverTime: new Date().toISOString(),
  });
}

/** Survei kepuasan: bisa diisi sejak aduan dibuat, hanya satu kali. */
export async function POST(req: NextRequest) {
  if (await isBlocked(req)) return TOO_MANY();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id || "").trim().toUpperCase();
  const rating = Number(body.rating);
  const komentar = String(body.komentar || "").trim().slice(0, 500);

  const aduan = await loadAduan(id, String(body.k || ""));
  if (!aduan) {
    await recordFail(req);
    return NextResponse.json({ ok: false, error: "Link pantau tidak valid." }, { status: 404 });
  }
  if (aduan.status === StatusAduan.BATAL) {
    return NextResponse.json({ ok: false, error: "Aduan ini dibatalkan dan tidak bisa dinilai." }, { status: 409 });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ ok: false, error: "Pilih nilai 1 sampai 5." }, { status: 400 });
  }

  const saved = await prisma.aduan.updateMany({
    where: { id: aduan.id, rating: null },
    data: { rating, ratingKomentar: komentar || null, ratingAt: new Date() },
  });
  if (saved.count === 0) {
    return NextResponse.json({ ok: false, error: "Penilaian untuk aduan ini sudah dikirim." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, rating });
}
