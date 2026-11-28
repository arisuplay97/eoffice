import { prisma } from "@/lib/prisma";

/**
 * PostgreSQL-backed Rate Limiter & Webhook Deduplication
 * Mendukung rate limit Mobile API (3/phone/6h, 60/h global, 300/h fail lookup),
 * WhatsApp Bot anti-spam (10/min, 15/day silent drop), dan dedup webhook 10 menit.
 */

export async function checkRateLimit(key: string, limit: number): Promise<{
  allowed: boolean;
  current: number;
  remaining: number;
}> {
  if (limit <= 0) return { allowed: true, current: 0, remaining: 999999 };
  try {
    const now = new Date();
    const row = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (!row || row.expiresAt <= now) {
      return { allowed: true, current: 0, remaining: limit };
    }
    const allowed = row.count < limit;
    return {
      allowed,
      current: row.count,
      remaining: Math.max(0, limit - row.count),
    };
  } catch (err) {
    console.warn("[rate-limit] check failed (fail-open):", err);
    return { allowed: true, current: 0, remaining: limit };
  }
}

export async function incrementRateLimit(
  key: string,
  ttlSeconds: number,
  limit?: number
): Promise<{ allowed: boolean; count: number }> {
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const existing = await prisma.rateLimitBucket.findUnique({ where: { key } });

    let nextCount = 1;
    if (!existing || existing.expiresAt <= now) {
      await prisma.rateLimitBucket.upsert({
        where: { key },
        update: { count: 1, expiresAt },
        create: { key, count: 1, expiresAt },
      });
    } else {
      const updated = await prisma.rateLimitBucket.update({
        where: { key },
        data: { count: { increment: 1 } },
      });
      nextCount = updated.count;
    }

    const allowed = limit === undefined ? true : nextCount <= limit;
    return { allowed, count: nextCount };
  } catch (err) {
    console.warn("[rate-limit] increment failed (fail-open):", err);
    return { allowed: true, count: 1 };
  }
}

/**
 * Webhook Deduplication — returns true if key was ALREADY seen within ttlSeconds
 */
export async function checkAndMarkDedup(key: string, ttlSeconds = 600): Promise<boolean> {
  try {
    const now = new Date();
    const existing = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (existing && existing.expiresAt > now) {
      return true; // Duplicate
    }
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    await prisma.rateLimitBucket.upsert({
      where: { key },
      update: { count: 1, expiresAt },
      create: { key, count: 1, expiresAt },
    });
    return false;
  } catch (err) {
    console.warn("[rate-limit] dedup failed (fail-open):", err);
    return false;
  }
}

export async function isBlockedKey(key: string): Promise<boolean> {
  try {
    const row = await prisma.rateLimitBucket.findUnique({ where: { key } });
    return !!(row && row.expiresAt > new Date());
  } catch {
    return false;
  }
}

export async function setBlockKey(key: string, ttlSeconds: number): Promise<void> {
  try {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await prisma.rateLimitBucket.upsert({
      where: { key },
      update: { count: 1, expiresAt },
      create: { key, count: 1, expiresAt },
    });
  } catch (err) {
    console.warn("[rate-limit] setBlockKey failed:", err);
  }
}
