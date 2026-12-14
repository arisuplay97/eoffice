import { normalizeNoPelanggan } from "@/lib/phone";
import { getAllRuntimeSettings, upsertRuntimeSetting } from "@/lib/settings";
import { decryptSecret, encryptSecret } from "@/lib/crypto";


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
  const baseUrl = String(rt.BILLING_API_BASE_URL || process.env.BILLING_API_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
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
    await upsertRuntimeSetting("BILLING_API_BASE_URL", input.baseUrl.trim().replace(/\/+$/, ""), "Alamat dasar API tagihan");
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
}

function maskText(text?: string | null): string {
  const s = String(text || "").trim();
  if (!s || s === "-") return "-";
  return s
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2) return word[0] + "*";
      return word.slice(0, 2) + "*".repeat(Math.min(5, word.length - 2));
    })
    .join(" ");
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

    const rowsRaw =
      (Array.isArray(json)
        ? json
        : json?.tagihan ?? json?.data ?? json?.result ?? json?.items ?? json?.rows) ?? [];
    const list = Array.isArray(rowsRaw) ? (rowsRaw as Record<string, unknown>[]) : [];

    const customerObj = (json?.pelanggan ?? list[0] ?? {}) as Record<string, unknown>;
    const rawNama = String(customerObj.nama ?? customerObj.NAMA ?? customerObj.nm_pelanggan ?? "").trim();
    const rawAlamat = String(customerObj.alamat ?? customerObj.ALAMAT ?? "").trim();
    const golongan = String(customerObj.golongan ?? customerObj.tarif ?? "").trim();

    if (list.length === 0) {
      // Distinguish NO_BILL vs CUSTOMER_NOT_FOUND via cekPelanggan
      const cekUrl = `${baseUrl}/cekPelanggan?token=${encodeURIComponent(token)}&nosamw=${encodeURIComponent(check.value)}`;
      const cekRes = await fetch(cekUrl, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
      const cekJson = cekRes ? safeParseJson(await cekRes.text()) : null;
      const foundNama = String(
        (cekJson?.data as Record<string, unknown> | undefined)?.nama ??
          cekJson?.nama ??
          rawNama ??
          ""
      ).trim();

      if (foundNama) {
        return {
          ok: true,
          status: "NO_BILL",
          noPelanggan: check.value,
          nama: maskEnabled ? maskText(foundNama) : foundNama,
          alamat: maskEnabled ? maskText(rawAlamat) : rawAlamat,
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
      };
    }

    let totalAll = 0;
    const allItems: BillingPeriodItem[] = list.map((r) => {
      const tagihan = Number(r.tagihan ?? r.harga_air ?? r.rp_air ?? 0) || 0;
      const denda = Number(r.denda ?? r.rp_denda ?? 0) || 0;
      const total = Number(r.total ?? r.total_tagihan ?? tagihan + denda) || tagihan + denda;
      totalAll += total;
      const mLalu = Number(r.meter_lalu ?? r.stan_lalu ?? r.angka_lalu ?? 0) || 0;
      const mKini = Number(r.meter_kini ?? r.stan_kini ?? r.angka_kini ?? 0) || 0;
      return {
        periode: String(r.periode ?? r.bulan ?? r.bln_rek ?? "-"),
        meterLalu: mLalu,
        meterKini: mKini,
        pemakaian: Number(r.pakai ?? r.pemakaian ?? Math.max(0, mKini - mLalu)) || 0,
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
      `• *${item.periode}* | Meter: ${item.meterLalu}→${item.meterKini} (${item.pemakaian} m³) | *${rp(item.total)}*`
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
