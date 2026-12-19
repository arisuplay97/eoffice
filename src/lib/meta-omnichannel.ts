import { markChatWaiting } from "@/lib/chat-sla";
import { DM_WINDOW_MS, releaseAnnouncement, reserveAnnouncement } from "@/lib/meta-announcements";
import crypto from "node:crypto";
import { StatusAduan, SumberAduan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAllRuntimeSettings, getRuntimeSettingNumber, upsertRuntimeSetting } from "@/lib/settings";
import {
  decryptSecret,
  encryptSecret,
  hashTokenSha256,
  verifyHashedToken,
} from "@/lib/crypto";
import { checkAndMarkDedup, incrementRateLimit, isBlockedKey, setBlockKey } from "@/lib/rate-limit";
import { cekNoPelangganTerdaftar, formatBillingWhatsAppReply, lookupCustomerBilling } from "@/lib/billing";
import { INFO_LAYANAN_PAGES } from "@/lib/info-layanan";
import { findAduanByFlexibleId } from "@/lib/aduan-service";
import { buildTrackingReply } from "@/lib/wa-shared";
import { createAduan } from "@/lib/aduan-service";
import { extractCoordinatesFromText } from "@/lib/aduan-rules";
import { buildTrackingUrl } from "@/lib/tracking";
import { JENIS_GANGGUAN_LABELS } from "@/lib/constants";

/**
 * Meta Graph API v27.0 Connector — Facebook Messenger & Instagram DM Omnichannel
 * Security Hardened:
 * - ZERO hardcoded verify tokens or access tokens
 * - META_VERIFY_TOKEN disimpan sebagai hash SHA-256 satu arah (timingSafeEqual)
 * - FACEBOOK_PAGE_TOKEN, INSTAGRAM_ACCESS_TOKEN, META_APP_SECRET dienkripsi AES-256-GCM at rest
 * - X-Hub-Signature-256 HMAC-SHA256 validation pada webhook inbound
 */

class MetaTriageOnly extends Error {}

/** Cabang yang nama/wilayah/kodenya disebut di dalam teks pesan (nama terpanjang didahulukan). */
async function findCabangInText(text: string) {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const all = await prisma.cabang.findMany({ where: { aktif: true } });
  const candidates = all
    .flatMap((c) =>
      [c.nama.replace(/^cabang\s+/i, ""), c.wilayah]
        .map(norm)
        .filter((n) => n.length >= 4)
        .map((name) => ({ c, name }))
    )
    .sort((a, b) => b.name.length - a.name.length);
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  // 1) Baris berlabel kecamatan/cabang/wilayah, 2) baris yang isinya hanya nama cabang
  //    (alamat seperti "Praya Muhajirin" tidak boleh mengalahkan baris kecamatan "Pujut").
  for (const l of lines) {
    const m = l.match(/^\s*(?:kecamatan|kec|cabang|wilayah)\b[^:=]*[:=]\s*(.+)$/i);
    if (!m) continue;
    const v = ` ${norm(m[1])} `;
    const hit = candidates.find((x) => v.includes(` ${x.name} `));
    if (hit) return hit.c;
  }
  for (const l of [...lines].reverse()) {
    const v = norm(l).replace(/^(cabang|kecamatan|kec)\s+/, "");
    const hit = candidates.find((x) => x.name === v);
    if (hit) return hit.c;
  }
  const lower = ` ${norm(text)} `;
  return candidates.find((x) => lower.includes(` ${x.name} `))?.c || null;
}

const KATA_KELUHAN = /\b(air|pipa|bocor|mati|keruh|kotor|bau|meter|meteran|tekanan|mampet|macet|kecil|mengalir|rembes)\b/i;

/**
 * Membaca balasan pelanggan atas templat "Minta Data Pelanggan", dengan label ("Nama: …") maupun
 * tanpa label (satu isian per baris, urut seperti templat). No pelanggan, No HP, dan kecamatan dibaca terpisah.
 */
function parseBalasanFormAduan(text: string, namaCabang: string[]) {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const out = { nama: "", keterangan: "", lokasiDetail: "" };
  const berlabel = lines.map((l) => l.match(/^([a-z][a-z .()/]{1,30}?)\s*[:=]\s*(.*)$/i));
  if (berlabel.some(Boolean)) {
    for (const m of berlabel) {
      if (!m || !m[2].trim()) continue;
      const label = m[1].toLowerCase();
      const value = m[2].trim();
      if (/pelanggan|sambungan|\bsr\b|\bhp\b|whatsapp|\bwa\b|telp|kecamatan|cabang|wilayah/.test(label)) continue;
      if (/nama/.test(label)) out.nama = value.slice(0, 60);
      else if (/alamat|lokasi|patokan/.test(label)) out.lokasiDetail = value.slice(0, 180);
      else if (/keluhan|keterangan|laporan|gangguan/.test(label)) out.keterangan = value.slice(0, 220);
    }
    return out.keterangan ? out : null;
  }
  if (lines.length < 3) return null;
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const cabangSet = new Set(namaCabang.map(norm).filter(Boolean));
  const isi = lines.filter(
    (l) => /[a-z]/i.test(l) && !cabangSet.has(norm(l).replace(/^(cabang|kecamatan|kec)\s+/, ""))
  );
  const pertama = isi[0] || "";
  const adaNama =
    isi.length >= 2 && pertama.length <= 40 && !/\d/.test(pertama) && pertama.split(/\s+/).length <= 4 && !KATA_KELUHAN.test(pertama);
  const sisa = adaNama ? isi.slice(1) : isi;
  if (!sisa.length) return null;
  // Urutan templat: alamat dulu, keluhan terakhir; baris yang memuat kata gangguan dianggap keluhan.
  let idx = sisa.findIndex((l) => KATA_KELUHAN.test(l));
  if (idx < 0) idx = sisa.length - 1;
  out.nama = adaNama ? pertama : "";
  out.keterangan = sisa[idx].slice(0, 220);
  out.lokasiDetail = sisa.filter((_, i) => i !== idx).join(", ").slice(0, 180);
  return out;
}

/** Tahap alur formulir aduan, disimpan di kolom count kunci formulir. */
const TAHAP_ISI_DATA = 1;
const TAHAP_KONFIRMASI = 2;
const TAHAP_LOKASI = 3;

const TOMBOL_KONFIRMASI_ADUAN = [
  { title: "Ya, buat aduan", payload: "ADUAN_YA" },
  { title: "Tambahkan lokasi", payload: "ADUAN_LOKASI" },
  { title: "Ganti data", payload: "ADUAN_GANTI" },
];

const POLA_NO_PELANGGAN = /(?<!\d)(?:0[1-9]|1[0-3])\d{7}(?!\d)/;

/**
 * Bagian yang membuat isian formulir aduan ditolak. Null bila pesan bukan percobaan mengisi
 * (mis. "sebentar ya"), supaya obrolan biasa tidak dibalas bot.
 */
async function dataAduanKurang(text: string): Promise<"NOMOR" | "KECAMATAN" | null> {
  const baris = text.split(/\n+/).filter((l) => l.trim()).length;
  if (baris < 3 && !/\d{5,}/.test(text)) return null;
  if (!POLA_NO_PELANGGAN.test(text)) return "NOMOR";
  return (await findCabangInText(text)) ? null : "KECAMATAN";
}

/** Isian formulir aduan dari satu pesan; null bila no pelanggan (9 digit, awalan 01–13) atau cabang tidak ada. */
async function bacaDataAduan(
  text: string,
  susulan: { noPelanggan?: string; cabang?: Awaited<ReturnType<typeof findCabangInText>> } = {}
) {
  if (!text) return null;
  const cabang = susulan.cabang || (await findCabangInText(text));
  const nopelMatch = susulan.noPelanggan ? [susulan.noPelanggan] : text.match(POLA_NO_PELANGGAN);
  if (!cabang || !nopelMatch) return null;
  const hpMatch = text.match(/(?<!\d)(?:\+?62|0)8\d{8,11}(?!\d)/);
  const parsed = parseBalasanFormAduan(text, [
    cabang.nama.replace(/^cabang\s+/i, ""),
    cabang.wilayah,
  ]) || { nama: "", keterangan: text, lokasiDetail: "" };
  return { cabang, noPelanggan: nopelMatch[0], noHp: hpMatch ? hpMatch[0] : "", ...parsed };
}

const bentukFormulir = (t: string) => t.split(/\n+/).filter((l) => l.trim()).length >= 3;
const pesanPendek = (t: string) => t.trim().length <= 40;

/**
 * Isian aduan dari beberapa pesan pelanggan (terbaru lebih dulu): formulir terakhir, ditambah nomor pelanggan
 * atau kecamatan yang disusulkan sesudahnya, supaya pelanggan tidak perlu mengisi ulang semua data.
 */
async function gabungIsianAduan(pesan: string[]) {
  let noPelanggan = "";
  let cabang: Awaited<ReturnType<typeof findCabangInText>> = null;
  let formulir = "";
  for (const t of pesan) {
    if (bentukFormulir(t) || (await bacaDataAduan(t))) {
      formulir = t;
      break;
    }
    if (!pesanPendek(t)) continue;
    if (!noPelanggan) noPelanggan = t.match(POLA_NO_PELANGGAN)?.[0] || "";
    if (!cabang) cabang = await findCabangInText(t);
  }
  if (!formulir) return { data: null, kurang: null, adaFormulir: false };
  const data = await bacaDataAduan(formulir, { noPelanggan, cabang });
  const kurang: "NOMOR" | "KECAMATAN" | null = data
    ? null
    : noPelanggan || POLA_NO_PELANGGAN.test(formulir)
      ? "KECAMATAN"
      : "NOMOR";
  return { data, kurang, adaFormulir: true };
}

/** Lokasi yang dibagikan pelanggan: lampiran lokasi (koordinat/tautan) atau tautan peta di teks. */
export const META_KIRIMAN_TAK_TERBACA_KEY = "DEBUG_META_KIRIMAN_TAK_TERBACA";

