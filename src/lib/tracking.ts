import crypto from "node:crypto";
import { getRequiredJwtSecret } from "@/lib/crypto";

/** Kode pendek pada link pantau, agar link tidak bisa ditebak hanya dari ID aduan. */
export function trackingKey(aduanId: string): string {
  return crypto.createHmac("sha256", getRequiredJwtSecret()).update(`lacak:${aduanId}`).digest("hex").slice(0, 16);
}

export function isValidTrackingKey(aduanId: string, key: string): boolean {
  let expected: string;
  try {
    expected = trackingKey(aduanId);
  } catch {
    return false;
  }
  const got = String(key || "").trim().toLowerCase();
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

/** Link pantau progres untuk pelanggan; kosong bila alamat aplikasi belum diatur. */
export function buildTrackingUrl(aduanId: string): string {
  const vercelHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  const base = (process.env.NEXT_PUBLIC_APP_URL || (vercelHost ? `https://${vercelHost}` : ""))
    .trim()
    .replace(/\/+$/, "");
  if (!base) return "";
  try {
    return `${base}/lacak/${encodeURIComponent(aduanId)}?k=${trackingKey(aduanId)}`;
  } catch {
    return "";
  }
}
