import { normalizeCustomerTypoText } from "@/lib/wa-ai-customer";
/**
 * Pengenal kata kunci bot WhatsApp SIAGA TIARA, diporting dari Apps Script V12.13
 * (04_WhatsApp_Core, 05_Pelanggan_Menu_Aduan, 07_Petugas_Flow_Dokumentasi, 09_WhatsApp_Webhook).
 * Modul ini murni (tanpa database) agar bisa diuji langsung.
 */

const CABANG_CODES = "PBD|PRBD|PRY|PTE|PRB|PRT|PJT|JGT|KPG|JNP|BKU|BTU|BTK|PGR|LNY|ADU";
const ID_CHARS = "[A-HJ-NP-Z2-9]{4,8}";

// ---------------------------------------------------------------------
// ID ADUAN (extractAduanId_ / normalizeAduanIdHyphen_)
// ---------------------------------------------------------------------

export function normalizeAduanIdHyphen(id: string): string {
  const s = String(id || "").toUpperCase().trim().replace(/\s+/g, "-").replace(/_/g, "-");
  const r = s.match(new RegExp(`^(${CABANG_CODES})-?(${ID_CHARS})$`));
  if (r) return r[1] + r[2];
  const m = s.match(new RegExp(`^(${CABANG_CODES})-?(\\d{8})-?(\\d{4})$`));
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return s;
}

export function extractAduanId(text: string): string {
  // Kata "aduan/aduannya/aduanku" bukan ID tiket berawalan ADU.
  const upper = String(text || "").trim().toUpperCase().replace(/\bADUAN[A-Z]*\b/g, " ");
  if (!upper.trim()) return "";

  const random = upper.match(new RegExp(`\\b(?:${CABANG_CODES})-?${ID_CHARS}\\b`));
  if (random) return normalizeAduanIdHyphen(random[0]);

  const legacy = upper.match(new RegExp(`\\b(?:${CABANG_CODES})-?\\d{8}-?\\d{4}\\b`));
  if (legacy) return normalizeAduanIdHyphen(legacy[0]);

  const loose = upper.match(new RegExp(`\\b(${CABANG_CODES})[\\s_-]*(\\d{8})[\\s_-]*(\\d{4})\\b`));
  if (loose) return `${loose[1]}-${loose[2]}-${loose[3]}`;

  const looseRandom = upper.match(new RegExp(`\\b(${CABANG_CODES})[\\s_-]*(${ID_CHARS})\\b`));
  if (looseRandom) return looseRandom[1] + looseRandom[2];

  return "";
}

// ---------------------------------------------------------------------
// PETUGAS: salah ketik status, maksud pesan, target foto
// ---------------------------------------------------------------------

const PETUGAS_STATUS_TYPO_MAP: Array<[RegExp, string]> = [
  [/\b(selsai|slesai|seselai|selesei|selesay|selese|slesei|seleai|selsesai|slsai|selesi)\b/g, "selesai"],
  [/\bsdh selesai\b/g, "sudah selesai"],
  [/\b(repon|respn|resfon|respom|resepon|respond|reponn|respone|ripon|rspon|responn)\b/g, "respon"],
  [/\b(direpon|direspn|direponn)\b/g, "direspon"],
  [/\b(proces|prosess|prosesss)\b/g, "proses"],
  [/\b(pngerjaan|pengerjan)\b/g, "pengerjaan"],
  [/\b(kendal|kndala)\b/g, "kendala"],
  [/\bbtal\b/g, "batal"],
  [/\bditnda\b/g, "ditunda"],
];

export function normalizePetugasStatusTypos(text: string): string {
  let s = String(text ?? "");
  for (const [re, to] of PETUGAS_STATUS_TYPO_MAP) s = s.replace(re, to);
  return s;
}

export type StatusLabel =
  | "Baru"
  | "Direspons"
  | "Proses"
  | "Dalam Pengerjaan"
  | "Kendala"
  | "Selesai"
  | "Ditunda"
  | "Batal";

export type JenisFotoLabel = "Foto Respons" | "Foto Sebelum" | "Foto Proses" | "Foto Selesai" | "Foto Lainnya";

export interface PetugasIntent {
  action: "" | "foto" | "status";
  status: "" | StatusLabel;
  jenisFoto: "" | JenisFotoLabel;
  catatan: string;
}

const hasAny = (text: string, words: string[]) => words.some((w) => text.includes(w));

