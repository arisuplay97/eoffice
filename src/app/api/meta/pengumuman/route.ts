import { NextResponse } from "next/server";
import { getSession, isSuperRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashTokenSha256 } from "@/lib/crypto";
import { getMetaConfig, sendMetaMessage } from "@/lib/meta-omnichannel";
import {
  announcementText, DM_WINDOW_MS, hasArea, recipients, releaseAnnouncement, reserveAnnouncement,
} from "@/lib/meta-announcements";

export const maxDuration = 60;

function error(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const user = await getSession();
  if (!user || !isSuperRole(user.role)) return error("Khusus Admin Pusat dan Super Admin.", 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !["preview", "send"].includes(body.action) ||
      !["area", "all"].includes(body.scope) || !["repair", "original"].includes(body.template)) {
    return error("Pilih pengumuman, penerima, dan format pesan.");
  }
  const { scope, id } = body;
  try {
    const p = await prisma.pengumumanLayanan.findUnique({
      where: { id }, include: { cabang: { select: { wilayah: true } } },
    });
    if (!p || p.status !== "AKTIF" || +p.mulai > Date.now() || +p.selesai <= Date.now()) {
      return error("Pengumuman belum mulai, sudah berakhir, atau tidak aktif.");
    }
    if (scope === "area" && !hasArea(p)) return error("Pengumuman ini tidak memiliki cabang atau wilayah khusus.");
    const repair = body.template === "repair" ? String(body.repair || "").trim() : "";
    const finish = body.template === "repair" ? new Date(`${body.finish}:00+08:00`) : p.selesai;
    if (body.template === "repair" && (!repair || repair.length > 150 || !Number.isFinite(+finish) || +finish <= Date.now())) {
      return error("Isi jenis perbaikan dan perkiraan waktu selesai yang akan datang.");
    }
    const text = announcementText(p, repair, finish);
    if (text.length > 1000) return error("Pesan melebihi 1.000 karakter. Gunakan templat perbaikan yang lebih singkat.");
    const config = await getMetaConfig();
    const list = await recipients(p, scope, config);
    const revision = hashTokenSha256(JSON.stringify([
      user.id, id, p.updatedAt, scope, text, list.map(q => [q.id, q.phone]),
    ]));
    if (body.action === "preview") {
      const instagram = list.filter(q => q.channel === "INSTAGRAM").length;
      return NextResponse.json({
        ok: true, revision, text, instagram, facebook: list.length - instagram,
        instagramConfigured: config.instagramConfigured, facebookConfigured: config.facebookConfigured,
      });
    }
    if (body.revision !== revision || !list.length) {
      return error("Data pengumuman atau daftar penerima berubah. Periksa kembali sebelum mengirim.", 409);
    }

    let sent = 0, failed = 0, uncertain = 0, unlogged = 0;
    const stopAt = Date.now() + 38_000;
    for (let i = 0; i < list.length && Date.now() < stopAt; i += 5) {
      const batch = list.slice(i, i + 5);
      const active = await prisma.pengumumanLayanan.findFirst({
        where: { id, updatedAt: p.updatedAt, status: "AKTIF", selesai: { gt: new Date() } },
        select: { id: true },
      });
      if (!active) break;
      const current = await recipients(p, scope, config, batch.map(q => q.id));
      await Promise.all(current.map(async q => {
        if (!batch.some(prev => prev.id === q.id && prev.phone === q.phone)) return;
        const claim = await reserveAnnouncement(p, q.phone);
        if (!claim) return;
        const deadline = Math.min(+p.selesai, +q.windowExpiresAt!, +q.lastCustomerAt! + DM_WINDOW_MS);
        const result = await sendMetaMessage({
          channel: q.channel === "INSTAGRAM" ? "INSTAGRAM" : "FACEBOOK",
          recipientId: q.phone.slice(3), text, update: true, deadline,
        }).catch(() => ({ ok: false, uncertain: true, skipped: false }));
        if (result.uncertain) {
          uncertain++;
        } else if (!result.ok) {
          await releaseAnnouncement(claim.key);
          if (!result.skipped) failed++;
        } else {
          sent++;
          await prisma.crmMessage.create({
            data: { queueId: q.id, sender: "ADMIN", message: text },
          }).catch(() => { unlogged++; });
        }
      }));
    }
    return NextResponse.json({
      ok: true, sent, failed, uncertain, unlogged, skipped: list.length - sent - failed - uncertain,
    });
  } catch {
    return error("Permintaan tidak selesai. Periksa riwayat chat dan muat ulang daftar penerima.", 500);
  }
}
