import { normalizeNoPelanggan } from "@/lib/phone";
import { getAllRuntimeSettings, upsertRuntimeSetting } from "@/lib/settings";
import { decryptSecret, encryptSecret } from "@/lib/crypto";


/** Alamat dasar saja: buang query, garis miring akhir, dan nama perintah yang ikut tertempel. */
export function normalizeBillingBaseUrl(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .replace(/\/(getTagihanDetail|cekPelanggan)$/i, "")
    .replace(/\/+$/, "");
}

/** Alamat & token API tagihan: dari Pengaturan → Integrasi API; bila kosong, dari environment server. */
export async function getBillingConfig(): Promise<{ baseUrl: string; token: string; dariPengaturan: boolean }> {
  const rt = await getAllRuntimeSettings().catch(() => ({}) as Record<string, string>);
  let token = "";
  try {
    token = decryptSecret(rt.BILLING_API_TOKEN) || "";
  } catch {
    token = "";
  }
  const dariPengaturan = Boolean(token);
  if (!token) token = (process.env.BILLING_API_TOKEN || "").trim();
  const baseUrl = normalizeBillingBaseUrl(rt.BILLING_API_BASE_URL || process.env.BILLING_API_BASE_URL || "");
  return { baseUrl, token, dariPengaturan };
}

/** Alamat API tagihan: http/https ke host publik; alamat lokal & jaringan dalam ditolak. */
export function isAllowedBillingBaseUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.includes(":")) return false;
    if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    return h.includes(".");
  } catch {
    return false;
  }
}

export async function saveBillingConfig(input: { baseUrl?: string; token?: string }) {
  if (input.token && input.token.trim()) {
    await upsertRuntimeSetting("BILLING_API_TOKEN", encryptSecret(input.token.trim()), "AES-256-GCM encrypted token API tagihan");
  }
  if (input.baseUrl !== undefined) {
    await upsertRuntimeSetting("BILLING_API_BASE_URL", normalizeBillingBaseUrl(input.baseUrl), "Alamat dasar API tagihan");
  }
}

/**
 * PDAM Billing API Client — Diporting dari 04_WhatsApp_Core_ChatAdmin_Billing.gs
 * Mendukung getTagihanDetail & cekPelanggan dengan masking data pelanggan otomatis.
 */

export interface BillingPeriodItem {
  periode: string;
  meterLalu: number;
  meterKini: number;
  pemakaian: number;
  tagihan: number;
  denda: number;
  total: number;
}

export interface BillingLookupResult {
  ok: boolean;
  status: "HAS_BILL" | "NO_BILL" | "CUSTOMER_NOT_FOUND" | "UNCONFIGURED" | "ERROR";
  noPelanggan: string;
  nama?: string;
  alamat?: string;
  golongan?: string;
  totalTagihan: number;
  totalLembar: number;
  items: BillingPeriodItem[];
  message: string;
  /** Server menjawab 404 bukan-JSON: alamat API salah, bukan nomor pelanggan. */
  alamatSalah?: boolean;
  /** Ringkasan bentuk jawaban API (nilai status, pesan, nama kolom); tanpa data pelanggan. Untuk Tes Sambungan. */
  petunjukApi?: string;
}

function maskText(text?: string | null): string {
  const s = String(text || "").trim();
  if (!s || s === "-") return "-";
  return s
    .split(/\s+/)
    .map((word) => {
      // Bukan tanda bintang: WhatsApp dan Messenger membacanya sebagai tanda teks tebal.
      if (word.length <= 2) return word[0] + "•";
      return word.slice(0, 2) + "•".repeat(Math.min(5, word.length - 2));
    })
    .join(" ");
}

// Pembacaan jawaban mengikuti Apps Script V12.13: daftar tagihan ada di `pelanggan`
// (atau tagihan/data/result/items/rows), nama kolom bisa huruf besar atau kecil.
type Row = Record<string, unknown>;
const K_NAMA = ["nama", "nama_pelanggan", "nm_pelanggan", "nmpelanggan"];
const K_ALAMAT = ["alamat", "alamat_pelanggan"];
const K_GOLONGAN = ["golongan", "gol", "tarif"];
const K_TAGIHAN = ["tagihan", "total", "jumlah", "jml_tagihan", "total_tagihan", "rp_tagihan", "rekening", "harga_air", "rp_air"];