/** inferPetugasSemiAiIntent_ */
export function inferPetugasIntent(message: string, hasMedia: boolean): PetugasIntent | null {
  const lower = normalizePetugasStatusTypos(String(message || "").toLowerCase());
  const intent: PetugasIntent = { action: "", status: "", jenisFoto: "", catatan: String(message || "").trim() };

  if (hasMedia || hasAny(lower, ["foto", "gambar", "dokumentasi"])) {
    intent.action = "foto";
    if (hasAny(lower, ["foto sebelum", "kondisi awal"])) intent.jenisFoto = "Foto Sebelum";
    else if (hasAny(lower, ["foto proses", "saat dikerjakan"])) intent.jenisFoto = "Foto Proses";
    else if (hasAny(lower, ["foto selesai", "foto sesudah", "dokumentasi selesai"])) intent.jenisFoto = "Foto Selesai";
    else intent.jenisFoto = "Foto Lainnya";
  }

  const belumSelesai = hasAny(lower, ["belum selesai", "tidak selesai", "blm selesai"]);
  const cek = hasAny(lower, [
    "cek awal",
    "cek lokasi",
    "sudah cek",
    "sudah saya cek",
    "sudah kami cek",
    "di cek",
    "dicek",
    "telah dicek",
    "selesai di cek",
    "selesai dicek",
    "selesai saya cek",
  ]);
  const finalResult = hasAny(lower, [
    "sudah normal",
    "air normal",
    "air sudah jalan",
    "sudah mengalir",
    "sudah diperbaiki",
    "selesai diperbaiki",
    "pekerjaan selesai",
    "perbaikan selesai",
    "sudah beres",
    "beres",
    "tuntas",
  ]);

  if (!belumSelesai && cek && !finalResult) {
    intent.action = intent.action || "status";
    intent.status = "Direspons";
    if (hasMedia && (!intent.jenisFoto || intent.jenisFoto === "Foto Lainnya" || intent.jenisFoto === "Foto Selesai")) {
      intent.jenisFoto = "Foto Respons";
    }
    return intent;
  }

  if (!belumSelesai && (finalResult || (lower.includes("selesai") && !cek))) {
    intent.action = intent.action || "status";
    intent.status = "Selesai";
    if (hasMedia || lower.includes("foto")) intent.jenisFoto = "Foto Selesai";
    return intent;
  }

  if (
    hasAny(lower, [
      "kendala",
      "menunggu",
      "material",
      "belum bisa",
      "tidak bisa",
      "perlu koordinasi",
      "perlu penggalian",
      "lokasi belum jelas",
      "pelanggan tidak bisa dihubungi",
    ])
  ) {
    intent.action = intent.action || "status";
    intent.status = "Kendala";
    return intent;
  }

  if (hasAny(lower, ["dalam pengerjaan", "sedang dikerjakan", "mulai dikerjakan", "pengerjaan", "proses", "perbaikan"])) {
    intent.action = intent.action || "status";
    intent.status = "Dalam Pengerjaan";
    return intent;
  }

  if (
    hasAny(lower, [
      "respons",
      "respon",
      "cek awal",
      "sudah cek",
      "cek lokasi",
      "di cek",
      "dicek",
      "verifikasi",
      "survei",
      "survey",
      "tinjau",
    ])
  ) {
    intent.action = intent.action || "status";
    intent.status = "Direspons";
    if (hasMedia && (!intent.jenisFoto || intent.jenisFoto === "Foto Lainnya")) intent.jenisFoto = "Foto Respons";
    return intent;
  }

  return intent.action ? intent : null;
}

export interface PetugasPhotoTarget {
  jenisFoto: JenisFotoLabel;
  autoFinish: boolean;
  autoStatus: StatusLabel;
  label: string;
  contoh: string;
}

/** buildPetugasCaptionPhotoTarget_ */
export function buildPetugasPhotoTarget(status: string): PetugasPhotoTarget | null {
  if (status === "Selesai") {
    return { jenisFoto: "Foto Selesai", autoFinish: true, autoStatus: "Selesai", label: "Selesai", contoh: "081907941188 selesai" };
  }
  if (status === "Direspons") {
    return {
      jenisFoto: "Foto Respons",
      autoFinish: false,
      autoStatus: "Dalam Pengerjaan",
      label: "Respons / Proses",
      contoh: "081907941188 respon",
    };
  }
  if (status === "Dalam Pengerjaan") {
    return {
      jenisFoto: "Foto Proses",
      autoFinish: false,
      autoStatus: "Dalam Pengerjaan",
      label: "Dalam Pengerjaan",
      contoh: "081907941188 respon",
    };
  }
  if (status === "Kendala") {
    return { jenisFoto: "Foto Lainnya", autoFinish: false, autoStatus: "Kendala", label: "Kendala", contoh: "PRBKT3Q respon" };
  }
  return null;
}

