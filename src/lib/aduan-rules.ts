import { JenisGangguan, Prioritas, StatusAduan, SumberAduan, TipeDokumentasi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  extractAduanId,
  inferJenisGangguanLabel,
  inferPetugasIntent,
  normalizePetugasStatusTypos,
} from "@/lib/wa-keywords";

/**
 * Domain Rules SIAGA TIARA — dipindahkan 1:1 dari Apps Script V11.10–V12.13
 * - Auto-Priority engine (determineWhatsAppPriority_)
 * - Auto-Unit & Admin-only routing (Tagihan, Sambungan Baru)
 * - Status normalization dengan typo-fixer & aturan "selesai dicek" -> DIRESPONS
 * - Ticket ID generator 32-char bebas ambigu (tanpa 0/O/1/I) dengan collision check
 * - Branch resolver (PBD sebelum PRB, BKU sebelum BTK)
 * - Blocking Pengumuman Layanan matcher
 */

const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRandomCode(length = 4): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ID_ALPHABET.charAt(Math.floor(Math.random() * ID_ALPHABET.length));
  }
  return out;
}

export async function generateUniqueAduanId(kodeCabang: string): Promise<string> {
  const cleanKode =
    (kodeCabang || "PRY")
      .toUpperCase()
      .trim()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4) || "PRY";

  // 30 percobaan suffix 4 karakter (sesuai generateCabangAduanId_)
  for (let i = 0; i < 30; i++) {
    const candidate = `${cleanKode}${generateRandomCode(4)}`;
    const exists = await prisma.aduan.findUnique({ where: { id: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }

  // Fallback 20 percobaan suffix 5 karakter
  for (let i = 0; i < 20; i++) {
    const candidate = `${cleanKode}${generateRandomCode(5)}`;
    const exists = await prisma.aduan.findUnique({ where: { id: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }

  return `${cleanKode}${generateRandomCode(6)}`;
}

/**
 * Ekstrak ID Aduan dari teks pesan WA / pencarian
 * Mendukung format baru (PRY7K2A, BKU9M4X) maupun format legacy (PRY-20260503-0001, ADU-2026-0101)
 */
export function extractAduanIdFromText(text: string): string | null {
  return extractAduanId(text) || null;
}

export function normalizeAduanIdLookup(raw: string): { compact: string; rawUpper: string } {
  const rawUpper = String(raw || "").trim().toUpperCase();
  const compact = rawUpper.replace(/[\s_-]+/g, "");
  return { compact, rawUpper };
}

const JENIS_LABEL_TO_ENUM: Record<string, JenisGangguan> = {
  "Air Mati": JenisGangguan.AIR_MATI,
  "Tekanan Rendah": JenisGangguan.TEKANAN_RENDAH,
  "Air Keruh": JenisGangguan.AIR_KERUH,
  "Pipa Bocor": JenisGangguan.PIPA_BOCOR,
  "Meter Bermasalah": JenisGangguan.METER_BERMASALAH,
  Tagihan: JenisGangguan.TAGIHAN,
  "Sambungan Baru": JenisGangguan.SAMBUNGAN_BARU,
};

export function normalizeJenisGangguan(input?: string | null): JenisGangguan {
  if (!input) return JenisGangguan.LAINNYA;
  const label = inferJenisGangguanLabel(String(input));
  if (label) return JENIS_LABEL_TO_ENUM[label];
  const s = String(input).toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  if (s.includes("AIR_MATI") || s.includes("MATI") || s.includes("TIDAK_MENGALIR") || s.includes("MACET")) {
    return JenisGangguan.AIR_MATI;
  }
  if (s.includes("BOCOR") || s.includes("PIPA") || s.includes("PECAH")) {
    return JenisGangguan.PIPA_BOCOR;
  }
  if (s.includes("KERUH") || s.includes("KOTOR") || s.includes("BAU") || s.includes("BERWARNA")) {
    return JenisGangguan.AIR_KERUH;
  }
  if (s.includes("TEKANAN") || s.includes("KECIL") || s.includes("RENDAH") || s.includes("PELAN")) {
    return JenisGangguan.TEKANAN_RENDAH;
  }
  if (s.includes("METER") || s.includes("RUSAK") || s.includes("ANGKA")) {
    return JenisGangguan.METER_BERMASALAH;
  }
  if (s.includes("TAGIHAN") || s.includes("REKENING") || s.includes("BIAYA") || s.includes("BAYAR")) {
    return JenisGangguan.TAGIHAN;
  }
  if (s.includes("SAMBUNGAN") || s.includes("PASANG") || s.includes("BARU")) {
    return JenisGangguan.SAMBUNGAN_BARU;
  }
  return JenisGangguan.LAINNYA;
}

const EMERGENCY_KEYWORDS = [
  "bahaya",
  "darurat",
  "listrik",
  "tiang listrik",
  "setrum",
  "banjir",
  "tergenang",
  "jalan tergenang",
  "longsor",
  "pipa pecah",
  "pecah besar",
  "bocor besar",
  "bocor deras",
  "pipa induk",
  "semburan",
  "sembur",
  "jalan raya",
  "mengganggu jalan",
  "rumah sakit",
  "rs ",
  "puskesmas",
  "sekolah",
  "kantor pelayanan",
  "pemadam",
  "kebakaran",
];

const LOW_KEYWORDS = [
  "tagihan",
  "rekening",
  "bayar",
  "pembayaran",
  "sambungan baru",
  "pasang baru",
  "informasi",
  "tanya",
  "bertanya",
];

export function determineAutoPriority(
  jenis: JenisGangguan,
  keterangan?: string | null,
  explicitPrioritas?: string | null
): { prioritas: Prioritas; reason: string } {
  if (explicitPrioritas) {
    const p = explicitPrioritas.toUpperCase().trim();
    if (p && p !== "OTOMATIS" && p !== "AUTO") {
      if (p === "DARURAT" || p === "EMERGENCY" || p === "CRITICAL") {
        return { prioritas: Prioritas.DARURAT, reason: "Prioritas dipilih manual: Darurat" };
      }
      if (p === "TINGGI" || p === "HIGH" || p === "URGENT") {
        return { prioritas: Prioritas.TINGGI, reason: "Prioritas dipilih manual: Tinggi" };
      }
      if (p === "SEDANG" || p === "MEDIUM" || p === "NORMAL") {
        return { prioritas: Prioritas.SEDANG, reason: "Prioritas dipilih manual: Sedang" };
      }
      if (p === "RENDAH" || p === "LOW") {
        return { prioritas: Prioritas.RENDAH, reason: "Prioritas dipilih manual: Rendah" };
      }
    }
  }

  const text = String(keterangan || "").toLowerCase();

  if (jenis === JenisGangguan.TAGIHAN || jenis === JenisGangguan.SAMBUNGAN_BARU) {
    return { prioritas: Prioritas.RENDAH, reason: "Layanan administratif pelanggan" };
  }

  for (const kw of EMERGENCY_KEYWORDS) {
    if (text.includes(kw)) {
      return { prioritas: Prioritas.DARURAT, reason: `Terdeteksi kata kunci darurat: "${kw.trim()}"` };
    }
  }

  if (jenis === JenisGangguan.PIPA_BOCOR) {
    if (/(deras|besar|jalan|tergenang|bahaya|pecah|induk)/i.test(text)) {
      return { prioritas: Prioritas.DARURAT, reason: "Kebocoran pipa skala besar / membahayakan" };
    }
    return { prioritas: Prioritas.TINGGI, reason: "Kebocoran pipa distribusi/pelanggan" };
  }

  if (jenis === JenisGangguan.AIR_MATI) {
    return { prioritas: Prioritas.TINGGI, reason: "Gangguan suplai air mati" };
  }

  if (jenis === JenisGangguan.TEKANAN_RENDAH) {
    if (/(total|seharian|banyak|satu dusun|satu desa|se-desa|berhari)/i.test(text)) {
      return { prioritas: Prioritas.TINGGI, reason: "Tekanan rendah berdampak luas / berkepanjangan" };
    }
    return { prioritas: Prioritas.SEDANG, reason: "Gangguan tekanan air rendah" };
  }

  if (jenis === JenisGangguan.AIR_KERUH) {
    if (/(bau|hitam|berminyak|tidak layak|sakit|gatal|lumpur)/i.test(text)) {
      return { prioritas: Prioritas.TINGGI, reason: "Kualitas air tidak layak konsumsi" };
    }
    return { prioritas: Prioritas.SEDANG, reason: "Gangguan kejernihan air" };
  }

  if (jenis === JenisGangguan.METER_BERMASALAH) {
    return { prioritas: Prioritas.SEDANG, reason: "Gangguan meter air pelanggan" };
  }

  for (const kw of LOW_KEYWORDS) {
    if (text.includes(kw)) {
      return { prioritas: Prioritas.RENDAH, reason: "Pertanyaan / permintaan layanan administratif" };
    }
  }

  return { prioritas: Prioritas.SEDANG, reason: "Prioritas standar otomatis" };
}

export function getUnitByJenisGangguan(jenis: JenisGangguan): string {
  switch (jenis) {
    case JenisGangguan.TAGIHAN:
    case JenisGangguan.SAMBUNGAN_BARU:
    case JenisGangguan.METER_BERMASALAH:
      return "Hublang";
    case JenisGangguan.AIR_MATI:
    case JenisGangguan.TEKANAN_RENDAH:
    case JenisGangguan.PIPA_BOCOR:
    case JenisGangguan.AIR_KERUH:
      return "Teknik";
    default:
      return "Cabang";
  }
}

export function getKategoriLayananByJenis(jenis: JenisGangguan): string {
  if (jenis === JenisGangguan.TAGIHAN || jenis === JenisGangguan.SAMBUNGAN_BARU) {
    return "Layanan Pelanggan";
  }
  return "Gangguan Teknis";
}

export function isAdminRelatedJenis(jenis: JenisGangguan, keterangan?: string | null): boolean {
  if (jenis === JenisGangguan.TAGIHAN || jenis === JenisGangguan.SAMBUNGAN_BARU) return true;
  const text = String(keterangan || "").toLowerCase();
  return /(tagihan|rekening|administrasi|sambungan baru|pasang baru|balik nama)/i.test(text);
}

/**
 * Normalisasi Status dengan typo-fixer petugas & aturan kritis:
 * "selesai dicek" / "selesai di cek" -> DIRESPONS (BUKAN SELESAI!)
 */
const STATUS_LABEL_ENUM: Record<string, StatusAduan> = {
  Baru: StatusAduan.BARU,
  Direspons: StatusAduan.DIRESPONS,
  Proses: StatusAduan.PROSES,
  "Dalam Pengerjaan": StatusAduan.DALAM_PENGERJAAN,
  Kendala: StatusAduan.KENDALA,
  Selesai: StatusAduan.SELESAI,
  Ditunda: StatusAduan.DITUNDA,
  Batal: StatusAduan.BATAL,
};

export function normalizeStatusInput(input?: string | null): StatusAduan | null {
  if (!input) return null;
  let s = String(input)
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

  s = normalizePetugasStatusTypos(s)
    .replace(/\b(done|beres|tuntas)\b/g, "selesai")
    .replace(/\b(tunda|pending|di tunda)\b/g, "ditunda")
    .replace(/\b(cancel|dibatalkan|batalkan)\b/g, "batal");

  // Kalimat bebas petugas: hasil akhir menang atas "pengerjaan", "belum selesai" bukan Selesai,
  // dan "selesai dicek" berarti Direspons.
  if (s.includes(" ")) {
    const intent = inferPetugasIntent(s, false);
    if (intent && intent.status) return STATUS_LABEL_ENUM[intent.status] ?? null;
    if (/\b(belum|tidak|blm)\s+selesai\b/.test(s)) return null;
  }
  if (/(verifikasi\s+awal|survei|survey)/.test(s)) return StatusAduan.DIRESPONS;

  if (s === "baru" || s === "new") return StatusAduan.BARU;
  if (s.includes("respon")) return StatusAduan.DIRESPONS;
  if (s.includes("dalam pengerjaan") || s.includes("pengerjaan") || s.includes("dikerjakan")) {
    return StatusAduan.DALAM_PENGERJAAN;
  }
  if (s.includes("proses") || s === "in progress") return StatusAduan.PROSES;
  if (s.includes("kendala") || s.includes("menunggu material") || s.includes("menunggu jadwal")) {
    return StatusAduan.KENDALA;
  }
  if (s.includes("selesai")) return StatusAduan.SELESAI;
  if (s.includes("ditunda")) return StatusAduan.DITUNDA;
  if (s.includes("batal")) return StatusAduan.BATAL;

  return null;
}

export function normalizeSumberAduan(input?: string | null, fallback: SumberAduan = SumberAduan.WHATSAPP): SumberAduan {
  if (!input) return fallback;
  const s = String(input).toUpperCase().trim();
  if (s.includes("APLIKASI") || s.includes("MOBILE") || s.includes("TIARA") || s === "APP") return SumberAduan.APLIKASI;
  if (s.includes("WHATSAPP") || s === "WA" || s.includes("TELEPON") || s.includes("CALL") || s.includes("PHONE")) {
    return SumberAduan.WHATSAPP;
  }
  if (s.includes("LANGSUNG") || s.includes("LOKET") || s.includes("WALK") || s.includes("DASHBOARD") || s.includes("MANUAL") || s.includes("WEB")) {
    return SumberAduan.LANGSUNG;
  }
  if (s.includes("FACEBOOK") || s === "FB" || s.includes("MESSENGER")) return SumberAduan.FACEBOOK;
  if (s.includes("INSTAGRAM") || s === "IG") return SumberAduan.INSTAGRAM;
  return fallback;
}

export function normalizeTipeDokumentasi(input?: string | null): TipeDokumentasi {
  const s = String(input || "").toUpperCase().trim();
  if (s.includes("SELESAI") || s.includes("SESUDAH") || s.includes("SETELAH") || s.includes("FINAL")) {
    return TipeDokumentasi.FOTO_SELESAI;
  }
  if (s.includes("RESPON") || s.includes("CEK") || s.includes("SURVE")) {
    return TipeDokumentasi.FOTO_RESPONS;
  }
  if (s.includes("SEBELUM") || s.includes("AWAL")) {
    return TipeDokumentasi.FOTO_SEBELUM;
  }
  return TipeDokumentasi.FOTO_PROSES;
}

export const TIPE_DOKUMENTASI_LABELS: Record<TipeDokumentasi, string> = {
  [TipeDokumentasi.FOTO_RESPONS]: "Foto Respons",
  [TipeDokumentasi.FOTO_SEBELUM]: "Foto Sebelum",
  [TipeDokumentasi.FOTO_PROSES]: "Foto Proses",
  [TipeDokumentasi.FOTO_SELESAI]: "Foto Selesai",
};

/**
 * Resolve cabang by cuid `id`, `kode` (e.g. PRY/BKU/PBD), or `nama`/`wilayah`.
 * Memastikan nama lebih spesifik (Praya Barat Daya, Batukliang Utara) dicocokkan sebelum Praya Barat / Batukliang.
 */
export async function resolveCabang(
  input?: string | null,
  wilayahFallback?: string | null
) {
  const allCabang = await prisma.cabang.findMany({ where: { aktif: true } });
  if (allCabang.length === 0) return null;

  const tryMatch = (raw?: string | null) => {
    const val = String(raw || "").trim();
    if (!val || val.toLowerCase() === "semua" || val.toLowerCase() === "all") return null;

    // 1. Exact ID or Kode
    const exactIdOrKode = allCabang.find(
      (c) => c.id === val || c.kode.toUpperCase() === val.toUpperCase()
    );
    if (exactIdOrKode) return exactIdOrKode;

    const clean = val.toLowerCase().replace(/^cabang\s+/i, "").trim();

    // 2. Exact nama / wilayah match
    const exactName = allCabang.find(
      (c) =>
        c.nama.toLowerCase() === val.toLowerCase() ||
        c.nama.toLowerCase().replace(/^cabang\s+/i, "") === clean ||
        c.wilayah.toLowerCase() === clean
    );
    if (exactName) return exactName;

    // 3. Longest-name-first substring match (so "praya barat daya" beats "praya barat" and "praya")
    const sorted = [...allCabang].sort((a, b) => b.wilayah.length - a.wilayah.length);
    for (const c of sorted) {
      const w = c.wilayah.toLowerCase();
      if (clean.includes(w) || w.includes(clean)) return c;
    }

    return null;
  };

  return tryMatch(input) || tryMatch(wilayahFallback) || null;
}

/**
 * Ekstrak koordinat GPS dari teks biasa atau link Google Maps
 */
export function extractCoordinatesFromText(text?: string | null): {
  latitude: number;
  longitude: number;
  linkMaps: string;
} | null {
  const s = String(text || "");
  if (!s) return null;

  // Match patterns like "-8.704215, 116.273102" or "q=-8.7042,116.2731" or "@-8.7042,116.2731"
  const m = s.match(/(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{2,3}\.\d{3,})/);
  if (!m) return null;

  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  return {
    latitude: lat,
    longitude: lng,
    linkMaps: `https://www.google.com/maps?q=${lat},${lng}`,
  };
}

/**
 * Cek apakah ada Pengumuman Layanan aktif yang memblokir/memperingatkan aduan massal (cegahAduan=true)
 */
export async function findMatchingBlockingPengumuman(params: {
  cabangId: string;
  wilayah?: string | null;
  jenisGangguan: JenisGangguan;
}) {
  const now = new Date();
  const active = await prisma.pengumumanLayanan.findMany({
    where: {
      status: "AKTIF",
      cegahAduan: true,
      mulai: { lte: now },
      selesai: { gte: now },
      OR: [{ cabangId: null }, { cabangId: params.cabangId }],
    },
    include: { cabang: { select: { nama: true, wilayah: true } } },
    orderBy: { mulai: "desc" },
  });

  const wilayahInput = String(params.wilayah || "").toLowerCase().trim();
  const jenisLabel = params.jenisGangguan.toLowerCase().replace(/_/g, " ");

  for (const p of active) {
    // Check jenisDicegah
    const jenisRules = String(p.jenisDicegah || "air mati, air kecil, tekanan rendah")
      .toLowerCase()
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    const jenisMatch =
      jenisRules.includes("*") ||
      jenisRules.includes("semua") ||
      jenisRules.some((r) => jenisLabel.includes(r) || r.includes(jenisLabel));

    if (!jenisMatch) continue;

    // Check wilayahTerdampak (blank = seluruh cabang)
    const targetWilayah = String(p.wilayahTerdampak || "").toLowerCase().trim();
    if (!targetWilayah || targetWilayah === "semua" || targetWilayah === "*") {
      return p;
    }

    if (wilayahInput) {
      const tokens = targetWilayah
        .split(/[,;/\n]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (tokens.some((t) => wilayahInput.includes(t) || t.includes(wilayahInput))) {
        return p;
      }
    }
  }

  return null;
}