/**
 * Tanya balik ke Meta isi sebuah pesan (per mid) ketika webhook hanya menyerahkan lampiran kosong.
 * Mengembalikan jawaban mentah (dipotong) untuk dicatat, dan lampiran yang bisa dicoba dibaca titiknya.
 */
async function tanyaIsiPesanMeta(mid: string, token: string): Promise<{ mentah: string; lampiran: any[] }> {
  if (!mid || !token) return { mentah: "", lampiran: [] };
  try {
    const res = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(mid)}?fields=id,created_time,message,attachments,shares`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5_000) }
    );
    const json: any = await res.json().catch(() => null);
    const lampiran = [
      ...(Array.isArray(json?.attachments?.data) ? json.attachments.data : []),
      ...(Array.isArray(json?.shares?.data) ? json.shares.data : []),
    ];
    return { mentah: `HTTP ${res.status} ${JSON.stringify(json ?? null)}`.slice(0, 2500), lampiran };
  } catch (err) {
    return { mentah: `gagal: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300), lampiran: [] };
  }
}

async function catatKirimanMetaTakTerbaca(channel: string, ev: unknown, jawabanMeta = "") {
  const row = await prisma.systemSetting.findUnique({ where: { key: META_KIRIMAN_TAK_TERBACA_KEY } });
  let daftar: unknown[] = [];
  try {
    const parsed = JSON.parse(row?.value || "[]");
    if (Array.isArray(parsed)) daftar = parsed;
  } catch {
    daftar = [];
  }
  daftar.unshift({
    waktu: new Date().toISOString(),
    kanal: channel,
    isi: JSON.stringify(ev).slice(0, 4000),
    ...(jawabanMeta ? { jawabanMeta } : {}),
  });
  const value = JSON.stringify(daftar.slice(0, 5));
  await prisma.systemSetting.upsert({
    where: { key: META_KIRIMAN_TAK_TERBACA_KEY },
    update: { value },
    create: {
      key: META_KIRIMAN_TAK_TERBACA_KEY,
      value,
      description: "5 kiriman Instagram/Facebook terakhir yang tidak terbaca sistem",
    },
  });
}

function bacaLokasiMeta(text: string, attachments: any[]) {
  for (const a of attachments) {
    const c = a?.payload?.coordinates;
    const lat = Number(c?.lat ?? c?.latitude);
    const lng = Number(c?.long ?? c?.lng ?? c?.longitude);
    if (c && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { latitude: lat, longitude: lng, linkMaps: `https://www.google.com/maps?q=${lat},${lng}` };
    }
    const dariUrl = extractCoordinatesFromText(decodeURIComponentAman(String(a?.payload?.url || a?.url || "")));
    if (dariUrl && String(a?.type || "").toLowerCase() === "location") return dariUrl;
  }
  if (/maps|goo\.gl|geo:/i.test(text)) return extractCoordinatesFromText(decodeURIComponentAman(text));
  // Bentuk lain (mis. kartu lokasi Instagram): cari koordinat di mana pun dalam lampiran non-media.
  for (const a of attachments) {
    if (/^(image|video|audio|file|story_mention)$/i.test(String(a?.type || ""))) continue;
    const dariIsi = extractCoordinatesFromText(decodeURIComponentAman(JSON.stringify(a ?? "")));
    if (dariIsi) return dariIsi;
  }
  return null;
}