/** normalizeInputStatus_ (versi ZZ_Final) untuk pilihan status dari menu. */
export function normalizeInputStatusLabel(value: string): "" | StatusLabel {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const lower = normalizePetugasStatusTypos(raw.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " "));
  if (
    hasAny(lower, ["cek awal", "cek lokasi", "verifikasi awal", "direspon", "direspons"]) ||
    lower === "respons" ||
    lower === "respon"
  ) {
    return "Direspons";
  }
  if (lower.includes("dalam pengerjaan") || lower === "pengerjaan" || lower === "dikerjakan") return "Dalam Pengerjaan";
  if (hasAny(lower, ["kendala", "material", "jadwal"])) return "Kendala";
  if (lower.includes("proses")) return "Proses";
  if (lower.includes("selesai")) return "Selesai";
  if (lower.includes("tunda")) return "Ditunda";
  if (lower.includes("batal") || lower.includes("cancel")) return "Batal";
  if (lower.includes("baru")) return "Baru";
  return "";
}

// ---------------------------------------------------------------------
// PETUGAS: perintah tanpa ID (No HP / No Pelanggan / nama + cabang)
// ---------------------------------------------------------------------

export function normalizeCaptionMatchText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[*`_~]/g, " ")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function digitsToPhone62(raw: string): string {
  let d = String(raw || "").replace(/[^0-9]/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d;
}

export interface CustomerRefs {
  phones: string[];
  noPelangganList: string[];
  labels: string[];
}

/** extractPetugasCaptionCustomerRefs_ */
export function extractCustomerRefs(text: string): CustomerRefs {
  const raw = String(text || "").trim();
  const result: CustomerRefs = { phones: [], noPelangganList: [], labels: [] };
  if (!raw) return result;
  const add = (arr: string[], v: string) => {
    if (v && !arr.includes(v)) arr.push(v);
  };

  for (const m of raw.match(/(?:\+?62|0)?8[0-9\s-]{7,17}/g) || []) {
    const norm = digitsToPhone62(m);
    if (/^62[0-9]{8,14}$/.test(norm)) {
      add(result.phones, norm);
      add(result.labels, `No HP ${norm}`);
    }
  }

  const looksLikePhone = (digits: string) =>
    /^08[0-9]{8,14}$/.test(digits) || /^628[0-9]{7,13}$/.test(digits) || /^8[0-9]{8,13}$/.test(digits);
  const addNoPel = (value: string, fromLabel: boolean) => {
    const digits = String(value || "").replace(/[^0-9]/g, "");
    if (!digits || digits.length < 5 || digits.length > 20) return;
    if (!fromLabel && looksLikePhone(digits)) return;
    add(result.noPelangganList, digits);
    add(result.labels, `No Pelanggan ${digits}`);
  };

  const labelRegex =
    /\b(?:no\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan|idpel|no\s*pel|nopel|nopa|id)\b\s*[:=-]?\s*([0-9][0-9\s-]{4,24})/gi;
  let lm: RegExpExecArray | null;
  while ((lm = labelRegex.exec(raw)) !== null) addNoPel(lm[1], true);
  const numberRegex = /\b[0-9][0-9\s-]{4,24}\b/g;
  let nm: RegExpExecArray | null;
  while ((nm = numberRegex.exec(raw)) !== null) addNoPel(nm[0], false);

  return result;
}

const CAPTION_REMOVE_WORDS = [
  "sudah selesai", "sdh selesai", "udh selesai", "telah selesai", "sudah beres",
  "foto selesai", "dokumentasi selesai", "selesai", "beres", "tuntas",
  "sudah normal", "air sudah normal", "air normal", "normal",
  "sudah di respon", "sudah direspons", "sudah direspon", "sudah respons", "sudah respon",
  "telah di respon", "telah direspons", "telah direspon", "di respon", "direspons", "direspon",
  "respons", "respon", "cek awal", "sudah cek", "sudah saya cek", "cek lokasi", "dicek",
  "dalam pengerjaan", "sedang dikerjakan", "mulai dikerjakan", "pengerjaan", "proses", "perbaikan",
  "kendala", "menunggu material", "menunggu", "material", "belum bisa", "tidak bisa",
  "foto", "gambar", "dokumentasi", "bukti", "laporan", "aduan",
  "atas nama", "nama pelanggan", "nama", "pelanggan", "cabang", "unit",
  "di", "ke", "untuk", "pak", "bu", "bapak", "ibu",
];

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** extractCustomerNameFromPetugasCaption_ */
export function extractCustomerNameFromCaption(text: string, cabangWords: string[] = []): string {
  const raw = normalizePetugasStatusTypos(String(text || "").trim());
  if (!raw) return "";
  const commaParts = raw.split(",");
  const part = commaParts.length > 1 ? commaParts.slice(1).join(" ") : raw;
  let clean = normalizeCaptionMatchText(part);
  if (!clean || clean.length < 2) clean = normalizeCaptionMatchText(raw);

  const strip = (w: string) => {
    const nw = normalizeCaptionMatchText(w);
    if (nw) clean = clean.replace(new RegExp(`(^|\\s)${escapeRegex(nw)}(?=\\s|$)`, "g"), " ");
  };
  CAPTION_REMOVE_WORDS.forEach(strip);
  cabangWords.forEach(strip);
  return clean.replace(/\s+/g, " ").trim();
}

/** aduanNameMatchesPetugasCaption_ */
export function aduanNameMatches(aduanName: string, queryName: string): boolean {
  const a = normalizeCaptionMatchText(aduanName);
  const q = normalizeCaptionMatchText(queryName);
  if (!a || !q || q.length < 2) return false;
  if (a === q || a.includes(q) || q.includes(a)) return true;
  const tokens = q.split(" ").filter((t) => t.length >= 2);
  if (!tokens.length) return false;
  const matched = tokens.filter((t) => a.includes(t)).length;
  if (tokens.length === 1) return matched === 1;
  return matched >= Math.min(tokens.length, 2);
}

export function isPetugasConfirmYes(lower: string): boolean {
  const s = String(lower || "").toLowerCase().trim();
  return ["ya", "iya", "yes", "ok"].includes(s) || s.includes("confirm_status_ya");
}

export function isPetugasConfirmNo(lower: string): boolean {
  const s = String(lower || "").toLowerCase().trim();
  return ["tidak", "tdk", "no", "batal"].includes(s) || s.includes("confirm_status_tidak");
}

// ---------------------------------------------------------------------
// PELANGGAN: kata kunci menu
// ---------------------------------------------------------------------

export function isCancelCommand(lower: string): boolean {
  return ["batal", "cancel", "reset", "ulang"].includes(lower);
}

export function isMainMenuOpeningText(text: string): boolean {
  const lower = String(text || "").trim().toLowerCase().replace(/[!?.]/g, "").replace(/\s+/g, " ").trim();
  const exact = [
    "halo", "hallo", "hai", "hi", "hello", "menu", "menu utama", "home", "mulai", "start", "/start",
    "siaga", "bantuan", "help", "p", "tes", "test", "pagi", "siang", "sore", "malam",
    "selamat pagi", "selamat siang", "selamat sore", "selamat malam", "assalamualaikum", "assalamu alaikum",
  ];
  return exact.includes(lower) || /^ha+l+o+$/.test(lower) || /^he+l+o+$/.test(lower);
}

export function isAdminRequest(lower: string): boolean {
  return (
    ["hubungi admin", "admin", "cs", "operator"].includes(lower) ||
    hasAny(lower, [
      "hubungi admin", "chat admin", "butuh admin", "minta admin", "bicara admin", "admin pembayaran",
      "customer service", "chat cs", "mau cs", "orangnya", "manusia",
    ])
  );
}

export function isCekTagihanCommand(text: string): boolean {
  const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return false;
  return (
    t === "3" ||
    t === "rekening air" ||
    hasAny(t, ["cek tagihan", "tagihan pelanggan", "tagihan air", "cek rekening"])
  );
}

export function isInfoLayananCommand(lower: string): boolean {
  return hasAny(lower, [
    "info bayar", "info pembayaran", "info layanan", "pembayaran", "cara bayar", "kendala bayar",
    "kendala pembayaran", "air tangki", "balik nama", "pindah meter", "sambung kembali",
    "sambungan pindah", "sambungan pemindahan", "pemindahan meter",
  ]);
}

/** Halaman Info Layanan yang cocok dengan kata kunci bebas. */
export function matchInfoLayananPage(lower: string): string | null {
  if (hasAny(lower, ["kendala bayar", "kendala pembayaran"])) return "PAY_KENDALA_BAYAR";
  if (lower.includes("cara bayar")) return "PAY_CARA_BAYAR";
  if (lower.includes("air tangki")) return "PAY_AIR_TANGKI";
  if (lower.includes("balik nama")) return "PAY_BALIK_NAMA";
  if (hasAny(lower, ["sambungan pindah", "sambungan pemindahan"])) return "PAY_SAMBUNG_PINDAH";
  if (hasAny(lower, ["pindah meter", "pemindahan meter"])) return "PAY_PINDAH_METER";
  if (lower.includes("sambung kembali")) return "PAY_SAMBUNG_KEMBALI";
  if (hasAny(lower, ["sambungan baru", "pasang baru"])) return "PAY_SAMBUNGAN_BARU";
  return null;
}

export function isCekStatusCommand(lower: string): boolean {
  return (
    ["status", "cek", "lihat", "riwayat", "aduan aktif", "aduan aktif saya"].includes(lower) ||
    hasAny(lower, ["cek status", "status aduan", "riwayat", "aduan saya"])
  );
}

export function isLihatFotoCommand(lower: string): boolean {
  return lower === "lihat foto" || lower.startsWith("lihat foto") || lower.includes("foto aduan");
}

/** isFastAduanCommand_ */
export function isBuatAduanCommand(text: string): boolean {
  const norm = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/pemgadua+n/g, "pengaduan")
    .replace(/pengadua+n/g, "pengaduan")
    .replace(/adua+n/g, "aduan")
    .replace(/lapo+r/g, "lapor");
  const isQuestion =
    /(apa\s*saja|apa\s*aja|data\s*apa|isi\s*data|format|contoh|syarat|cara|gimana|bagaimana|butuh|perlu|panduan|bingung|paham|mengisi|ngisi|isian|lengkapi|melengkapi|bisa\s*bantu|tolong)/.test(norm) &&
    /(aduan|pengaduan|laporan|lapor|keluhan)/.test(norm);
  if (isQuestion) return false;
  const isStatusContext = /(status|progres|progress|cek|riwayat|sudah|belum|belom|dikerjakan|ditangani|selesai|tiket)/.test(norm);
  return (
    ["input cepat", "quick aduan", "gangguan air"].includes(norm) ||
    hasAny(norm, ["aduan cepat", "lapor cepat", "lapor gangguan", "laporan gangguan", "laporkan gangguan", "pengaduan gangguan", "buat aduan", "aduan baru"]) ||
    (!isStatusContext &&
      /(^|\b)(saya|sy|aku|mau|ingin|buat|bikin|lapor|ajukan|pengaduan|aduan|keluhan)(\b|$)/.test(norm) &&
      /(pengaduan|aduan|keluhan|lapor)/.test(norm))
  );
}

export function isAduanBackCommand(text: string): boolean {
  const lower = String(text || "").toLowerCase().trim();
  return ["__aduan_back__", "aduan_back", "adduan_back", "kembali", "back", "mundur"].includes(lower);
}

export function isFastConfirmYes(text: string): boolean {
  const t = String(text || "").toLowerCase().trim();
  return (
    ["fast confirm yes", "fast_confirm_yes", "1", "ya", "iya", "ok", "oke"].includes(t) ||
    t.includes("buat aduan") ||
    t.includes("ya buat")
  );
}

export function isFastEditCommand(text: string): boolean {
  const t = String(text || "").toLowerCase().trim();
  return t === "fast edit" || t === "fast_edit" || t === "3" || hasAny(t, ["ubah", "edit", "perbaiki"]);
}

export function isFastAddLocationCommand(text: string): boolean {
  const t = String(text || "").toLowerCase().trim();
  return (
    t === "fast add location" ||
    t === "fast_add_location" ||
    t === "2" ||
    hasAny(t, ["tambah lokasi", "kirim lokasi", "shareloc", "share location"])
  );
}

export function isSkipLocationText(lower: string): boolean {
  return ["lewati", "lewati lokasi", "skip", "skip lokasi", "tidak ada", "-"].includes(lower);
}

/** isAdminRelatedCustomerText_ */
export function isAdminRelatedCustomerText(text: string): boolean {
  return hasAny(String(text || "").toLowerCase(), [
    "tagihan", "rekening", "pembayaran", "sudah bayar", "belum lunas", "lunas",
    "tagihan naik", "tagihan mahal", "tagihan melonjak", "rekening naik", "rekening mahal",
    "denda", "tarif", "administrasi", "balik nama", "nama pelanggan", "no pelanggan",
    "nomor pelanggan", "pasang baru", "sambungan baru", "buka kembali", "tutup sambungan",
  ]);
}

// ---------------------------------------------------------------------
// PELANGGAN: jenis gangguan dan parser data aduan satu pesan
// ---------------------------------------------------------------------

export type JenisLabel =
  | "Air Mati"
  | "Tekanan Rendah"
  | "Air Keruh"
  | "Pipa Bocor"
  | "Meter Bermasalah"
  | "Tagihan"
  | "Sambungan Baru";

/**
 * inferFastJenisGangguan_ + bantuan typo/Sasak: teks asli dicoba dulu, baru
 * versi yang sudah dinormalisasi ("air mti", "pipa bcor", "aik mate").
 */
export function inferJenisGangguanLabel(text: string): "" | JenisLabel {
  const direct = inferJenisGangguanExact(text);
  if (direct) return direct;
  const norm = normalizeCustomerTypoText(String(text || "").replace(/\bmata\b/gi, " "));
  if (!norm) return "";
  if (
    /\bair\b.*\b(tidak|belum)\s+(mau\s+|bisa\s+)?(nyala|hidup|keluar|mengalir|jalan)\b/.test(norm) ||
    /\b(mampet|mampat)\b/.test(norm)
  ) {
    return "Air Mati";
  }
  return inferJenisGangguanExact(norm);
}

function inferJenisGangguanExact(text: string): "" | JenisLabel {
  const lower = String(text || "").toLowerCase();
  if (
    /\bair\s*(nya|ku|kami)?\s+(yang\s+)?(sudah\s+|udah\s+|lagi\s+|masih\s+|sering\s+)?(mati|maty|mari|macet|habis|kering|padam|tidak\s+ada|tak\s+ada|ga\s+ada|gak\s+ada|nggak\s+ada|ngga\s+ada|ndak\s+ada|tidak\s+keluar|ga\s+keluar|gak\s+keluar|tidak\s+mengalir|ga\s+mengalir|gak\s+mengalir|tidak\s+jalan|gak\s+jalan|ga\s+jalan)/.test(lower) ||
    /\b(tidak|tak|ga|gak|nggak|ngga|ndak)\s+ada\s+air\b/.test(lower) ||
    /\bmati\s+air\b/.test(lower)
  ) {
    return "Air Mati";
  }
  if (
    hasAny(lower, [
      "air mati", "air mari", "air maty", "tidak mengalir", "tidak ngalir", "gak ngalir", "ga ngalir",
      "ndak ngalir", "nggak ngalir", "tidak keluar",
    ])
  ) {
    return "Air Mati";
  }
  if (
    hasAny(lower, [
      "tekanan", "air kecil", "airnya kecil", "kecil sekali", "debit kecil", "debit sedikit", "aliran kecil",
      "aliran sedikit", "air pelan", "airnya pelan", "air sedikit", "airnya sedikit", "keluar sedikit",
      "keluar kecil", "ngalir kecil", "ngalir sedikit", "ngalir dikit", "mengalir kecil", "mengalir sedikit",
      "mengalir dikit", "keluar dikit", "air kurang", "airnya kurang", "aliran lemah", "alirannya lemah",
      "tersendat", "seret",
    ])
  ) {
    return "Tekanan Rendah";
  }
  if (hasAny(lower, ["keruh", "kotor", "bau", "berwarna"])) return "Air Keruh";
  if (hasAny(lower, ["bocor", "pipa pecah", "pipa retak", "rembes"])) return "Pipa Bocor";
  if (hasAny(lower, ["meter", "wm "])) return "Meter Bermasalah";
  if (hasAny(lower, ["tagihan", "rekening", "bayar"])) return "Tagihan";
  if (hasAny(lower, ["sambungan baru", "pasang baru", "daftar sambungan"])) return "Sambungan Baru";
  return "";
}

/** normalizeNoPelanggan_ : hanya angka/spasi/strip, 5–20 digit. */
export function normalizeNoPelangganText(text: string): string {
  const raw = String(text || "").trim();
  if (!raw || !/^[0-9\s-]+$/.test(raw)) return "";
  const digits = raw.replace(/[^0-9]/g, "");
  return digits.length < 5 || digits.length > 20 ? "" : digits;
}

export function normalizeNamaPelangganInput(text: string): string {
  const nama = String(text || "").replace(/^nama\s*[:=.-]\s*/i, "").replace(/\s+/g, " ").trim();
  if (!nama || nama.length < 2 || !/[A-Za-z]/.test(nama)) return "";
  return nama.substring(0, 80);
}

const stripListNumber = (text: string) => String(text || "").replace(/^\s*\(?\d{1,2}[.)\-:]\s+/, "").trim();

const FIELD_LABEL_RE =
  /^(nama\s*(pelanggan|pelapor)?|pelapor|no\.?\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan|nopel|no\s*pel|keluhan|keterangan|laporan|gangguan|jenis\s*gangguan|lokasi\s*\/\s*patokan|lokasi\s*patokan|lokasi|alamat|patokan)\s*[:=\-.]?\s*/i;

const stripFieldLabel = (text: string) => String(text || "").replace(FIELD_LABEL_RE, "").trim();

const splitParts = (text: string) =>
  String(text || "")
    .split(/[\n,;]+/)
    .map((p) => stripListNumber(p.trim()))
    .filter(Boolean);

export function extractNoPelangganFromText(text: string): string {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const direct = normalizeNoPelangganText(raw);
  if (direct) return direct;
  const keyMatch = raw.match(
    /(?:no\.?\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan|nosamw|no\s*samw|rekening|nopel|no\s*pel)\s*[:=-]?\s*([0-9][0-9 \t-]{4,24})/i
  );
  if (keyMatch) {
    const byKey = normalizeNoPelangganText(keyMatch[1]);
    if (byKey) return byKey;
  }
  const candidates = (raw.match(/[0-9][0-9 \t-]{4,24}/g) || []).map(normalizeNoPelangganText).filter(Boolean);
  if (!candidates.length) return "";
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0];
}

const NAMA_BLOCKED_WORDS = [
  "air", "mati", "bocor", "pipa", "meter", "tagihan", "rekening", "tekanan", "rendah",
  "keruh", "kotor", "bau", "sambungan", "pasang", "baru", "lokasi", "alamat", "patokan",
  "dekat", "jalan", "jln", "gang", "dusun", "desa", "kelurahan", "kecamatan", "rumah",
  "kantor", "masjid", "sekolah", "pasar",
];
const NAMA_CABANG_WORDS = ["praya", "pujut", "kopang", "jonggat", "batukliang", "janapria", "pringgarata"];

function isLikelyNama(text: string): boolean {
  const nama = normalizeNamaPelangganInput(text);
  if (!nama) return false;
  const lower = nama.toLowerCase();
  if (/[0-9]/.test(lower) || nama.split(/\s+/).length > 5) return false;
  if (NAMA_BLOCKED_WORDS.some((w) => lower.includes(w))) return false;
  return !NAMA_CABANG_WORDS.some((w) => lower === w || lower.startsWith(w + " "));
}

function extractNamaFromText(text: string): string {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const labelMatch = raw.match(/(?:^|[\n,;])\s*(?:nama\s*(?:pelanggan|pelapor)?|pelapor)\s*[:=-]?\s*([^\n,;]+)/i);
  if (labelMatch) {
    const byLabel = normalizeNamaPelangganInput(labelMatch[1]);
    if (isLikelyNama(byLabel)) return byLabel;
  }
  const atasNama = raw.match(/atas\s+nama\s*[:=-]?\s*([A-Za-z][^\n,;0-9]{1,70})/i);
  if (atasNama) {
    const byAtasNama = normalizeNamaPelangganInput(atasNama[1]);
    if (isLikelyNama(byAtasNama)) return byAtasNama;
  }
  const parts = splitParts(raw);
  const numberIdx = parts.findIndex((p) => extractNoPelangganFromText(p));
  if (numberIdx > 0) {
    for (let j = 0; j < numberIdx; j++) {
      if (isLikelyNama(parts[j])) return normalizeNamaPelangganInput(parts[j]);
    }
  }
  const digitMatch = raw.match(/[0-9][0-9 \t-]{4,24}/);
  if (digitMatch && digitMatch.index && digitMatch.index > 0) {
    const before = stripListNumber(raw.substring(0, digitMatch.index))
      .replace(/(?:nama\s*(?:pelanggan|pelapor)?|pelapor)\s*[:=-]?/gi, "")
      .replace(/[\n,;:.-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (isLikelyNama(before)) return normalizeNamaPelangganInput(before);
  }
  return "";
}

function cleanKeterangan(text: string, noPelanggan: string, nama: string): string {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const filtered = raw
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((part) => {
      if (/^(nama\s*(pelanggan|pelapor)?|pelapor)\s*[:=\-.]?/i.test(part)) return false;
      if (/^(no\.?\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan|nosamw|no\s*samw|rekening)\s*[:=\-.]?/i.test(part)) return false;
      if (nama && normalizeNamaPelangganInput(part).toLowerCase() === nama.toLowerCase()) return false;
      if (noPelanggan && extractNoPelangganFromText(part) === noPelanggan && !inferJenisGangguanLabel(part)) return false;
      return true;
    })
    .map((part) =>
      part.replace(/^(keluhan|keterangan|laporan|lokasi\s*\/\s*patokan|lokasi|alamat|patokan)\s*[:=\-.]?\s*/i, "").trim()
    )
    .filter(Boolean);

  let ket = filtered.length ? filtered.join(", ") : raw;
  if (nama) ket = ket.replace(new RegExp(`(?:^|[\\s,;\\n]+)${escapeRegex(nama)}(?=[\\s,;\\n]+|$)`, "gi"), " ");
  if (noPelanggan) {
    ket = ket.replace(new RegExp(escapeRegex(noPelanggan), "g"), " ");
    for (const numText of raw.match(/[0-9][0-9 \t-]{4,24}/g) || []) {
      if (normalizeNoPelangganText(numText) === noPelanggan) ket = ket.replace(numText, " ");
    }
  }
  return ket
    .replace(/\b(nama\s*(pelanggan|pelapor)?|pelapor|no\.?\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan)\b\s*[:=\-.]?/gi, " ")
    .replace(/\s*,\s*,/g, ",")
    .replace(/^[\s,.;:-]+/, "")
    .replace(/[\s,.;:-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLokasiDetail(text: string): string {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const labeled = raw.match(/(?:^|[\n,;])\s*(lokasi\s*\/\s*patokan|lokasi|alamat|patokan)\s*[:=\-.]?\s*([^\n;]+)/i);
  if (labeled && labeled[2]) return stripFieldLabel(labeled[2]).substring(0, 180);
  const parts = splitParts(raw);
  if (parts.length >= 4) return parts.slice(3).map(stripFieldLabel).filter(Boolean).join(", ").substring(0, 180);
  return "";
}

function parseLabeledFields(text: string) {
  const result = { nama: "", noPelanggan: "", keluhan: "", lokasiDetail: "" };
  const lines = String(text || "").trim().split(/\n+/).map((l) => l.trim()).filter(Boolean);
  let currentKey = "";
  const keyFromLabel = (label: string) => {
    const l = label.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    if (/^(nama|nama pelanggan|nama pelapor|pelapor)$/.test(l)) return "nama";
    if (/^(no pelanggan|nomor pelanggan|id pelanggan|nosamw|no samw|rekening|nopel|no pel)$/.test(l)) return "noPelanggan";
    if (/^(keluhan|keterangan|laporan|gangguan|jenis gangguan)$/.test(l)) return "keluhan";
    if (/^(lokasi|alamat|patokan|lokasi ?\/ ?patokan|lokasi patokan)$/.test(l)) return "lokasiDetail";
    return "";
  };
  const addValue = (key: string, value: string) => {
    const v = String(value || "").trim();
    if (!key || !v) return;
    if (key === "noPelanggan") {
      const np = normalizeNoPelangganText(v);
      if (np) result.noPelanggan = np;
    } else if (key === "nama") {
      const nm = normalizeNamaPelangganInput(v);
      if (isLikelyNama(nm)) result.nama = nm;
    } else if (key === "keluhan") {
      result.keluhan = `${result.keluhan} ${stripFieldLabel(v)}`.replace(/\s+/g, " ").trim().substring(0, 220);
    } else if (key === "lokasiDetail") {
      result.lokasiDetail = `${result.lokasiDetail} ${stripFieldLabel(v)}`.replace(/\s+/g, " ").trim().substring(0, 180);
    }
  };
  for (const line of lines) {
    const m = line.match(
      /^\s*(nama\s*(?:pelanggan|pelapor)?|pelapor|no\.?\s*pelanggan|nomor\s*pelanggan|id\s*pelanggan|nosamw|no\s*samw|rekening|nopel|no\s*pel|keluhan|keterangan|laporan|gangguan|jenis\s*gangguan|lokasi\s*\/\s*patokan|lokasi\s*patokan|lokasi|alamat|patokan)\s*[:=\-.]?\s*(.*)$/i
    );
    if (m) {
      currentKey = keyFromLabel(m[1]);
      addValue(currentKey, m[2]);
    } else if (currentKey) {
      addValue(currentKey, line);
    }
  }
  return result;
}

function splitKeluhanLokasi(keterangan: string): { keterangan: string; lokasiDetail: string } | null {
  const raw = String(keterangan || "").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  const re =
    /(^|\s)(jln|jl|jalan|gang|gg|lorong|dusun|dsn|desa|kelurahan|kampung|kp|perumahan|perum|griya|btn|lingkungan|blok|rt|rw|dekat|depan|belakang|samping|sebelah|sekitar|patokan)\b\.?\s/i;
  const m = re.exec(raw);
  if (!m) return null;
  const idx = m.index + m[1].length;
  const before = raw.substring(0, idx).replace(/[\s,;:.-]+$/g, "").replace(/\s+(di|pada|yang|ke)$/i, "").trim();
  const after = raw.substring(idx).trim();
  if (before.length < 8 || after.length < 5) return null;
  return { keterangan: before, lokasiDetail: after.substring(0, 180) };
}

export interface ParsedFastAduan {
  nama: string;
  noPelanggan: string;
  jenis: "" | JenisLabel;
  keterangan: string;
  lokasiDetail: string;
}

/** parseFastAduanText_ */
export function parseFastAduanText(text: string): ParsedFastAduan {
  const labeled = parseLabeledFields(text);
  const noPelanggan = labeled.noPelanggan || extractNoPelangganFromText(text);
  const nama = labeled.nama || extractNamaFromText(text);
  let jenis = inferJenisGangguanLabel(labeled.keluhan || text);
  let keterangan = labeled.keluhan || cleanKeterangan(text, noPelanggan, nama);
  let lokasiDetail = labeled.lokasiDetail || extractLokasiDetail(text);

  const parts = splitParts(text);
  if (!labeled.keluhan && parts.length >= 3) {
    const keluhanPart = stripFieldLabel(parts[2]);
    if (keluhanPart && !normalizeNoPelangganText(keluhanPart)) {
      keterangan = keluhanPart;
      jenis = inferJenisGangguanLabel(keluhanPart) || jenis;
    }
  }
  if (!lokasiDetail && keterangan) {
    const split = splitKeluhanLokasi(keterangan);
    if (split) {
      keterangan = split.keterangan;
      lokasiDetail = split.lokasiDetail;
    }
  }
  return { nama, noPelanggan, jenis, keterangan, lokasiDetail };
}

/** hasFastLokasiPatokan_ */
export function hasLokasiPatokan(data: { latitude?: unknown; longitude?: unknown; lokasiDetail?: unknown }): boolean {
  if (data.latitude && data.longitude) return true;
  const loc = String(data.lokasiDetail || "").trim();
  if (!loc || /^Aduan\s*-\s*lokasi\/patokan/i.test(loc) || /patokan mengikuti keterangan/i.test(loc)) return false;
  return loc.length >= 5;
}
