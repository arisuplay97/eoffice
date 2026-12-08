/** IP klien untuk kunci rate limit. Hanya dipakai sebagai pembeda, bukan untuk otorisasi. */
export function getClientIp(req: { headers: Headers }): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
  return ip.replace(/[^0-9a-fA-F.:]/g, "").slice(0, 45) || "unknown";
}