function pick(obj: unknown, keys: string[]): unknown {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return "";
  const map = new Map(Object.keys(obj as Row).map((k) => [k.toLowerCase(), k]));
  for (const key of keys) {
    const real = map.get(key.toLowerCase());
    const v = real ? (obj as Row)[real] : undefined;
    if (v !== null && v !== undefined && String(v).trim() !== "") return v;
  }
  return "";
}

function isBillingTruthy(v: unknown): boolean {
  if (v === true || v === 1) return true;
  return ["true", "1", "ok", "success", "berhasil", "found"].includes(String(v ?? "").toLowerCase().trim());
}

function parseAmount(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const t = String(v ?? "").trim();
  if (/^-?\d+[.,]\d{1,2}$/.test(t)) return Number(t.replace(",", ".")) || 0;
  return Number(t.replace(/[^0-9-]/g, "")) || 0;
}

function asBillingRows(v: unknown): Row[] {
  if (!v) return [];
  if (Array.isArray(v)) return v.filter((x) => x && typeof x === "object") as Row[];
  if (typeof v === "object" && pick(v, ["tagihan", "total", "jumlah", "periode"]) !== "") return [v as Row];
  return [];
}

function extractBillingList(payload: unknown): Row[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return asBillingRows(payload);
  if (typeof payload !== "object") return [];
  const p = payload as Row;
  const get = (o: unknown, k: string) => pick(o, [k]);
  const data = get(p, "data");
  const result = get(p, "result");
  const candidates = [
    get(p, "pelanggan"), get(p, "tagihan"), data, result, get(p, "results"), get(p, "items"), get(p, "rows"),
    get(data, "pelanggan"), get(data, "tagihan"), get(data, "result"), get(data, "results"), get(data, "items"), get(data, "rows"),
    get(result, "pelanggan"), get(result, "tagihan"), get(result, "data"), get(result, "items"),
  ];
  for (const c of candidates) {
    const rows = asBillingRows(c);
    if (rows.length) return rows;
  }
  return asBillingRows(p);
}

function ringkasJawaban(json: unknown): string {
  if (!json || typeof json !== "object") return "bukan JSON";
  if (Array.isArray(json)) return `daftar ${json.length} baris`;
  const status = String(pick(json, ["status", "success", "result", "ok"]) || "-").slice(0, 20);
  const pesan = String(pick(json, ["message", "msg", "pesan", "error", "keterangan"]) || "").slice(0, 80);
  const kolom = Object.keys(json as Row).slice(0, 8).join(",");
  return `status=${status}${pesan ? `, pesan="${pesan}"` : ""}, kolom=[${kolom}]`;
}

