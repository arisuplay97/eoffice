import type { Aduan, PengumumanLayanan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashTokenSha256 } from "@/lib/crypto";

export const DM_WINDOW_MS = 24 * 3600_000;
export type Audience = "area" | "all";

export function announcementText(
  p: PengumumanLayanan & { cabang: { wilayah: string } | null },
  repair: string,
  finish: Date
) {
  const area = areas(p).length ? p.wilayahTerdampak?.trim() : p.cabang?.wilayah;
  const location = area ? ` di wilayah ${area}` : "";
  const date = finish.toLocaleDateString("id-ID", {
    timeZone: "Asia/Makassar", day: "numeric", month: "long", year: "numeric",
  });
  const time = finish.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const work = repair.replace(/[.\s]+$/, "");
  return [
    "Yth. Bapak/Ibu Pelanggan PERUMDAM TIARA,",
    work
      ? `Saat ini kami sedang melakukan ${work.charAt(0).toLowerCase()}${work.slice(1)}${location}. Selama pekerjaan berlangsung, aliran air dapat terganggu. Pekerjaan diperkirakan selesai pada ${date} pukul ${time} WITA.`
      : `${p.judul.trim()}\n\n${p.isi.trim()}`,
    "Kami mohon maaf atas ketidaknyamanan ini. Terima kasih atas pengertian Bapak/Ibu.",
  ].join("\n\n");
}

function normalize(value: string) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function areas(p: PengumumanLayanan) {
  return (p.wilayahTerdampak || "").toLowerCase()
    .split(/[,;/\n]|\s+dan\s+/)
    .map(normalize)
    .filter((name) => name && !["*", "semua", "semua wilayah"].includes(name));
}

export function hasArea(p: PengumumanLayanan) {
  return Boolean(p.cabangId || areas(p).length);
}

function matches(p: PengumumanLayanan, ticket: Pick<Aduan, "cabangId" | "wilayah" | "desa">) {
  if (p.cabangId && p.cabangId !== ticket.cabangId) return false;
  const targets = areas(p);
  if (!targets.length) return Boolean(p.cabangId);
  const district = normalize(ticket.wilayah).replace(/^(kecamatan|kec\.?) /, "");
  const village = normalize(ticket.desa || "").replace(/^(desa|kelurahan|kel\.?) /, "");
  return targets.some((name) => {
    if (/^(desa|kelurahan|kel\.?) /.test(name)) return name.replace(/^\S+ /, "") === village;
    if (/^(kecamatan|kec\.?) /.test(name)) return name.replace(/^\S+ /, "") === district;
    return name === district || name === village;
  });
}

function deliveryKey(id: string, phone: string) {
  return `META_ANN_${id}_${hashTokenSha256(phone)}`;
}

// The unique key also serializes automatic replies and concurrent manual sends.
export async function reserveAnnouncement(p: PengumumanLayanan, phone: string, automatic = false) {
  const key = deliveryKey(p.id, phone);
  // Automatic menu reminders may repeat and can display when a manual reservation exists;
  // manual sends still require a fresh reservation.
  const automaticMarker = 2;
  const { count } = await prisma.rateLimitBucket.createMany({
    data: [{ key, count: automatic ? automaticMarker : 1, expiresAt: p.selesai }],
    skipDuplicates: true,
  });
  if (count) return { key, fresh: true };
  if (automatic) {
    const row = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (row?.count === automaticMarker) return { key, fresh: false };
  }
  return null;
}

export async function releaseAnnouncement(key: string) {
  await prisma.rateLimitBucket.deleteMany({ where: { key } });
}

export async function recipients(
  p: PengumumanLayanan,
  scope: Audience,
  config: { instagramConfigured: boolean; facebookConfigured: boolean },
  ids?: string[]
) {
  const now = new Date();
  const queues = await prisma.chatAdminQueue.findMany({
    where: {
      ...(ids && { id: { in: ids } }),
      ...(scope === "area" && { aduanId: { not: null } }),
      lastCustomerAt: { gt: new Date(+now - DM_WINDOW_MS), lte: now },
      windowExpiresAt: { gt: now },
      OR: [
        { channel: "INSTAGRAM", phone: { startsWith: "ig:" } },
        { channel: "FACEBOOK", phone: { startsWith: "fb:" } },
      ],
      // Also exclude automatic replies logged before per-announcement keys existed.
      messages: { none: {
        sender: "ADMIN", createdAt: { gte: p.createdAt },
        message: { contains: `INFO LAYANAN: ${p.judul}\n${p.isi}` },
      } },
    },
    select: { id: true, phone: true, channel: true, aduanId: true, lastCustomerAt: true, windowExpiresAt: true },
    orderBy: { id: "asc" },
  });
  if (!queues.length) return [];
  const [tickets, marked] = await Promise.all([
    scope === "area" ? prisma.aduan.findMany({
      where: { id: { in: queues.flatMap(q => q.aduanId ? [q.aduanId] : []) }, status: { not: "BATAL" } },
      select: { id: true, cabangId: true, wilayah: true, desa: true },
    }) : [],
    prisma.rateLimitBucket.findMany({
      where: { key: { in: queues.map(q => deliveryKey(p.id, q.phone)) } },
      select: { key: true },
    }),
  ]);
  const matching = new Set(tickets.filter(t => matches(p, t)).map(t => t.id));
  const blocked = new Set(marked.map(m => m.key));
  return queues.filter(q =>
    (scope === "all" || (q.aduanId && matching.has(q.aduanId))) &&
    (q.channel === "INSTAGRAM" ? config.instagramConfigured : config.facebookConfigured) &&
    /^(ig|fb):\d+$/.test(q.phone) && !blocked.has(deliveryKey(p.id, q.phone))
  );
}
