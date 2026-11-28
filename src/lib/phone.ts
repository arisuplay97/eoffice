/**
 * Utilitas normalisasi nomor telepon, nomor pelanggan, dan format waktu WITA
 * Diporting dari SIAGA TIARA Apps Script V12.13 (09_WhatsApp_Webhook_Kirimin_Tracking.gs & 12_Mobile_API.gs)
 */

const PLACEHOLDER_NOPEL = new Set([
  "",
  "-",
  "--",
  "tidak tahu",
  "belum tahu",
  "ga tahu",
  "gak tahu",
  "tidak ada",
  "belum ada",
  "lupa",
  "none",
  "null",
  "na",
  "n/a",
]);

export function normalizePhone(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = String(raw).trim();
  if (!s) return "";
  // Strip WhatsApp JID suffixes
  s = s.replace(/@(c\.us|s\.whatsapp\.net|g\.us|lid)$/i, "");
  // Keep digits only
  s = s.replace(/[^0-9]/g, "");
  if (!s) return "";
  if (s.startsWith("0")) {
    s = "62" + s.slice(1);
  } else if (s.startsWith("8")) {
    s = "62" + s;
  } else if (s.startsWith("620")) {
    s = "62" + s.slice(3);
  }
  return s;
}

export function isValidIndonesianMobile(phone: string): boolean {
  const norm = normalizePhone(phone);
  return /^628[0-9]{8,11}$/.test(norm);
}

/**
 * Mengembalikan variasi format nomor HP untuk query fleksibel di PostgreSQL
 * (628xxx, 08xxx, +628xxx, serta 8 digit terakhir)
 */
export function phoneLookupVariants(raw: string): {
  normalized: string;
  localZero: string;
  plus62: string;
  last8: string;
} {
  const normalized = normalizePhone(raw);
  const localZero = normalized.startsWith("62") ? "0" + normalized.slice(2) : normalized;
  const plus62 = normalized ? `+${normalized}` : "";
  const last8 = normalized.length >= 8 ? normalized.slice(-8) : normalized;
  return { normalized, localZero, plus62, last8 };
}

/**
 * Normalisasi No Pelanggan (mempertahankan leading zero, 5-20 digit sesuai V11.10/V12.13)
 */
export function normalizeNoPelanggan(
  raw: unknown,
  opts?: { allowBlank?: boolean; minLen?: number; maxLen?: number }
): { valid: boolean; value: string; error?: string } {
  const minLen = opts?.minLen ?? 5;
  const maxLen = opts?.maxLen ?? 20;
  const text = String(raw ?? "").trim();

  if (!text || PLACEHOLDER_NOPEL.has(text.toLowerCase())) {
    if (opts?.allowBlank) return { valid: true, value: "-" };
    return { valid: false, value: "", error: "Nomor pelanggan wajib diisi dengan angka yang valid." };
  }

  if (!/^[0-9\s\-./]+$/.test(text)) {
    return { valid: false, value: "", error: "Nomor pelanggan hanya boleh berisi angka." };
  }

  const digits = text.replace(/[^0-9]/g, "");
  if (digits.length < minLen || digits.length > maxLen) {
    return {
      valid: false,
      value: "",
      error: `Nomor pelanggan harus terdiri dari ${minLen} sampai ${maxLen} digit.`,
    };
  }

  return { valid: true, value: digits };
}

/**
 * Format tanggal persis format GAS Mobile API & WA: "dd/MM/yyyy HH:mm" (Asia/Makassar / WITA)
 */
export function formatWitaDateTime(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "-";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return "-";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

export function getWitaClockParts(now = new Date(), timeZone = "Asia/Makassar"): {
  isoDay: number; // 1 = Mon .. 7 = Sun
  hours: number;
  minutes: number;
  totalMinutes: number;
  dateKey: string; // YYYY-MM-DD
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const isoDay = weekdayMap[get("weekday")] ?? 1;
  const hours = Number(get("hour")) % 24;
  const minutes = Number(get("minute")) || 0;
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
  return { isoDay, hours, minutes, totalMinutes: hours * 60 + minutes, dateKey };
}