function decodeURIComponentAman(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

const GRAPH_API_BASE = "https://graph.facebook.com/v27.0";

/** Lama balasan pelanggan atas formulir aduan masih dijadikan tiket. */
export const META_FORM_ADUAN_TTL_JAM = 24;

export const metaFormAduanKey = (queueKey: string) => `META_FORM_ADUAN_${queueKey.toLowerCase()}`;

/** Balasan admin berupa templat "Minta Data Pelanggan" (memuat isian No. Pelanggan dan Keluhan). */
export function isMetaFormAduanText(text: string): boolean {
  return /no\.?\s*pelanggan[^\n]*:/i.test(text) && /keluhan\s*:/i.test(text);
}

/** Lama alur cek tagihan terbuka sejak admin mengirim templat "Cek Tagihan" (atau pelanggan menekan tombolnya). */
export const META_TAGIHAN_TTL_JAM = 24;
/** Batas cek tagihan per akun per jam. */
const META_TAGIHAN_MAKS_PER_JAM = 5;

export const metaTagihanKey = (queueKey: string) => `META_TAGIHAN_${queueKey.toLowerCase()}`;

export const META_TAGIHAN_MINTA_NOMOR =
  "Untuk cek tagihan air, silakan ketik Nomor ID Pelanggan Anda.";

/** Balasan admin berupa templat "Cek Tagihan". */
export function isMetaTagihanText(text: string): boolean {
  return /cek tagihan/i.test(text) && /nomor id pelanggan/i.test(text);
}

/** Alur menu otomatis (setelah launching): menu utama terbuka, menunggu ID tiket. */
const metaMenuKey = (queueKey: string) => `META_MENU_${queueKey.toLowerCase()}`;
const metaAduanSalahKey = (queueKey: string) => `META_ADUAN_SALAH_${queueKey.toLowerCase()}`;
const metaBantuanKey = (queueKey: string) => `META_BANTUAN_${queueKey.toLowerCase()}`;
const metaProgresKey = (queueKey: string) => `META_PROGRES_${queueKey.toLowerCase()}`;
const metaInfoKey = (queueKey: string) => `META_INFO_${queueKey.toLowerCase()}`;
const KETIK_MENU = "Ketik MENU untuk kembali ke menu utama.";

const META_MENU_UTAMA = [
  { title: "Buat Aduan", payload: "MENU_ADUAN" },
  { title: "Cek Progres Aduan", payload: "MENU_PROGRES" },
  { title: "Cek Tagihan", payload: "MENU_TAGIHAN" },
  { title: "Info Layanan", payload: "MENU_INFO" },
];
const TOMBOL_MENU_UTAMA = { title: "Menu Utama", payload: "MENU_UTAMA" };
const TOMBOL_HUBUNGI_ADMIN = { title: "Hubungi Admin", payload: "MENU_ADMIN" };

export const META_FORM_ADUAN_ISI = [
  "Agar aduan Bapak/Ibu dapat kami tindak lanjuti, mohon lengkapi data berikut:",
  "",
  "Nama:",
  "No. Pelanggan (SR):",
  "No. HP/WhatsApp:",
  "Alamat/Patokan Lokasi:",
  "Kecamatan:",
  "Keluhan:",
].join("\n");

/** Teks WhatsApp untuk DM: petunjuk khusus WhatsApp dan emotikon dibuang; tanda tebal (*teks*) dipertahankan karena Instagram/Messenger merendernya. */
function teksUntukDm(teks: string): string {
  return teks
    .split("\n")
    .filter((l) => !/ketik \*(menu|lihat foto)\*/i.test(l))
    .join("\n")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+[ \t]*/gu, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatTagihanMeta(res: Awaited<ReturnType<typeof lookupCustomerBilling>>): string {
  return teksUntukDm(formatBillingWhatsAppReply(res));
}

/** Sapaan menu: kalimatnya mengikuti sapaan menu utama WhatsApp. */
function sapaanMenu(nama: string): string {
  // Nama akun (@nama) dipakai tanpa @ supaya tidak tampil sebagai tautan sebutan; tanda tebal dibuang dari nama.
  const bersih = nama.replace(/^@+/, "").replace(/[*`]/g, "").trim();
  const n = /^(ig|fb)( user)? \d+$/i.test(bersih) || !/[a-z]/i.test(bersih) ? "Pelanggan" : bersih;
  return [
    `Halo *${n}* 😊`,
    "Selamat datang di *SIAGA TIARA* - Layanan Digital PERUMDAM Tirta Ardhia Rinjani.",
    "",
    "Silakan pilih layanan yang Anda butuhkan:",
    "1. *Buat Aduan* - Laporkan gangguan air / pipa bocor",
    "2. *Cek Progres Aduan* - Pantau progres tiket aduan Anda",
    "3. *Cek Tagihan* - Informasi rincian tagihan rekening air",
    "4. *Info Layanan* - Cara bayar, sambungan baru, tangki, dll",
    "",
    "Ketuk tombol di bawah atau balas dengan angka 1–4.",
  ].join("\n");
}

function daftarInfoLayanan(): string {
  const judul = Object.values(INFO_LAYANAN_PAGES).map((p, i) => `${i + 1}. ${p.title}`);
  return [
    "Silakan pilih informasi yang Anda butuhkan:",
    ...judul,
    "",
    `Ketuk tombol di bawah atau balas dengan angka 1–${judul.length}.`,
    KETIK_MENU,
  ].join("\n");
}

export interface MetaOmnichannelConfig {
  verifyTokenHashOrEnv: string;
  hasVerifyToken: boolean;
  appSecret: string;
  facebookPageId: string;
  facebookPageToken: string;
  instagramAccountId: string;
  instagramAccessToken: string;
  autoReplyEnabled: boolean;
  pengumumanEnabled: boolean;
  /** Setelah launching: sapaan dan menu layanan muncul sendiri di chat pertama, tanpa templat dari admin. */
  menuOtomatis: boolean;
  /** Cocokkan nomor pelanggan aduan Instagram/Facebook dengan data tagihan. */
  cekNopelAduan: boolean;
  /** Balas otomatis komentar IG kategori air mati / tidak mengalir / tekanan kecil ke DM. */
  igAutoKomentar: boolean;
  facebookConfigured: boolean;
  instagramConfigured: boolean;
}

export async function getMetaConfig(): Promise<MetaOmnichannelConfig> {
  const rt = await getAllRuntimeSettings();

  // Verify token: stored hashed (sha256:...) in DB, or from process.env (NO hardcoded default!)
  const verifyTokenHashOrEnv = (
    rt.META_VERIFY_TOKEN_HASH ||
    rt.META_VERIFY_TOKEN ||
    process.env.META_VERIFY_TOKEN ||
    ""
  ).trim();

  // Decrypt AES-256-GCM tokens strictly server-side in memory
  const appSecret = decryptSecret(rt.META_APP_SECRET) || (process.env.META_APP_SECRET || "").trim();
  const facebookPageId = (rt.FACEBOOK_PAGE_ID || process.env.FACEBOOK_PAGE_ID || "").trim();
  const facebookPageToken =
    decryptSecret(rt.FACEBOOK_PAGE_TOKEN) || (process.env.FACEBOOK_PAGE_TOKEN || "").trim();
  const instagramAccountId = (
    rt.INSTAGRAM_ACCOUNT_ID ||
    process.env.INSTAGRAM_ACCOUNT_ID ||
    ""
  ).trim();
  const explicitIgToken =
    decryptSecret(rt.INSTAGRAM_ACCESS_TOKEN) || (process.env.INSTAGRAM_ACCESS_TOKEN || "").trim();
  const instagramAccessToken = explicitIgToken || facebookPageToken;
  const autoReplyEnabled = (rt.META_AUTO_REPLY_ENABLED || "YA").toUpperCase() !== "TIDAK";
  const pengumumanEnabled = (rt.META_PENGUMUMAN_ENABLED || "YA").toUpperCase() !== "TIDAK";
  const menuOtomatis = (rt.META_MENU_OTOMATIS || "TIDAK").toUpperCase() === "YA";
  const cekNopelAduan = (rt.META_CEK_NOPEL_ADUAN || "YA").toUpperCase() !== "TIDAK";
  const igAutoKomentar = (rt.META_IG_AUTO_KOMENTAR || "TIDAK").toUpperCase() === "YA";

  return {
    verifyTokenHashOrEnv,
    hasVerifyToken: Boolean(verifyTokenHashOrEnv),
    appSecret,
    facebookPageId,
    facebookPageToken,
    instagramAccountId,
    instagramAccessToken,
    autoReplyEnabled,
    pengumumanEnabled,
    menuOtomatis,
    cekNopelAduan,
    igAutoKomentar,
    facebookConfigured: Boolean(facebookPageToken),
    instagramConfigured: Boolean(explicitIgToken || (instagramAccountId && facebookPageToken)),
  };
}

export async function verifyMetaWebhookChallengeToken(candidate: string | null): Promise<boolean> {
  if (!candidate) return false;
  const cfg = await getMetaConfig();
  if (!cfg.verifyTokenHashOrEnv) return false; // Fail-closed if not configured
  return verifyHashedToken(candidate, cfg.verifyTokenHashOrEnv);
}

export async function saveMetaConfig(input: Partial<{
  verifyToken: string;
  appId: string;
  appSecret: string;
  facebookPageId: string;
  facebookPageToken: string;
  instagramAccountId: string;
  instagramAccessToken: string;
  autoReplyEnabled: boolean;
}>) {
  // Token mungkin berubah: buang hasil pemeriksaan token yang tersimpan.
  await prisma.systemSetting.deleteMany({ where: { key: "META_STATUS_TOKEN" } });
  // Store verifyToken as ONE-WAY SHA-256 hash
  if (input.verifyToken && input.verifyToken.trim()) {
    await upsertRuntimeSetting(
      "META_VERIFY_TOKEN_HASH",
      hashTokenSha256(input.verifyToken.trim()),
      "SHA-256 hash of Meta webhook verify token"
    );
  }

  if (input.appId !== undefined && input.appId.trim()) {
    await upsertRuntimeSetting("META_APP_ID", input.appId.trim(), "Meta App ID (Login dengan Facebook)");
  }

  // Encrypt all outbound API tokens & app secret with AES-256-GCM before storing in PostgreSQL
  if (input.appSecret && input.appSecret.trim()) {
    await upsertRuntimeSetting(
      "META_APP_SECRET",
      encryptSecret(input.appSecret.trim()),
      "AES-256-GCM encrypted Meta App Secret"
    );
  }
  if (input.facebookPageToken && input.facebookPageToken.trim()) {
    await upsertRuntimeSetting(
      "FACEBOOK_PAGE_TOKEN",
      encryptSecret(input.facebookPageToken.trim()),
      "AES-256-GCM encrypted Facebook Page Access Token"
    );
  }
  if (input.instagramAccessToken && input.instagramAccessToken.trim()) {
    await upsertRuntimeSetting(
      "INSTAGRAM_ACCESS_TOKEN",
      encryptSecret(input.instagramAccessToken.trim()),
      "AES-256-GCM encrypted Instagram Access Token"
    );
  }

  // Non-secret identifiers
  if (input.facebookPageId !== undefined) {
    await upsertRuntimeSetting("FACEBOOK_PAGE_ID", input.facebookPageId.trim());
  }
  if (input.instagramAccountId !== undefined) {
    await upsertRuntimeSetting("INSTAGRAM_ACCOUNT_ID", input.instagramAccountId.trim());
  }
  if (input.autoReplyEnabled !== undefined) {
    await upsertRuntimeSetting(
      "META_AUTO_REPLY_ENABLED",
      input.autoReplyEnabled ? "YA" : "TIDAK"
    );
  }
}

export interface MetaPageCandidate {
  id: string;
  name: string;
  accessToken: string;
  instagramId: string;
  instagramUsername: string;
}

const PENDING_PAGES_TTL_MS = 10 * 60 * 1000;

/** Simpan sementara (terenkripsi) daftar halaman hasil Login Facebook sampai admin memilih satu. */
export async function savePendingMetaPages(pages: MetaPageCandidate[]) {
  await upsertRuntimeSetting(
    "META_OAUTH_PENDING",
    pages.length ? encryptSecret(JSON.stringify({ at: Date.now(), pages })) : "",
    "Halaman Facebook menunggu dipilih (sementara, terenkripsi)"
  );
}

export async function getPendingMetaPages(): Promise<MetaPageCandidate[]> {
  // Dibaca langsung dari DB: cache pengaturan bisa tertinggal di instance server lain.
  const row = await prisma.systemSetting.findUnique({ where: { key: "META_OAUTH_PENDING" } });
  const raw = decryptSecret(row?.value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { at: number; pages: MetaPageCandidate[] };
    if (!Array.isArray(parsed.pages) || Date.now() - Number(parsed.at) > PENDING_PAGES_TTL_MS) return [];
    return parsed.pages;
  } catch {
    return [];
  }
}

/** Pakai satu halaman: simpan token terenkripsi, tautkan Instagram, daftarkan webhook pesan. */
export async function connectMetaPage(page: MetaPageCandidate): Promise<string> {
  const before = await getMetaConfig();
  await saveMetaConfig({
    facebookPageId: page.id,
    facebookPageToken: page.accessToken,
    ...(page.instagramId
      ? { instagramAccountId: page.instagramId }
      : before.facebookPageId && before.facebookPageId !== page.id
        ? { instagramAccountId: "" }
        : {}),
  });

  let subscribed = true;
  try {
    const sub = await fetch(`${GRAPH_API_BASE}/${page.id}/subscribed_apps`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        subscribed_fields: "messages,messaging_postbacks",
        access_token: page.accessToken,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    subscribed = sub.ok;
  } catch {
    subscribed = false;
  }

  const parts = [`Terhubung ke halaman "${page.name}"`];
  if (page.instagramId) parts.push(`Instagram @${page.instagramUsername || page.instagramId}`);
  else parts.push("tidak ada akun Instagram bisnis yang tertaut");
  if (!subscribed) parts.push("pendaftaran webhook halaman gagal, daftarkan manual di Meta App");
  return parts.join("; ") + ".";
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!appSecret) return false;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected =
    "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function testMetaConnection(channel: "facebook" | "instagram"): Promise<{
  ok: boolean;
  channel: string;
  accountId?: string;
  accountName?: string;
  error?: string;
}> {
  const cfg = await getMetaConfig();
  const token = channel === "facebook" ? cfg.facebookPageToken : cfg.instagramAccessToken;
  if (!token) {
    return {
      ok: false,
      channel,
      error:
        channel === "facebook"
          ? "Facebook Page Access Token belum dikonfigurasi."
          : "Instagram Access Token belum dikonfigurasi.",
    };
  }

  try {
    const nodeId =
      channel === "facebook" ? cfg.facebookPageId || "me" : cfg.instagramAccountId || "me";
    const fields = channel === "facebook" ? "id,name" : "id,username,name";
    // Send token via Authorization header (never leak token in query logs where possible)
    const url = `${GRAPH_API_BASE}/${encodeURIComponent(nodeId)}?fields=${fields}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as Record<string, any>;

    if (!res.ok || json.error) {
      return {
        ok: false,
        channel,
        error: json?.error?.message || `Meta Graph HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      channel,
      accountId: String(json.id || nodeId),
      accountName: String(json.name || json.username || "Connected"),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      channel,
      error: err instanceof Error ? err.message : "Gagal menghubungi Meta Graph API",
    };
  }
}

export const META_STATUS_TOKEN_KEY = "META_STATUS_TOKEN";
const META_STATUS_TOKEN_TTL_MS = 6 * 3600_000;
const META_STATUS_TOKEN_TTL_GAGAL_MS = 30 * 60_000;
const META_TOKEN_PERINGATAN_HARI = 7;

export interface StatusTokenMeta {
  kanal: "Facebook" | "Instagram";
  /** null = Meta tidak bisa dihubungi, status tidak diketahui. */
  sah: boolean | null;
  kedaluwarsa: string | null;
  aksesDataBerakhir: string | null;
  galat: string | null;
}

export interface PeringatanTokenMeta {
  tingkat: "bahaya" | "peringatan";
  pesan: string;
}

async function periksaSatuTokenMeta(
  kanal: StatusTokenMeta["kanal"],
  token: string,
  appToken: string
): Promise<StatusTokenMeta> {
  const hasil: StatusTokenMeta = { kanal, sah: null, kedaluwarsa: null, aksesDataBerakhir: null, galat: null };
  try {
    const url = `${GRAPH_API_BASE}/debug_token?input_token=${encodeURIComponent(token)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${appToken || token}` },
      signal: AbortSignal.timeout(6_000),
    });
    const json = (await res.json()) as Record<string, any>;
    const d = json?.data;
    if (d && typeof d.is_valid === "boolean") {
      hasil.sah = d.is_valid;
      if (Number(d.expires_at) > 0) hasil.kedaluwarsa = new Date(Number(d.expires_at) * 1000).toISOString();
      if (Number(d.data_access_expires_at) > 0) {
        hasil.aksesDataBerakhir = new Date(Number(d.data_access_expires_at) * 1000).toISOString();
      }
      if (!d.is_valid) hasil.galat = String(d.error?.message || "Token tidak sah").slice(0, 300);
      return hasil;
    }
    // debug_token tidak tersedia untuk token ini: cukup pastikan token masih diterima Meta.
    const me = await fetch(`${GRAPH_API_BASE}/me?fields=id`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6_000),
    });
    const meJson = (await me.json()) as Record<string, any>;
    if (me.ok && meJson?.id) hasil.sah = true;
    else if (Number(meJson?.error?.code) === 190) {
      hasil.sah = false;
      hasil.galat = String(meJson.error.message || "Token tidak sah").slice(0, 300);
    }
  } catch {
    // Meta tidak terjangkau: status tetap tidak diketahui, tanpa peringatan.
  }
  return hasil;
}

export function peringatanTokenMeta(daftar: StatusTokenMeta[], kini = Date.now()): PeringatanTokenMeta[] {
  const out: PeringatanTokenMeta[] = [];
  const sisaHari = (iso: string) => Math.ceil((new Date(iso).getTime() - kini) / 86400000);
  for (const t of daftar) {
    if (t.sah === false) {
      out.push({
        tingkat: "bahaya",
        pesan: `Sambungan ${t.kanal} tidak sah lagi. Pesan ${t.kanal} tidak bisa dibalas sampai disambungkan ulang.`,
      });
      continue;
    }
    for (const [iso, apa] of [
      [t.kedaluwarsa, "kedaluwarsa"],
      [t.aksesDataBerakhir, "kehilangan izin akses data"],
    ] as const) {
      if (!iso) continue;
      const h = sisaHari(iso);
      if (h <= 0) {
        out.push({ tingkat: "bahaya", pesan: `Sambungan ${t.kanal} sudah ${apa}. Sambungkan ulang sekarang.` });
      } else if (h <= META_TOKEN_PERINGATAN_HARI) {
        out.push({
          tingkat: "peringatan",
          pesan: `Sambungan ${t.kanal} akan ${apa} dalam ${h} hari. Sambungkan ulang sebelum itu.`,
        });
      }
    }
  }
  return out;
}

/** Status token Meta; hasil disimpan 6 jam supaya Meta tidak ditanya tiap Dashboard dibuka. */
export async function cekStatusTokenMeta(paksa = false): Promise<{
  diperiksa: string;
  token: StatusTokenMeta[];
  peringatan: PeringatanTokenMeta[];
}> {
  if (!paksa) {
    const row = await prisma.systemSetting.findUnique({ where: { key: META_STATUS_TOKEN_KEY } });
    try {
      const c = JSON.parse(row?.value || "null");
      if (c && Array.isArray(c.token) && new Date(c.berlakuSampai).getTime() > Date.now()) {
        return { diperiksa: c.diperiksa, token: c.token, peringatan: peringatanTokenMeta(c.token) };
      }
    } catch {
      // simpanan rusak: periksa ulang
    }
  }

  const cfg = await getMetaConfig();
  const rt = await getAllRuntimeSettings();
  const appId = (rt.META_APP_ID || process.env.META_APP_ID || "").trim();
  const appToken = appId && cfg.appSecret ? `${appId}|${cfg.appSecret}` : "";

  const tugas: Promise<StatusTokenMeta>[] = [];
  if (cfg.facebookConfigured) tugas.push(periksaSatuTokenMeta("Facebook", cfg.facebookPageToken, appToken));
  if (cfg.instagramConfigured && cfg.instagramAccessToken) {
    tugas.push(
      cfg.instagramAccessToken === cfg.facebookPageToken && tugas.length
        ? tugas[0].then((f) => ({ ...f, kanal: "Instagram" as const }))
        : periksaSatuTokenMeta("Instagram", cfg.instagramAccessToken, appToken)
    );
  }
  const token = await Promise.all(tugas);
  const diperiksa = new Date().toISOString();
  const ttl = token.some((t) => t.sah === null) ? META_STATUS_TOKEN_TTL_GAGAL_MS : META_STATUS_TOKEN_TTL_MS;
  const value = JSON.stringify({ diperiksa, berlakuSampai: new Date(Date.now() + ttl).toISOString(), token });
  await prisma.systemSetting.upsert({
    where: { key: META_STATUS_TOKEN_KEY },
    update: { value },
    create: { key: META_STATUS_TOKEN_KEY, value, description: "Hasil pemeriksaan token Meta terakhir" },
  });
  return { diperiksa, token, peringatan: peringatanTokenMeta(token) };
}

export async function sendMetaMessage(params: {
  channel: "FACEBOOK" | "INSTAGRAM";
  recipientId: string;
  text: string;
  update?: boolean;
  deadline?: number;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  /** Tombol link di bawah pesan (maks. 3). Bila ditolak Meta, `text` dikirim sebagai teks biasa. */
  linkButtons?: { title: string; url: string }[];
  /** Isi pesan saat tombol dipakai (maks. 640 karakter); bawaan: `text`. */
  buttonText?: string;
  /** Tombol balasan cepat (maks. 13, judul maks. 20 karakter). Bila ditolak Meta, teks dikirim tanpa tombol. */
  quickReplies?: { title: string; payload: string }[];
}): Promise<{ ok: boolean; skipped?: boolean; error?: string; uncertain?: boolean }> {
  const cfg = await getMetaConfig();
  const token =
    params.channel === "FACEBOOK" ? cfg.facebookPageToken : cfg.instagramAccessToken;
  if (!token) {
    return { ok: false, skipped: true, error: `Token ${params.channel} belum dikonfigurasi.` };
  }

  const cleanRecipient = params.recipientId.replace(/^(fb|ig):/i, "").trim();
  const endpointNode =
    params.channel === "FACEBOOK" ? cfg.facebookPageId || "me" : cfg.instagramAccountId || "me";

  try {
    if (params.mediaUrl && /^https?:\/\//i.test(params.mediaUrl)) {
      const isImage = params.mediaType !== "video";
      const mediaUrl = isImage
        ? await (await import("@/lib/storage")).toMetaCompatibleImageUrl(params.mediaUrl)
        : params.mediaUrl;
      // Instagram: kirim lampiran lewat akun IG lebih dulu; bila ditolak, coba jalur Halaman Facebook
      // yang terhubung (jalur resmi Messenger Platform untuk Instagram).
      const routes: { node: string; token: string }[] = [{ node: endpointNode, token }];
      if (params.channel === "INSTAGRAM") {
        if (endpointNode !== "me") routes.push({ node: "me", token });
        if (cfg.facebookPageToken && cfg.facebookPageId) {
          routes.push({ node: cfg.facebookPageId, token: cfg.facebookPageToken });
        }
      }
      const errors: string[] = [];
      let attached = false;
      for (const route of routes) {
        const attachRes = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(route.node)}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${route.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_type: "RESPONSE",
            recipient: { id: cleanRecipient },
            message: {
              attachment: {
                type: isImage ? "image" : "video",
                payload: { url: mediaUrl },
              },
            },
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const attachJson = (await attachRes.json().catch(() => ({}))) as Record<string, any>;
        if (attachRes.ok && !attachJson.error) {
          attached = true;
          break;
        }
        const msg = attachJson?.error?.message || `HTTP ${attachRes.status}`;
        if (!errors.includes(msg)) errors.push(msg);
      }
      if (!attached) {
        console.warn("[meta] lampiran ditolak:", errors.join(" | "));
        return { ok: false, error: errors.join(" | ") };
      }
      if (!params.text.trim()) {
        return { ok: true };
      }
    }

    const buttons = (params.linkButtons || [])
      .filter((b) => /^https:\/\//i.test(b.url))
      .slice(0, 3);
    if (buttons.length) {
      const btnRes = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(endpointNode)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_type: "RESPONSE",
          recipient: { id: cleanRecipient },
          message: {
            attachment: {
              type: "template",
              payload: {
                template_type: "button",
                text: (params.buttonText || params.text).slice(0, 640),
                buttons: buttons.map((b) => ({
                  type: "web_url",
                  url: b.url,
                  title: b.title.slice(0, 20),
                })),
              },
            },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const btnJson = (await btnRes.json().catch(() => ({}))) as Record<string, any>;
      if (btnRes.ok && !btnJson.error) return { ok: true };
      console.warn("[meta] tombol ditolak, kirim teks biasa:", btnJson?.error?.message || btnRes.status);
    }

    if (params.deadline && Date.now() >= params.deadline) return { ok: false, skipped: true };
    const kirimTeks = (quickReplies?: { title: string; payload: string }[]) =>
      fetch(`${GRAPH_API_BASE}/${encodeURIComponent(endpointNode)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_type: params.update && params.channel === "FACEBOOK" ? "UPDATE" : "RESPONSE",
          recipient: { id: cleanRecipient },
          message: {
            text: params.text.slice(0, 1900),
            ...(quickReplies?.length
              ? {
                  quick_replies: quickReplies.slice(0, 13).map((q) => ({
                    content_type: "text",
                    title: q.title.slice(0, 20),
                    payload: q.payload,
                  })),
                }
              : {}),
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
    let res = await kirimTeks(params.quickReplies);
    let json = (await res.json().catch(() => ({}))) as Record<string, any>;
    if ((!res.ok || json.error) && params.quickReplies?.length) {
      console.warn("[meta] tombol balasan ditolak, kirim teks biasa:", json?.error?.message || res.status);
      res = await kirimTeks();
      json = (await res.json().catch(() => ({}))) as Record<string, any>;
    }
    if (!res.ok || json.error) {
      return { ok: false, uncertain: res.status >= 500, error: json?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, uncertain: true, error: err instanceof Error ? err.message : "Network error" };
  }
}

async function fetchMetaSenderName(
  channel: "FACEBOOK" | "INSTAGRAM",
  senderId: string,
  token: string
): Promise<string> {
  if (!token) {
    return channel === "FACEBOOK"
      ? `FB User ${senderId.slice(-4)}`
      : `IG User ${senderId.slice(-4)}`;
  }
  try {
    const fields = channel === "FACEBOOK" ? "name,first_name,last_name" : "name,username";
    const res = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(senderId)}?fields=${fields}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5_000),
      }
    );
    if (!res.ok) throw new Error("profile fetch failed");
    const json = (await res.json()) as Record<string, string>;
    return (
      json.name ||
      [json.first_name, json.last_name].filter(Boolean).join(" ") ||
      (json.username ? `@${json.username}` : "") ||
      `${channel === "FACEBOOK" ? "FB" : "IG"} ${senderId.slice(-4)}`
    );
  } catch {
    return `${channel === "FACEBOOK" ? "FB" : "IG"} User ${senderId.slice(-4)}`;
  }
}

/** Tampilkan pengumuman aktif bersama menu utama, dibatasi PENGUMUMAN_REPEAT_HOURS per akun. */
async function sendMetaPengumuman(params: {
  channel: "FACEBOOK" | "INSTAGRAM";
  senderId: string;
  queueKey: string;
  queueId: string;
}) {
  const repeatHours = await getRuntimeSettingNumber("PENGUMUMAN_REPEAT_HOURS", 6);
  const shownKey = `META_PENGUMUMAN_SHOWN_${params.queueKey}`;
  if (repeatHours > 0 && (await isBlockedKey(shownKey))) return;

  const now = new Date();
  const active = await prisma.pengumumanLayanan.findMany({
    where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
    orderBy: { mulai: "desc" },
    take: 3,
  });
  if (active.length === 0) return;

  const parts: string[] = [];
  const reserved: string[] = [];
  for (const p of active) {
    if (parts.join("\n\n").length >= 998) break;
    const claim = await reserveAnnouncement(p, params.queueKey, true);
    if (claim?.fresh) reserved.push(claim.key);
    parts.push(`INFO LAYANAN: ${p.judul}\n${p.isi}`);
  }
  if (!parts.length) return;
  const text = [...parts, "Mohon maaf atas ketidaknyamanannya."].join("\n\n").slice(0, 1000);

  const res = await sendMetaMessage({ channel: params.channel, recipientId: params.senderId, text });
  if (!res.ok) {
    if (!res.uncertain) await Promise.all(reserved.map(releaseAnnouncement));
    console.warn("[meta] pengumuman tidak terkirim:", res.error);
    return;
  }
  if (repeatHours > 0) await setBlockKey(shownKey, repeatHours * 3600);
  await prisma.crmMessage.create({
    data: { queueId: params.queueId, sender: "ADMIN", message: text },
  });
}

const IG_KOMENTAR_AIR_MATI_FRASA = [
  "air mati",
  "airnya mati",
  "mati air",
  "pdam mati",
  "aliran mati",
  "keran mati",
  "kran mati",
  "air macet",
  "airnya macet",
  "aliran macet",
  "air mampet",
  "air seret",
  "air kecil",
  "airnya kecil",
  "aliran kecil",
  "tekanan kecil",
  "tekanan rendah",
  "tekanan lemah",
  "air tidak mengalir",
  "air tak mengalir",
  "air belum mengalir",
  "tidak mengalir",
  "tak mengalir",
  "belum mengalir",
  "tidak ngalir",
  "tak ngalir",
  "belum ngalir",
  "blm ngalir",
  "gak ngalir",
  "ga ngalir",
  "gk ngalir",
  "nggak ngalir",
  "ndak ngalir",
  "nda ngalir",
  "g ngalir",
  "belum lancar",
  "tidak lancar",
  "gak lancar",
  "ga lancar",
  "nggak lancar",
  "kapan ngalir",
  "kapan mengalir",
  "mana airnya",
  "air tidak keluar",
  "air tak keluar",
  "air gak keluar",
  "air ga keluar",
  "air nggak keluar",
  "air belum keluar",
  "tidak keluar air",
  "gak keluar air",
  "ga keluar air",
  "nggak keluar air",
];

/** Deteksi komentar IG kategori 1: Air Mati / Tidak Mengalir / Tekanan Kecil. */
export function isKomentarAirMatiAtauKecil(text: string): boolean {
  const norm = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!norm) return false;

  // Abaikan komentar kabar baik jika tidak mengandung kata keluhan/negasi.
  const kabarBaik = /\b(sudah|udah|sdh)\s+(mengalir|ngalir|lancar|normal|nyala|deras)\b/.test(norm);
  const adaNegasiAtauKeluhan =
    /\b(belum|blm|masih|mati|macet|kecil|pelan|lemah|rendah|seret|mampet|tersendat|tidak|tak|gak|ga|gk|nggak|ndak|nda)\b/.test(
      norm
    );
  if (kabarBaik && !adaNegasiAtauKeluhan) return false;

  if (IG_KOMENTAR_AIR_MATI_FRASA.some((f) => new RegExp(`\\b${f}\\b`).test(norm))) {
    return true;
  }

  const subjekAir = /\b(air|airnya|aliran|alirannya|tekanan|keran|kran|pdam|suplai|ledeng)\b/.test(norm);
  const kondisiMatiKecil =
    /\b(mati|macet|kecil|pelan|lemah|rendah|seret|mampet|tersendat|netes|menetes|kering|kosong|berhenti|stop|putus|padam|drop)\b/.test(
      norm
    );
  return subjekAir && kondisiMatiKecil;
}

/** Pilih variasi balasan komentar IG untuk kategori Air Mati / Tidak Mengalir / Tekanan Kecil agar tidak kaku/spam. */
export function pilihTemplateBalasanKomentarIg(username?: string | null): string {
  const bersih = String(username || "")
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .trim();
  const sapaan = bersih ? `Kak @${bersih}` : "Kak";
  const templates = [
    `Halo ${sapaan}, mohon maaf atas ketidaknyamanannya 🙏 Untuk pengecekan gangguan air di lokasi Kakak, silakan kirim DM ke akun ini ya.`,
    `Mohon maaf atas gangguannya, ${sapaan}. Agar bisa segera kami bantu tindak lanjuti, boleh kirimkan detail kendala dan lokasinya lewat DM ya 😊`,
    `Hai ${sapaan}, terima kasih sudah menginformasikan. Supaya tim SIAGA TIARA bisa langsung mengecek kondisi aliran di wilayah Kakak, silakan lanjut lewat DM ya 🙏`,
    `Kami mohon maaf atas kendala aliran air yang dialami, ${sapaan}. Yuk kirim pesan ke DM kami agar bisa segera kami catat dan tindak lanjuti.`,
    `Terima kasih atas laporannya, ${sapaan} 🙏 Demi kenyamanan dan keamanan data Kakak, silakan sampaikan detail alamat dan keluhannya melalui DM ya.`,
  ];
  return templates[crypto.randomInt(templates.length)];
}

/** Balas komentar Instagram publik lewat Graph API v27.0 (`POST /{comment_id}/replies`). */
export async function balasKomentarInstagram(
  commentId: string,
  pesan: string,
  token: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(commentId)}/replies`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: pesan }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      return {
        ok: false,
        error: String(data?.error?.message || `Meta Graph HTTP ${res.status}`).slice(0, 200),
      };
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal membalas komentar Instagram",
    };
  }
}

export async function processMetaWebhook(body: Record<string, any>): Promise<{
  ok: boolean;
  channel: string;
  processed: number;
  ticketsCreated: string[];
  commentsReplied: number;
}> {
  const objectType = String(body.object || "").toLowerCase();
  const channel: "FACEBOOK" | "INSTAGRAM" =
    objectType === "instagram" ? "INSTAGRAM" : "FACEBOOK";
  const prefix = channel === "INSTAGRAM" ? "ig" : "fb";
  const cfg = await getMetaConfig();
  const token = channel === "FACEBOOK" ? cfg.facebookPageToken : cfg.instagramAccessToken;

  const entries = Array.isArray(body.entry) ? body.entry : [];
  let processed = 0;
  let commentsReplied = 0;
  const ticketsCreated: string[] = [];

  for (const entry of entries) {
    if (channel === "INSTAGRAM" && cfg.igAutoKomentar && token) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      const entryId = String(entry.id || "").trim();
      for (const ch of changes) {
        if (String(ch?.field || "").toLowerCase() !== "comments") continue;
        const val = ch?.value;
        if (!val || typeof val !== "object") continue;
        const commentId = String(val.id || "").trim();
        const commentText = String(val.text || "").trim();
        if (!commentId || !commentText) continue;
        // Abaikan balasan bertingkat agar tidak memicu thread berulang.
        if (val.parent_id) continue;
        const fromId = String(val.from?.id || "").trim();
        if (fromId && (fromId === cfg.instagramAccountId || (entryId && fromId === entryId))) {
          continue;
        }
        if (!isKomentarAirMatiAtauKecil(commentText)) continue;

        const isDupComment = await checkAndMarkDedup(`META_IG_KOMENTAR_DEDUP_${commentId}`, 86400);
        if (isDupComment) continue;

        const mediaId = String(val.media?.id || "global").trim();
        if (fromId) {
          // Maksimal 1 balasan otomatis per pengguna per postingan dalam 6 jam.
          const userCooldown = await checkAndMarkDedup(
            `META_IG_KOMENTAR_CD_${mediaId}_${fromId}`,
            21600
          );
          if (userCooldown) continue;
        }

        const username = String(val.from?.username || "").trim();
        const replyText = pilihTemplateBalasanKomentarIg(username);
        const replyRes = await balasKomentarInstagram(commentId, replyText, token);
        if (replyRes.ok) {
          commentsReplied++;
          processed++;
        } else {
          console.warn("[meta] auto-balas komentar IG gagal:", commentId, replyRes.error);
        }
      }
    }

    const messagingEvents = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const ev of messagingEvents) {
      const msg = ev.message;
      if (!msg || msg.is_echo) continue;

      const senderId = String(ev.sender?.id || "").trim();
      if (!senderId) continue;

      const mid = String(msg.mid || `${senderId}_${ev.timestamp || Date.now()}`);
      const isDup = await checkAndMarkDedup(`META_DEDUP_${mid}`, 600);
      if (isDup) continue;

      const text = String(msg.text || "").trim();
      const attachments = Array.isArray(msg.attachments) ? msg.attachments : [];
      let lokasi = bacaLokasiMeta(text, attachments);
      // Lampiran tanpa isi (mis. lokasi langsung Instagram datang sebagai kartu kosong): tanya balik ke Meta.
      const lampiranKosong =
        !lokasi &&
        !text &&
        attachments.length > 0 &&
        !attachments.some((a: any) => a?.payload?.url || a?.url || a?.file_url);
      let jawabanMeta = "";
      if (lampiranKosong && msg.mid) {
        const tanya = await tanyaIsiPesanMeta(String(msg.mid), token);
        jawabanMeta = tanya.mentah;
        lokasi = bacaLokasiMeta(String(msg.text || ""), tanya.lampiran);
      }
      const adaLampiranLokasi = attachments.some((a: any) => {
        const tipe = String(a?.type || "").toLowerCase();
        return tipe === "location" || (Boolean(lokasi) && !/^(image|video|audio|file|story_mention)$/.test(tipe));
      });
      const firstAttachment = adaLampiranLokasi
        ? undefined
        : attachments.find((a: any) => a?.payload?.url || a?.url || a?.file_url);
      const firstMediaUrl =
        firstAttachment?.payload?.url || firstAttachment?.url || firstAttachment?.file_url || null;
      const isInboundVideo =
        String(firstAttachment?.type || "").toLowerCase().includes("video") ||
        /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(firstMediaUrl || ""));
      const fallbackMediaLabel = isInboundVideo ? "[Video Pelanggan]" : "[Foto Pelanggan]";
      // Instagram: sebutan di story datang sebagai lampiran "story_mention", balasan story lewat reply_to.story.
      const isStoryMention = attachments.some(
        (a: any) => String(a?.type || "").toLowerCase() === "story_mention"
      );
      const isStoryReply = Boolean(msg.reply_to?.story);
      const storyReplyUrl = isStoryReply ? String(msg.reply_to.story.url || "") || null : null;
      const displayText = isStoryMention
        ? ["Menyebut akun Anda di story", text].filter(Boolean).join("\n")
        : isStoryReply
        ? ["Membalas story Anda", text].filter(Boolean).join("\n")
        : adaLampiranLokasi
        ? [`📍 Lokasi dibagikan${lokasi ? `: ${lokasi.linkMaps}` : ""}`, text].filter(Boolean).join("\n")
        : text || fallbackMediaLabel;

      // Kiriman yang isinya tidak diserahkan Meta (mis. lokasi langsung Instagram): tetap dicatat agar admin tahu.
      const tidakTerbaca = !text && !firstMediaUrl && !adaLampiranLokasi;
      // Simpan bentuk asli kiriman yang tidak terbaca (mis. lokasi langsung) untuk ditelusuri admin.
      if (!lokasi && (tidakTerbaca || adaLampiranLokasi)) {
        await catatKirimanMetaTakTerbaca(channel, ev, jawabanMeta).catch(() => {});
      }
      if (tidakTerbaca && !attachments.length && !msg.is_unsupported) continue;
      const tipeLampiran = attachments.map((a: any) => String(a?.type || "")).filter(Boolean).join(", ");
      if (tidakTerbaca) {
        console.warn("[meta] kiriman tidak terbaca:", JSON.stringify(msg).slice(0, 1500));
      }
      const namaKanal = channel === "FACEBOOK" ? "Messenger" : "Instagram";
      const teksTersimpan = tidakTerbaca
        ? lokasi
          ? `📍 Lokasi dibagikan: ${lokasi.linkMaps}`
          : `[Kiriman tidak terbaca oleh sistem${tipeLampiran ? ` (${tipeLampiran})` : ""}. Buka aplikasi ${namaKanal} untuk melihatnya.]`
        : displayText;

      const queueKey = `${prefix}:${senderId}`;
      const senderName = await fetchMetaSenderName(channel, senderId, token);
      const now = new Date();
      const timestamp = Number(ev.timestamp);
      const lastCustomerAt = timestamp > 0 && timestamp <= +now ? new Date(timestamp) : now;
      const windowExpiresAt = new Date(+lastCustomerAt + DM_WINDOW_MS);

      let createdTicketId: string | undefined;
      // Tiket hanya dibuat dari alur yang dibuka admin dengan templat "Minta Data Pelanggan" di Chat Pelanggan:
      // isi data → konfirmasi (Ya / Tambahkan lokasi / Ganti data) → tiket.
      const formKey = metaFormAduanKey(queueKey);
      const formRow = cfg.autoReplyEnabled
        ? await prisma.rateLimitBucket.findUnique({ where: { key: formKey } }).catch(() => null)
        : null;
      const tahapAwal = formRow && formRow.expiresAt > now ? formRow.count : 0;
      // Tombol Menu Utama (atau ketik "menu") di tengah formulir aduan membatalkan formulir itu.
      const kembaliKeMenu =
        cfg.menuOtomatis && (msg.quick_reply?.payload === "MENU_UTAMA" || /^menu$/i.test(text.trim()));
      if (tahapAwal && kembaliKeMenu) await setBlockKey(formKey, 0);
      const tahap = kembaliKeMenu ? 0 : tahapAwal;
      const balasan: {
        text: string;
        quickReplies?: { title: string; payload: string }[];
        buttonText?: string;
        linkButtons?: { title: string; url: string }[];
      }[] = [];
      let menuDitampilkan = false;
      // Di tahap lokasi, kiriman lokasi yang titiknya tidak diserahkan Meta tetap membuat tiket (tanpa titik peta).
      const lokasiTanpaTitik =
        tahap === TAHAP_LOKASI && !lokasi && (adaLampiranLokasi || tidakTerbaca);

      if (tahap) {
        try {
          const setTahap = (count: number) =>
            prisma.rateLimitBucket.update({ where: { key: formKey }, data: { count } });
          const linked = await prisma.chatAdminQueue.findUnique({
            where: { phone: queueKey },
            select: { id: true, aduanId: true },
          });
          // Satu akun hanya boleh punya satu aduan yang belum selesai.
          const cekAduanAktif = async () => {
            const aktif = await prisma.aduan.findFirst({
              where: {
                status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] },
                OR: [{ noHp: queueKey }, ...(linked?.aduanId ? [{ id: linked.aduanId }] : [])],
              },
              select: { id: true },
              orderBy: { waktuMasuk: "desc" },
            });
            if (!aktif) return;
            balasan.push({
              text: `Anda masih memiliki aduan aktif dengan ID ${aktif.id}. Mohon tunggu hingga selesai sebelum membuat aduan baru.`,
            });
            await setBlockKey(formKey, 0);
            throw new MetaTriageOnly();
          };

          const payload = String(msg.quick_reply?.payload || "");
          const ketik = text.toLowerCase().replace(/[^a-z ]+/g, " ").trim();
          // Pesan pelanggan sejak formulir ini dibuka, terbaru lebih dulu.
          const riwayatIsian = async () => {
            if (!linked) return [];
            const rows = await prisma.crmMessage.findMany({
              where: {
                queueId: linked.id,
                sender: "CUSTOMER",
                createdAt: { gte: new Date((formRow?.expiresAt.getTime() ?? now.getTime()) - META_FORM_ADUAN_TTL_JAM * 3600 * 1000) },
              },
              orderBy: { createdAt: "desc" },
              take: 15,
              select: { message: true },
            });
            return rows.map((r) => r.message);
          };
          let dataBaru = payload ? null : await bacaDataAduan(text);
          // Susulan: setelah nomor/kecamatan ditolak, pelanggan cukup mengirim bagian itu saja.
          const percobaan =
            !payload &&
            Boolean(text) &&
            !dataBaru &&
            tahap === TAHAP_ISI_DATA &&
            (bentukFormulir(text) || /\d{5,}/.test(text) || (pesanPendek(text) && Boolean(await findCabangInText(text))));
          let kurangGabung: "NOMOR" | "KECAMATAN" | null = null;
          let adaFormulir = Boolean(dataBaru);
          if (percobaan) {
            const lama = await riwayatIsian();
            const gabung = await gabungIsianAduan([text, ...(lama[0] === text ? lama.slice(1) : lama)]);
            dataBaru = gabung.data;
            kurangGabung = gabung.kurang;
            adaFormulir = gabung.adaFormulir;
          }
          const pilihYa = payload === "ADUAN_YA" || /^(ya|iya|y|ok|oke|benar|betul|sudah benar|ya buat aduan)$/.test(ketik);
          const pilihLokasi = payload === "ADUAN_LOKASI" || /^(lokasi|tambah lokasi|tambahkan lokasi)$/.test(ketik);
          const pilihGanti = payload === "ADUAN_GANTI" || /^(ganti|ganti data|ubah|ubah data|salah)$/.test(ketik);

          const salahKey = metaAduanSalahKey(queueKey);
          // Jumlah digit dan awalan nomor sengaja tidak disebut, supaya nomor asal tidak bisa disesuaikan.
          // Tombol Hubungi Admin baru muncul pada isian salah yang kedua.
          const tolakIsian = async (kurang: "NOMOR" | "KECAMATAN") => {
            const salah = await incrementRateLimit(salahKey, META_FORM_ADUAN_TTL_JAM * 3600);
            balasan.push({
              text:
                kurang === "NOMOR"
                  ? `Nomor ID Pelanggan belum sesuai. Mohon periksa kembali nomor pada lembar tagihan Anda, lalu ${adaFormulir ? "kirim Nomor ID Pelanggan yang benar. Data lainnya tidak perlu diisi ulang." : "kirim ulang data aduan dalam 1 pesan."}`
                  : adaFormulir
                    ? "Kecamatan belum kami kenali. Mohon kirim nama kecamatan Anda. Data lainnya tidak perlu diisi ulang."
                    : bentukFormulir(text)
                      ? "Kecamatan belum kami kenali. Mohon kirim ulang data aduan dalam 1 pesan dengan nama kecamatan yang benar."
                      : "Data aduan belum lengkap. Mohon kirim data aduan Anda dalam 1 pesan sesuai format sebelumnya.",
              quickReplies: [
                ...(salah.count >= 2 ? [TOMBOL_HUBUNGI_ADMIN] : []),
                ...(cfg.menuOtomatis ? [TOMBOL_MENU_UTAMA] : []),
              ],
            });
            if (tahap !== TAHAP_ISI_DATA) await setTahap(TAHAP_ISI_DATA);
          };
          // Pencocokan nomor aduan ke API tagihan dapat dimatikan; format nomor tetap selalu divalidasi.
          let nomorDitolak: "TIDAK_TERDAFTAR" | "BATAS" | "" = "";
          if (cfg.cekNopelAduan && dataBaru) {
            const jatah = await incrementRateLimit(`META_ADUAN_CEK_RL_${queueKey.toLowerCase()}`, 3600, META_TAGIHAN_MAKS_PER_JAM);
            if (!jatah.allowed) nomorDitolak = "BATAS";
            else if ((await cekNoPelangganTerdaftar(dataBaru.noPelanggan)) === "TIDAK_TERDAFTAR") nomorDitolak = "TIDAK_TERDAFTAR";
          }

          if (payload === "MENU_ADMIN") {
            await Promise.all([setBlockKey(formKey, 0), setBlockKey(salahKey, 0)]);
            balasan.push({
              text: "Baik, percakapan ini kami teruskan ke admin. Silakan tulis pertanyaan atau keluhan Anda di sini; admin kami akan membalas pada jam layanan.",
            });
          } else if (nomorDitolak === "BATAS") {
            balasan.push({
              text: "Data aduan belum dapat kami proses. Silakan ketuk Hubungi Admin untuk dibantu petugas kami.",
              quickReplies: [TOMBOL_HUBUNGI_ADMIN, ...(cfg.menuOtomatis ? [TOMBOL_MENU_UTAMA] : [])],
            });
          } else if (nomorDitolak) {
            await tolakIsian("NOMOR");
          } else if (dataBaru) {
            await cekAduanAktif();
            await setBlockKey(salahKey, 0);
            balasan.push({
              text: [
                "Mohon periksa data aduan Anda:",
                "",
                `Nama: ${dataBaru.nama || senderName}`,
                `No. Pelanggan: ${dataBaru.noPelanggan}`,
                `No. HP/WhatsApp: ${dataBaru.noHp || "-"}`,
                `Alamat/Patokan: ${dataBaru.lokasiDetail || "-"}`,
                `Kecamatan/Cabang: ${dataBaru.cabang.nama}`,
                `Keluhan: ${dataBaru.keterangan}`,
                "",
                "Pilih tombol di bawah, atau balas dengan mengetik:",
                "YA - buat aduan",
                "LOKASI - tambahkan lokasi, lalu aduan dibuat",
                "GANTI - perbaiki data",
              ].join("\n"),
              quickReplies: TOMBOL_KONFIRMASI_ADUAN,
            });
            await setTahap(TAHAP_KONFIRMASI);
          } else if (tahap >= TAHAP_KONFIRMASI && pilihGanti) {
            balasan.push({ text: "Baik, silakan kirim ulang data aduan Anda dalam 1 pesan sesuai format sebelumnya." });
            await setTahap(TAHAP_ISI_DATA);
          } else if (tahap >= TAHAP_KONFIRMASI && pilihLokasi && !lokasi) {
            balasan.push({
              text: "Silakan bagikan lokasi Anda di chat ini. Aduan langsung dibuat setelah lokasi kami terima.",
            });
            await setTahap(TAHAP_LOKASI);
          } else if (tahap >= TAHAP_KONFIRMASI && (pilihYa || lokasi || lokasiTanpaTitik)) {
            // Data aduan = formulir terakhir pelanggan di percakapan ini, berikut susulannya.
            const { data } = await gabungIsianAduan(await riwayatIsian());
            if (!data) throw new MetaTriageOnly();
            await cekAduanAktif();

            const created = await createAduan({
              cabangId: data.cabang.id,
              wilayah: data.cabang.wilayah,
              namaPelanggan: data.nama && data.nama.length >= 3 ? data.nama : senderName,
              noPelanggan: data.noPelanggan,
              // Tanpa No HP, kode akun dipakai agar aduan tetap tersambung ke DM-nya.
              noHp: data.noHp || queueKey,
              jenisGangguan: data.keterangan,
              keterangan: data.keterangan,
              lokasiDetail: lokasiTanpaTitik
                ? [data.lokasiDetail, `Lokasi dibagikan di DM ${namaKanal} (lihat di aplikasi ${namaKanal})`]
                    .filter(Boolean)
                    .join(" | ")
                    .slice(0, 240)
                : data.lokasiDetail,
              latitude: lokasi?.latitude,
              longitude: lokasi?.longitude,
              linkMaps: lokasi?.linkMaps,
              sumberAduan:
                channel === "FACEBOOK" ? SumberAduan.FACEBOOK : SumberAduan.INSTAGRAM,
              photoUrls: [],
              source: "WEBHOOK_ADUAN",
              actorNama: `${channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM"} (${senderName})`,
              enforceBusinessHours: false,
              enforceActiveLimit: false,
            });
            createdTicketId = created.aduan.id;
            ticketsCreated.push(createdTicketId);
            await setBlockKey(formKey, 0);

            // Sama dengan pesan saat aduan dibuat dari dashboard.
            const trackingUrl = buildTrackingUrl(createdTicketId);
            balasan.push({
              text: [
                `ADUAN ANDA BERHASIL DIBUAT`,
                `ID Tiket: ${createdTicketId}`,
                `Jenis: ${JENIS_GANGGUAN_LABELS[created.aduan.jenisGangguan]}`,
                `Status: Baru`,
                ``,
                `Tim PERUMDAM Tirta Ardhia Rinjani akan segera menindaklanjuti laporan Anda. Simpan ID Tiket di atas untuk memantau perkembangan.`,
                ...(cfg.menuOtomatis ? ["", KETIK_MENU] : []),
              ].join("\n"),
            });
            if (trackingUrl) {
              balasan.push({
                text: `Pantau progres aduan Anda:\n${trackingUrl}`,
                buttonText: `Pantau progres aduan Anda:`,
                linkButtons: [{ title: "Cek Status Aduan", url: trackingUrl }],
              });
            }
          } else if (percobaan) {
            const kurang = kurangGabung ?? (await dataAduanKurang(text));
            if (kurang) await tolakIsian(kurang);
          }
        } catch (err) {
          if (!(err instanceof MetaTriageOnly)) console.warn("[meta] auto-ticket failed:", err);
        }
      }

      // Cek tagihan dibuka admin lewat templat "Cek Tagihan". Setelah launching (menuOtomatis), pelanggan juga
      // mendapat sapaan + menu layanan di chat pertama dan bisa memilih sendiri.
      if (!tahap && cfg.autoReplyEnabled && !createdTicketId) {
        try {
          const tagihanKey = metaTagihanKey(queueKey);
          const menuKey = metaMenuKey(queueKey);
          const progresKey = metaProgresKey(queueKey);
          const infoKey = metaInfoKey(queueKey);
          const payload = String(msg.quick_reply?.payload || "");
          const ketik = text.toLowerCase().replace(/\s+/g, " ").trim();
          const menuTerbuka = cfg.menuOtomatis && (await isBlockedKey(menuKey));
          const infoTerbuka = cfg.menuOtomatis && (await isBlockedKey(infoKey));
          const infoIds = Object.keys(INFO_LAYANAN_PAGES);
          const nomorInfo = infoTerbuka && /^\d{1,2}$/.test(ketik) ? Number(ketik) : 0;
          const infoPilih = payload.startsWith("INFO_")
            ? payload
            : nomorInfo >= 1 && nomorInfo <= infoIds.length
              ? `INFO_${infoIds[nomorInfo - 1]}`
              : "";
          const angka =
            !infoTerbuka && menuTerbuka && /^[1-4]$/.test(ketik)
              ? ["MENU_ADUAN", "MENU_PROGRES", "MENU_TAGIHAN", "MENU_INFO"][Number(ketik) - 1]
              : "";
          const pilih = cfg.menuOtomatis ? payload || angka : "";
          const tagihanTerbuka = await isBlockedKey(tagihanKey);
          const nomor = text.match(/^\D{0,20}(\d{6,12})\D{0,5}$/)?.[1];
          const tombolInfo = Object.entries(INFO_LAYANAN_PAGES).map(([id, p]) => ({ title: p.title, payload: `INFO_${id}` }));

          // Tombol kembali hanya ada setelah launching; di alur templat tidak ada menu untuk dituju.
          const kembali = cfg.menuOtomatis ? [TOMBOL_MENU_UTAMA] : [];
          const balasProgres = (
            aduan: NonNullable<Awaited<ReturnType<typeof findAduanByFlexibleId>>>,
            statusLogs: { statusBaru: StatusAduan; keterangan: string | null; waktu: Date | string }[] =
              aduan.statusLogs
          ) => {
            const url = buildTrackingUrl(aduan.id);
            balasan.push({
              text: teksUntukDm(buildTrackingReply({ ...aduan, statusLogs })),
              ...(url ? {} : { quickReplies: kembali }),
            });
            if (url) {
              balasan.push({
                text: `Pantau progres aduan Anda:\n${url}`,
                buttonText: "Pantau progres aduan Anda:",
                linkButtons: [{ title: "Cek Status Aduan", url }],
              });
              balasan.push({ text: "Ada lagi yang bisa kami bantu?", quickReplies: kembali });
            }
          };

          if (pilih === "MENU_ADUAN") {
            await Promise.all([
              setBlockKey(infoKey, 0),
              setBlockKey(formKey, META_FORM_ADUAN_TTL_JAM * 3600),
            ]);
            balasan.push({ text: META_FORM_ADUAN_ISI, quickReplies: kembali });
          } else if (pilih === "MENU_PROGRES") {
            await setBlockKey(infoKey, 0);
            const antre = await prisma.chatAdminQueue.findUnique({ where: { phone: queueKey }, select: { aduanId: true } });
            const terakhir = await prisma.aduan.findFirst({
              where: { OR: [{ noHp: queueKey }, ...(antre?.aduanId ? [{ id: antre.aduanId }] : [])] },
              orderBy: { waktuMasuk: "desc" },
              select: {
                id: true,
                statusLogs: {
                  where: { statusBaru: { in: [StatusAduan.KENDALA, StatusAduan.DITUNDA] } },
                  orderBy: { waktu: "desc" },
                  take: 5,
                  select: { statusBaru: true, keterangan: true, waktu: true },
                },
              },
            });
            const aduan = terakhir ? await findAduanByFlexibleId(terakhir.id) : null;
            if (aduan) balasProgres(aduan, terakhir?.statusLogs || []);
            else {
              await setBlockKey(progresKey, 3600);
              balasan.push({ text: "Silakan ketik ID Tiket aduan Anda (contoh: PRY7K2A).", quickReplies: kembali });
            }
          } else if (pilih === "MENU_TAGIHAN") {
            await Promise.all([
              setBlockKey(infoKey, 0),
              setBlockKey(tagihanKey, META_TAGIHAN_TTL_JAM * 3600),
            ]);
            balasan.push({ text: META_TAGIHAN_MINTA_NOMOR, quickReplies: kembali });
          } else if (payload === "MENU_ADMIN") {
            // Pelanggan memilih admin: menu ditutup supaya pesan berikutnya tidak dijawab bot.
            await Promise.all([
              setBlockKey(menuKey, 0),
              setBlockKey(progresKey, 0),
              setBlockKey(tagihanKey, 0),
              setBlockKey(infoKey, 0),
            ]);
            balasan.push({
              text: "Baik, percakapan ini kami teruskan ke admin. Silakan tulis pertanyaan atau keluhan Anda di sini; admin kami akan membalas pada jam layanan.",
            });
          } else if (pilih === "MENU_INFO") {
            await setBlockKey(infoKey, 3600);
            balasan.push({ text: daftarInfoLayanan(), quickReplies: [...tombolInfo, ...kembali] });
          } else if (cfg.menuOtomatis && infoPilih && INFO_LAYANAN_PAGES[infoPilih.slice(5)]) {
            await setBlockKey(infoKey, 3600);
            balasan.push({
              text: `${teksUntukDm(INFO_LAYANAN_PAGES[infoPilih.slice(5)].body)}\n\n${KETIK_MENU}`,
              quickReplies: [
                ...(INFO_LAYANAN_PAGES[infoPilih.slice(5)].showAdminBtn ? [TOMBOL_HUBUNGI_ADMIN] : []),
                { title: "Info Lainnya", payload: "MENU_INFO" },
                TOMBOL_MENU_UTAMA,
              ],
            });
          } else if (cfg.menuOtomatis && (payload === "MENU_UTAMA" || ketik === "menu")) {
            await Promise.all([
              setBlockKey(menuKey, 3600),
              setBlockKey(metaBantuanKey(queueKey), 0),
              setBlockKey(infoKey, 0),
            ]);
            balasan.push({ text: sapaanMenu(senderName), quickReplies: META_MENU_UTAMA });
            menuDitampilkan = true;
          } else if (cfg.menuOtomatis && /^[a-z0-9-]{5,16}$/i.test(text) && /[a-z]/i.test(text) && (await isBlockedKey(progresKey))) {
            const aduan = await findAduanByFlexibleId(text);
            if (aduan) {
              await setBlockKey(progresKey, 0);
              balasProgres(aduan);
            } else if (/\d/.test(text)) {
              // Kata biasa tanpa angka ("terima", "halo") tidak dianggap ID tiket yang salah.
              balasan.push({
                text: `ID Tiket ${text.toUpperCase()} tidak ditemukan. Periksa kembali ID pada pesan konfirmasi aduan Anda.`,
                quickReplies: [TOMBOL_HUBUNGI_ADMIN, ...kembali],
              });
            }
          } else if (tagihanTerbuka && nomor) {
            const jatah = await incrementRateLimit(`META_TAGIHAN_RL_${queueKey.toLowerCase()}`, 3600, META_TAGIHAN_MAKS_PER_JAM);
            if (!jatah.allowed) {
              balasan.push({
                text: "Batas cek tagihan untuk akun ini sudah tercapai. Silakan coba lagi 1 jam kemudian.",
                quickReplies: [TOMBOL_HUBUNGI_ADMIN, ...kembali],
              });
            } else {
              const hasil = await lookupCustomerBilling(nomor);
              balasan.push({
                text:
                  hasil.status === "UNCONFIGURED"
                    ? "Layanan cek tagihan belum tersedia saat ini. Admin kami akan membantu Anda."
                    : `${formatTagihanMeta(hasil)}\n\nKetik nomor pelanggan lain untuk cek ulang.`,
                // Tombol admin hanya saat pencarian gagal.
                quickReplies: hasil.ok ? kembali : [TOMBOL_HUBUNGI_ADMIN, ...kembali],
              });
            }
          } else if (cfg.menuOtomatis) {
            const lama = await prisma.chatAdminQueue.findUnique({
              where: { phone: queueKey },
              select: { lastCustomerAt: true },
            });
            const bantuanKey = metaBantuanKey(queueKey);
            if (!tagihanTerbuka && (!lama?.lastCustomerAt || now.getTime() - lama.lastCustomerAt.getTime() > 24 * 3600 * 1000)) {
              // Chat pertama (atau setelah 24 jam tidak chat): sapaan + menu layanan, satu kali.
              await Promise.all([
                setBlockKey(menuKey, 3600),
                setBlockKey(bantuanKey, 0),
                setBlockKey(infoKey, 0),
              ]);
              balasan.push({ text: sapaanMenu(senderName), quickReplies: META_MENU_UTAMA });
              menuDitampilkan = true;
            } else if (menuTerbuka && text && !(await isBlockedKey(bantuanKey))) {
              // Menu masih terbuka tetapi ketikan bukan pilihan: tawarkan admin, satu kali saja.
              await setBlockKey(bantuanKey, 3600);
              balasan.push({
                text: "Maaf, kami belum memahami pesan Anda. Silakan pilih salah satu layanan, atau ketuk Hubungi Admin untuk dibantu petugas kami.",
                quickReplies: [...META_MENU_UTAMA, TOMBOL_HUBUNGI_ADMIN],
              });
            }
          }
        } catch (err) {
          console.warn("[meta] menu/cek tagihan gagal:", err);
        }
      }

      const queue = await prisma.chatAdminQueue.upsert({
        where: { phone: queueKey },
        update: {
          nama: senderName,
          channel,
          status: "OPEN",
          aduanId: createdTicketId || undefined,
          context: channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM",
          lastCustomerMessage: teksTersimpan,
          lastCustomerAt,
          windowExpiresAt,
          unreadCount: { increment: 1 },
        },
        create: {
          phone: queueKey,
          nama: senderName,
          channel,
          status: "OPEN",
          aduanId: createdTicketId || null,
          context: channel === "FACEBOOK" ? "Facebook Messenger" : "Instagram DM",
          lastCustomerMessage: teksTersimpan,
          lastCustomerAt,
          windowExpiresAt,
          unreadCount: 1,
        },
      });

      await markChatWaiting(queue.id, now);

      // Lokasi bertitik yang menyusul setelah tiket jadi (mis. lokasi langsung dikirim ulang): isikan ke tiket terbuka yang belum bertitik.
      if (lokasi && !createdTicketId) {
        try {
          const tanpaTitik = await prisma.aduan.findFirst({
            where: {
              status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] },
              latitude: null,
              OR: [{ noHp: queueKey }, ...(queue.aduanId ? [{ id: queue.aduanId }] : [])],
            },
            select: { id: true, lokasiDetail: true },
            orderBy: { waktuMasuk: "desc" },
          });
          if (tanpaTitik) {
            await prisma.aduan.update({
              where: { id: tanpaTitik.id },
              data: {
                latitude: lokasi.latitude,
                longitude: lokasi.longitude,
                linkMaps: lokasi.linkMaps,
                lokasiDetail:
                  (tanpaTitik.lokasiDetail || "")
                    .split(" | ")
                    .filter((x) => !x.startsWith("Lokasi dibagikan di DM "))
                    .join(" | ") || null,
              },
            });
          }
        } catch (err) {
          console.warn("[meta] isi titik susulan gagal:", err);
        }
      }

      await prisma.crmMessage.create({
        data: {
          queueId: queue.id,
          sender: "CUSTOMER",
          message: teksTersimpan,
          mediaUrl: firstMediaUrl || storyReplyUrl,
        },
      });

      if (menuDitampilkan && cfg.pengumumanEnabled && token) {
        try {
          await sendMetaPengumuman({ channel, senderId, queueKey, queueId: queue.id });
        } catch (err) {
          console.warn("[meta] pengumuman gagal:", err);
        }
      }

      if (token) {
        for (const b of balasan) {
          const res = await sendMetaMessage({ channel, recipientId: senderId, ...b });
          if (res.ok) {
            await prisma.crmMessage.create({
              data: { queueId: queue.id, sender: "ADMIN", message: b.text },
            });
          }
        }
      }

      processed++;
    }
  }

  return { ok: true, channel, processed, ticketsCreated, commentsReplied };
}