function safeParseJson(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText.replace(/^\uFEFF/, "").trim();
  const start = cleaned.indexOf("{");
  const startArr = cleaned.indexOf("[");
  const idx =
    start === -1 ? startArr : startArr === -1 ? start : Math.min(start, startArr);
  if (idx === -1) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(idx));
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function lookupCustomerBilling(rawNoPelanggan: string): Promise<BillingLookupResult> {
  const check = normalizeNoPelanggan(rawNoPelanggan, { minLen: 4, maxLen: 20 });
  if (!check.valid) {
    return {
      ok: false,
      status: "ERROR",
      noPelanggan: rawNoPelanggan,
      totalTagihan: 0,
      totalLembar: 0,
      items: [],
      message: check.error || "Nomor pelanggan tidak valid.",
    };
  }

  const { baseUrl, token } = await getBillingConfig();
  const maskEnabled = (process.env.BILLING_MASK_CUSTOMER_DATA || "YA").toUpperCase() !== "TIDAK";
  const maxRows = Math.max(1, Number(process.env.BILLING_MAX_DETAIL_ROWS || 6));

  // Alamat tidak punya nilai bawaan di kode: tanpa alamat atau token, tidak ada server yang dihubungi.
  if (!token || !baseUrl) {
    return {
      ok: false,
      status: "UNCONFIGURED",
      noPelanggan: check.value,
      totalTagihan: 0,
      totalLembar: 0,
      items: [],
      message: "Integrasi Billing API belum dikonfigurasi pada server.",
    };
  }

  try {
    const url = `${baseUrl}/getTagihanDetail?token=${encodeURIComponent(token)}&nosamw=${encodeURIComponent(check.value)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const rawText = await res.text();
    const json = safeParseJson(rawText);
    if (res.status === 404 && !json) {
      console.warn("[billing] alamat API menjawab 404");
      return {
        ok: false,
        status: "ERROR",
        noPelanggan: check.value,
        totalTagihan: 0,
        totalLembar: 0,
        items: [],
        message: "Layanan cek tagihan sedang mengalami gangguan. Silakan coba beberapa saat lagi.",
        alamatSalah: true,
      };
    }
    // Jawaban yang bukan JSON atau galat server adalah gangguan, bukan "pelanggan tidak ditemukan".
    if (!json || res.status >= 500) throw new Error("BillingApiDown");

    const list = extractBillingList(json);
    const customerObj = list[0] ?? {};
    const pelangganObj = pick(json, ["pelanggan"]);
    const rawNama = String(pick(customerObj, K_NAMA) || pick(pelangganObj, K_NAMA) || "").trim();
    const rawAlamat = String(pick(customerObj, K_ALAMAT) || pick(pelangganObj, K_ALAMAT) || "").trim();
    const golongan = String(pick(customerObj, K_GOLONGAN) || "").trim();

    if (list.length === 0) {
      // Distinguish NO_BILL vs CUSTOMER_NOT_FOUND via cekPelanggan
      const cekUrl = `${baseUrl}/cekPelanggan?token=${encodeURIComponent(token)}&nosamw=${encodeURIComponent(check.value)}`;
      const cekRes = await fetch(cekUrl, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
      const cekJson = cekRes ? safeParseJson(await cekRes.text()) : null;
      if (!cekRes || !cekJson || cekRes.status >= 500) throw new Error("BillingApiDown");
      const cekList = extractBillingList(cekJson);
      const cekAda = cekList.length > 0 || isBillingTruthy(pick(cekJson, ["status", "success", "result", "ok"]));
      const cekNama = String(pick(cekList[0], K_NAMA) || pick(cekJson, K_NAMA) || "").trim();
      const cekAlamat = String(pick(cekList[0], K_ALAMAT) || "").trim();
      const foundNama = cekNama || (cekAda ? "Pelanggan" : "");

      if (foundNama) {
        return {
          ok: true,
          status: "NO_BILL",
          noPelanggan: check.value,
          nama: cekNama ? (maskEnabled ? maskText(cekNama) : cekNama) : undefined,
          alamat: maskEnabled ? maskText(cekAlamat) : cekAlamat,
          totalTagihan: 0,
          totalLembar: 0,
          items: [],
          message: `Tidak ada tagihan aktif untuk No Pelanggan ${check.value}.`,
        };
      }

      return {
        ok: false,
        status: "CUSTOMER_NOT_FOUND",
        noPelanggan: check.value,
        totalTagihan: 0,
        totalLembar: 0,
        items: [],
        message: `Data pelanggan ${check.value} tidak ditemukan.`,
        petunjukApi: ringkasJawaban(json) + " | cekPelanggan: " + ringkasJawaban(cekJson),
      };
    }

    let totalAll = 0;
    const allItems: BillingPeriodItem[] = list.map((r) => {
      const tagihan = parseAmount(pick(r, K_TAGIHAN));
      const denda = parseAmount(pick(r, ["denda", "rp_denda"]));
      const total = tagihan + denda;
      totalAll += total;
      const mLalu = parseAmount(pick(r, ["meter_lalu", "stan_lalu", "angka_lalu", "awal"]));
      const mKini = parseAmount(pick(r, ["meter_kini", "stan_kini", "angka_kini", "akhir"]));
      const pakai = pick(r, ["pakai", "pemakaian", "m3"]);
      return {
        periode: String(pick(r, ["periode", "bulan", "rek_bulan", "bln_rek"]) || "-"),
        meterLalu: mLalu,
        meterKini: mKini,
        pemakaian: pakai === "" ? Math.max(0, mKini - mLalu) : parseAmount(pakai),
        tagihan,
        denda,
        total,
      };
    });

    return {
      ok: true,
      status: "HAS_BILL",
      noPelanggan: check.value,
      nama: maskEnabled ? maskText(rawNama) : rawNama || "-",
      alamat: maskEnabled ? maskText(rawAlamat) : rawAlamat || "-",
      golongan: golongan || undefined,
      totalTagihan: totalAll,
      totalLembar: allItems.length,
      items: allItems.slice(0, maxRows),
      message: `Ditemukan ${allItems.length} lembar tagihan aktif.`,
    };
  } catch (err) {
    console.warn("[billing] lookup failed:", err instanceof Error ? err.name : "error");
    return {
      ok: false,
      status: "ERROR",
      noPelanggan: check.value,
      totalTagihan: 0,
      totalLembar: 0,
      items: [],
      message: "Layanan cek tagihan sedang mengalami gangguan. Silakan coba beberapa saat lagi.",
    };
  }
}

/**
 * Apakah nomor pelanggan terdaftar di API tagihan. "TIDAK_PASTI" bila API belum diatur, bermasalah,
 * atau melewati batas tunggu; pemanggil harus meloloskan supaya aduan tidak tertahan.
 */
export async function cekNoPelangganTerdaftar(
  noPelanggan: string,
  batasMs = 4_000
): Promise<"TERDAFTAR" | "TIDAK_TERDAFTAR" | "TIDAK_PASTI"> {
  const hasil = await Promise.race([
    lookupCustomerBilling(noPelanggan).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), batasMs)),
  ]);
  if (!hasil) return "TIDAK_PASTI";
  if (hasil.status === "HAS_BILL" || hasil.status === "NO_BILL") return "TERDAFTAR";
  return hasil.status === "CUSTOMER_NOT_FOUND" ? "TIDAK_TERDAFTAR" : "TIDAK_PASTI";
}

const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** "202607" → "Juli 2026" (seperti Apps Script); bentuk lain ditampilkan apa adanya. */
function formatPeriode(periode: string): string {
  const t = String(periode || "").replace(/[^0-9]/g, "");
  if (t.length !== 6) return periode || "-";
  const bulan = Number(t.slice(4, 6));
  return bulan >= 1 && bulan <= 12 ? `${NAMA_BULAN[bulan - 1]} ${t.slice(0, 4)}` : periode;
}

export function formatBillingWhatsAppReply(res: BillingLookupResult): string {
  const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

  if (res.status === "NO_BILL") {
    return [
      `*INFORMASI TAGIHAN AIR*`,
      `No Pelanggan: *${res.noPelanggan}*`,
      res.nama ? `Nama: ${res.nama}` : null,
      ``,
      `Tidak ada tagihan aktif (LUNAS). Terima kasih telah membayar tepat waktu.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (res.status !== "HAS_BILL") {
    return res.message;
  }

  const lines = [
    `*RINCIAN TAGIHAN AIR PERUMDAM TIARA*`,
    `No Pelanggan: *${res.noPelanggan}*`,
    `Nama: ${res.nama || "-"}`,
    res.alamat && res.alamat !== "-" ? `Alamat: ${res.alamat}` : null,
    `Jumlah Tagihan: *${res.totalLembar} bulan*`,
    ``,
  ].filter((x) => x !== null) as string[];

  for (const item of res.items) {
    lines.push(
      `• *${formatPeriode(item.periode)}* | Meter: ${item.meterLalu}→${item.meterKini} (${item.pemakaian} m³) | *${rp(item.total)}*`
    );
  }
  if (res.totalLembar > res.items.length) {
    lines.push(`...dan ${res.totalLembar - res.items.length} periode lainnya.`);
  }
  lines.push(``, `*Total Tagihan: ${rp(res.totalTagihan)}*`);
  lines.push(``, `Mohon segera melakukan pembayaran tagihan tersebut. Terima kasih.`);
  lines.push(``);
  lines.push(`_Ketik nomor pelanggan lain untuk cek ulang, atau ketik *menu* untuk kembali._`);
  return lines.join("\n");
}
