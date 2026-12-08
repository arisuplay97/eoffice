import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, canManageSettings, revokeUserSessions } from "@/lib/auth";
import {
  DEFAULT_RUNTIME_SETTINGS,
  getAllRuntimeSettings,
  upsertRuntimeSetting,
} from "@/lib/settings";
import { normalizePhone, phoneLookupVariants } from "@/lib/phone";
import { isKiriminConfigured } from "@/lib/kirimin";
import { isFcmConfigured } from "@/lib/fcm";
import {
  encryptSecret,
  hashPasswordOrPin,
  hashTokenSha256,
  isSensitiveSettingKey,
  stripSensitiveSettings,
} from "@/lib/crypto";
import { getMetaConfig } from "@/lib/meta-omnichannel";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = canManageSettings(user.role);
    if (!isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Pengaturan sistem & API khusus Administrator Pusat." },
        { status: 403 }
      );
    }

    const [runtimeMap, dbSettings, users, announcements, branches, petugas, metaCfg] = await Promise.all([
      getAllRuntimeSettings(),
      prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
      isAdmin
        ? prisma.user.findMany({
            include: { cabang: true },
            orderBy: { username: "asc" },
          })
        : Promise.resolve([]),
      prisma.pengumumanLayanan.findMany({
        orderBy: { createdAt: "desc" },
        include: { cabang: true },
      }),
      prisma.cabang.findMany({
        orderBy: { kode: "asc" },
      }),
      prisma.petugas.findMany({
        where: !user.canSeeAll && user.cabangId ? { cabangId: user.cabangId } : {},
        include: { cabang: true },
        orderBy: [{ cabang: { kode: "asc" } }, { nama: "asc" }],
      }),
      getMetaConfig(),
    ]);

    // STRICT SECURITY: never expose encrypted tokens, secrets, or hashes in GET /api/settings
    const safeDbSettings = dbSettings.filter((s) => !isSensitiveSettingKey(s.key));
    const safeRuntimeMap = stripSensitiveSettings(runtimeMap);

    const sanitizedUsers = users.map((u) => ({
      id: u.id,
      username: u.username,
      nama: u.nama,
      role: u.role,
      cabangId: u.cabangId,
      cabangNama: u.cabang?.nama || "Pusat",
      aktif: u.aktif,
      pin: u.pin ? "Terenkripsi (bcrypt)" : "-",
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toLocaleString("id-ID") : "-",
    }));

    return NextResponse.json({
      ok: true,
      settings: safeDbSettings,
      runtimeSettings: safeRuntimeMap,
      defaults: DEFAULT_RUNTIME_SETTINGS,
      integrations: {
        whatsappBotConfigured: isKiriminConfigured(),
        fcmPushConfigured: isFcmConfigured(),
        billingConfigured: Boolean(process.env.BILLING_API_TOKEN),
        facebookConfigured: metaCfg.facebookConfigured,
        instagramConfigured: metaCfg.instagramConfigured,
      },
      users: sanitizedUsers,
      announcements,
      branches,
      petugas,
    });
  } catch (err: unknown) {
    console.error("[api/settings] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memuat pengaturan." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user || !canManageSettings(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Hanya Administrator Pusat yang berhak mengubah pengaturan." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "update_setting") {
      const key = String(body.key || "").trim();
      const rawValue = String(body.value ?? "").trim();
      if (!key) {
        return NextResponse.json({ ok: false, error: "Key pengaturan wajib diisi." }, { status: 400 });
      }
      const valueToStore = isSensitiveSettingKey(key)
        ? key.endsWith("_HASH")
          ? hashTokenSha256(rawValue)
          : encryptSecret(rawValue)
        : rawValue;
      await upsertRuntimeSetting(key, valueToStore);
      return NextResponse.json({ ok: true, message: `Pengaturan ${key} berhasil diperbarui.` });
    }

    if (action === "update_settings" && body.settings && typeof body.settings === "object") {
      const entries = Object.entries(body.settings as Record<string, unknown>);
      for (const [k, v] of entries) {
        if (!k || isSensitiveSettingKey(k)) continue; // Protect secrets from accidental overwrite
        await upsertRuntimeSetting(k, String(v ?? "").trim());
      }
      return NextResponse.json({ ok: true, message: "Pengaturan sistem berhasil disimpan." });
    }

    if (action === "reset_pin") {
      const userId = String(body.userId || "");
      const newPin = String(body.newPin || "").trim();
      if (!/^\d{4,12}$/.test(newPin)) {
        return NextResponse.json({ ok: false, error: "PIN baru harus berupa 4–12 digit angka." }, { status: 400 });
      }
      // Hash PIN with bcrypt cost 12 — never store plaintext PIN!
      const hashedPin = await hashPasswordOrPin(newPin);
      await prisma.user.update({ where: { id: userId }, data: { pin: hashedPin } });
      await revokeUserSessions(userId);
      return NextResponse.json({ ok: true, message: "PIN akun berhasil diubah & di-hash dengan bcrypt." });
    }

    if (action === "toggle_user") {
      const userId = String(body.userId || "");
      const target = await prisma.user.findUnique({ where: { id: userId } });
      if (target && target.username === "admin" && !body.aktif) {
        return NextResponse.json({ ok: false, error: "Akun Admin Pusat utama tidak dapat dinonaktifkan." }, { status: 400 });
      }
      await prisma.user.update({ where: { id: userId }, data: { aktif: Boolean(body.aktif) } });
      if (!body.aktif) await revokeUserSessions(userId);
      return NextResponse.json({ ok: true, message: "Status akun berhasil diperbarui." });
    }

    // PENGUMUMAN LAYANAN (accepts both mulai/selesai AND waktuMulai/waktuSelesai!)
    if (action === "create_announcement") {
      const judul = String(body.judul || "").trim();
      const isi = String(body.isi || "").trim();
      const rawMulai = body.mulai || body.waktuMulai;
      const rawSelesai = body.selesai || body.waktuSelesai;

      if (!judul || !isi) {
        return NextResponse.json({ ok: false, error: "Judul dan isi pengumuman wajib diisi." }, { status: 400 });
      }
      const mulai = rawMulai ? new Date(String(rawMulai)) : new Date();
      const selesai = rawSelesai ? new Date(String(rawSelesai)) : new Date(Date.now() + 24 * 3600 * 1000);
      if (isNaN(mulai.getTime()) || isNaN(selesai.getTime())) {
        return NextResponse.json({ ok: false, error: "Format tanggal mulai/selesai tidak valid." }, { status: 400 });
      }

      const created = await prisma.pengumumanLayanan.create({
        data: {
          judul,
          isi,
          status: "AKTIF",
          mulai,
          selesai,
          cabangId: body.cabangId ? String(body.cabangId) : null,
          wilayahTerdampak: body.wilayahTerdampak ? String(body.wilayahTerdampak).trim() : null,
          jenisDicegah: body.jenisDicegah ? String(body.jenisDicegah).trim() : null,
          cegahAduan: Boolean(body.cegahAduan),
        },
        include: { cabang: true },
      });
      return NextResponse.json({ ok: true, announcement: created, message: "Pengumuman berhasil diterbitkan." });
    }

    if (action === "toggle_announcement") {
      const id = String(body.announcementId || body.id || "");
      const status = String(body.status || "NONAKTIF").toUpperCase();
      await prisma.pengumumanLayanan.update({ where: { id }, data: { status } });
      return NextResponse.json({ ok: true, message: `Status pengumuman diubah menjadi ${status}.` });
    }

    if (action === "delete_announcement") {
      const id = String(body.announcementId || body.id || "");
      await prisma.pengumumanLayanan.delete({ where: { id } });
      return NextResponse.json({ ok: true, message: "Pengumuman berhasil dihapus." });
    }

    // PETUGAS WHATSAPP MANAGEMENT
    if (action === "create_petugas") {
      const nama = String(body.nama || "").trim();
      const noHpRaw = String(body.noHp || "").trim();
      const cabangId = String(body.cabangId || "").trim();
      if (!nama || !noHpRaw || !cabangId) {
        return NextResponse.json(
          { ok: false, error: "Nama, No WhatsApp, dan Cabang penugasan wajib diisi." },
          { status: 400 }
        );
      }

      const v = phoneLookupVariants(noHpRaw);
      const cleanPhone = normalizePhone(noHpRaw) || noHpRaw.replace(/[^0-9]/g, "");

      const existing = await prisma.petugas.findFirst({
        where: {
          OR: [{ noHp: v.normalized }, { noHp: v.localZero }, { noHp: cleanPhone }],
        },
      });
      if (existing) {
        return NextResponse.json(
          { ok: false, error: `Nomor WhatsApp ${cleanPhone} sudah terdaftar atas nama ${existing.nama}.` },
          { status: 400 }
        );
      }

      const created = await prisma.petugas.create({
        data: {
          nama,
          noHp: cleanPhone,
          role: String(body.role || "Teknisi Lapangan").trim(),
          cabangId,
          notifAduanBaru: body.notifAduanBaru !== undefined ? Boolean(body.notifAduanBaru) : true,
          notifDarurat: body.notifDarurat !== undefined ? Boolean(body.notifDarurat) : true,
          aktif: true,
        },
        include: { cabang: true },
      });

      return NextResponse.json({
        ok: true,
        message: `Akun petugas ${created.nama} berhasil didaftarkan untuk WhatsApp.`,
        petugas: created,
      });
    }

    if (action === "update_petugas") {
      const petugasId = String(body.petugasId || "");
      if (!petugasId) {
        return NextResponse.json({ ok: false, error: "ID Petugas tidak valid." }, { status: 400 });
      }
      const dataToUpdate: Record<string, unknown> = {};
      if (body.nama) dataToUpdate.nama = String(body.nama).trim();
      if (body.noHp) dataToUpdate.noHp = normalizePhone(String(body.noHp)) || String(body.noHp).replace(/[^0-9]/g, "");
      if (body.role) dataToUpdate.role = String(body.role).trim();
      if (body.cabangId) dataToUpdate.cabangId = String(body.cabangId);
      if (body.notifAduanBaru !== undefined) dataToUpdate.notifAduanBaru = Boolean(body.notifAduanBaru);
      if (body.notifDarurat !== undefined) dataToUpdate.notifDarurat = Boolean(body.notifDarurat);
      if (body.aktif !== undefined) dataToUpdate.aktif = Boolean(body.aktif);

      const updated = await prisma.petugas.update({
        where: { id: petugasId },
        data: dataToUpdate,
        include: { cabang: true },
      });

      return NextResponse.json({
        ok: true,
        message: `Data petugas ${updated.nama} berhasil diperbarui.`,
        petugas: updated,
      });
    }

    if (action === "toggle_petugas") {
      const petugasId = String(body.petugasId || "");
      const updated = await prisma.petugas.update({
        where: { id: petugasId },
        data: { aktif: Boolean(body.aktif) },
      });
      return NextResponse.json({
        ok: true,
        message: `Status WhatsApp petugas ${updated.nama} diubah ke ${updated.aktif ? "Aktif" : "Nonaktif"}.`,
      });
    }

    if (action === "delete_petugas") {
      const petugasId = String(body.petugasId || "");
      const target = await prisma.petugas.findUnique({ where: { id: petugasId } });
      if (!target) {
        return NextResponse.json({ ok: false, error: "Petugas tidak ditemukan." }, { status: 404 });
      }
      await prisma.petugas.delete({ where: { id: petugasId } });
      return NextResponse.json({ ok: true, message: `Akun petugas ${target.nama} berhasil dihapus.` });
    }

    return NextResponse.json({ ok: false, error: "Aksi tidak dikenali." }, { status: 400 });
  } catch (err: unknown) {
    console.error("[api/settings] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses pengaturan." },
      { status: 500 }
    );
  }
}
