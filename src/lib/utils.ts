import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "-";
  const date = typeof d === "string" ? new Date(d) : d;
  const opts: Intl.DateTimeFormatOptions = withTime
    ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("id-ID", opts).format(date);
}

/** No HP untuk tampilan: kode akun Instagram/Facebook (ig:…/fb:…) tidak ditampilkan. */
export function displayNoHp(noHp: string | null | undefined): string {
  const v = String(noHp || "").trim();
  return !v || /^(fb|ig):/i.test(v) ? "-" : v;
}

export function formatDateTime(d: Date | string | null | undefined) {
  return formatDate(d, true);
}

export function formatRelative(d: Date | string | null | undefined) {
  if (!d) return "-";
  const date = typeof d === "string" ? new Date(d) : d;
  const diff = Date.now() - date.getTime();
  const abs = Math.abs(diff);
  const m = Math.floor(abs / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const day = Math.floor(h / 24);
  if (day < 30) return `${day} hari lalu`;
  return formatDate(date);
}

export function humanBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabelID(idx: number) {
  return [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ][idx];
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

/**
 * Format tiket aduan SIAGA TIARA:
 * [KODE_CABANG][4 digit acak alfanumerik]
 * Contoh: BKU123C, PRY7K2A, KPG4N8M
 */
export function generateAduanId(kodeCabang: string): string {
  // Alphabet bebas ambigu (tanpa 0/O/1/I) sesuai SIAGA TIARA V10.9.55+
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let randomPart = "";
  for (let i = 0; i < 4; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const cleanKode = (kodeCabang || "PRY").toUpperCase().trim().replace(/[^A-Z]/g, "") || "PRY";
  return `${cleanKode}${randomPart}`;
}

/** Penanda di akhir pesan admin yang ditolak kanal (Meta/WhatsApp), diikuti alasannya. */
export const CHAT_GAGAL_MARKER = "\n\n⚠ Gagal terkirim: ";

/** Memisahkan isi pesan dari alasan gagal kirim (null bila pesan terkirim). */
export function splitChatGagal(message: string): { text: string; gagal: string | null } {
  const i = message.lastIndexOf(CHAT_GAGAL_MARKER);
  if (i < 0) return { text: message, gagal: null };
  return { text: message.slice(0, i), gagal: message.slice(i + CHAT_GAGAL_MARKER.length).trim() };
}
