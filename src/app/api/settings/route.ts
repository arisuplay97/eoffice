import { NextResponse, type NextRequest } from "next/server";
import { getBillingConfig } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { getSession, canManageSettings, isSuperRole, HUBLANG_ROLE, revokeUserSessions } from "@/lib/auth";
import { Role } from "@prisma/client";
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

/** Kunci yang hanya boleh diubah Admin Pusat (integrasi, AI, Medsos Center). */
const SUPER_ONLY_KEY = /^(MEDSOS_|META_|AI_|GEMINI|FACEBOOK|INSTAGRAM|KIRIMIN|FCM_|BILLING|CHAT_HAPUS_|FOTO_TIKET_HAPUS_)/i;
const ROLE_AKUN_BARU: Role[] = [Role.ADMIN_CABANG, HUBLANG_ROLE, Role.DIREKSI, Role.ADMIN_PUSAT];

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
            where: isSuperRole(user.role) ? {} : { role: Role.ADMIN_CABANG },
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
        billingConfigured: await getBillingConfig().then((c) => Boolean(c.token && c.baseUrl)),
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
    const isSuper = isSuperRole(user.role);
    const DENIED_SUPER = NextResponse.json(
      { ok: false, error: "Hanya Administrator Pusat yang berhak melakukan ini." },
      { status: 403 }
    );

    // Hublang hanya boleh mengelola akun cabang; akun pusat/direksi khusus Admin Pusat.
    if (["reset_pin", "rename_user", "toggle_user"].includes(action) && !isSuper) {
      const target = await prisma.user.findUnique({
        where: { id: String(body.userId || "") },
        select: { role: true },
      });
      if (!target || target.role !== Role.ADMIN_CABANG) return DENIED_SUPER;
    }

    if (action === "create_user") {
      if (!isSuper) return DENIED_SUPER;
      const username = String(body.username || "").trim().toLowerCase();
      const nama = String(body.nama || "").trim().slice(0, 80);
      const role = String(body.role || "") as Role;
      const cabangId = String(body.cabangId || "");
      const pin = String(body.pin || "").trim();
      if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
        return NextResponse.json(
          { ok: false, error: "Username 3–30 karakter: huruf kecil, angka, titik, atau garis bawah." },
          { status: 400 }
        );
      }
      if (nama.length < 3) {
        return NextResponse.json({ ok: false, error: "Nama akun minimal 3 karakter." }, { status: 400 });
      }
      if (!ROLE_AKUN_BARU.includes(role)) {
        return NextResponse.json({ ok: false, error: "Peran akun tidak valid." }, { status: 400 });
      }
      if (pin.length < 6 || pin.length > 32) {
        return NextResponse.json(
          { ok: false, error: "Kata sandi harus 6–32 karakter (boleh huruf, angka, atau campuran)." },
          { status: 400 }
        );
      }
      if (role === Role.ADMIN_CABANG) {
        const cabang = cabangId ? await prisma.cabang.findUnique({ where: { id: cabangId } }) : null;
        if (!cabang) {
          return NextResponse.json({ ok: false, error: "Pilih cabang untuk akun Staf Cabang." }, { status: 400 });
        }
      }
      const ada = await prisma.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
      if (ada) {
        return NextResponse.json({ ok: false, error: `Username ${username} sudah dipakai.` }, { status: 400 });
      }
      const hash = await hashPasswordOrPin(pin);
      await prisma.user.create({
        data: {
          username,
          nama,
          role,
          cabangId: role === Role.ADMIN_CABANG ? cabangId : null,
          password: hash,
          pin: hash,
          aktif: true,
        },
      });
      return NextResponse.json({ ok: true, message: `Akun ${username} berhasil dibuat.` });
    }

    if (action === "update_setting") {
      const key = String(body.key || "").trim();
      const rawValue = String(body.value ?? "").trim();
      if (!key) {
        return NextResponse.json({ ok: false, error: "Key pengaturan wajib diisi." }, { status: 400 });
      }
      if (!isSuper && (isSensitiveSettingKey(key) || SUPER_ONLY_KEY.test(key))) return DENIED_SUPER;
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
        if (!isSuper && SUPER_ONLY_KEY.test(k)) continue;
        await upsertRuntimeSetting(k, String(v ?? "").trim());
      }
      return NextResponse.json({ ok: true, message: "Pengaturan sistem berhasil disimpan." });
    }

    if (action === "reset_pin") {
      const userId = String(body.userId || "");
      const newPin = String(body.newPin || "").trim();
      if (newPin.length < 6 || newPin.length > 32) {
        return NextResponse.json(
          { ok: false, error: "Kata sandi harus 6–32 karakter (boleh huruf, angka, atau campuran)." },
          { status: 400 }
        );
      }
      // Hash the account password with bcrypt cost 12 — never store plaintext!
      const hashedPin = await hashPasswordOrPin(newPin);
      await prisma.user.update({
        where: { id: userId },
        data: { pin: hashedPin, password: hashedPin },
      });
      await revokeUserSessions(userId);
      return NextResponse.json({
        ok: true,
        message: "Kata sandi akun berhasil diubah. Kata sandi lama tidak berlaku lagi.",
      });
    }

    if (action === "rename_user") {
      const userId = String(body.userId || "");
      const nama = String(body.nama || "").trim().slice(0, 80);
      if (!userId || nama.length < 3) {
        return NextResponse.json({ ok: false, error: "Nama akun minimal 3 karakter." }, { status: 400 });
      }
      await prisma.user.update({ where: { id: userId }, data: { nama } });
      return NextResponse.json({ ok: true, message: `Nama akun diubah menjadi ${nama}.` });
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
      if (body.noHp) {
        const v = phoneLookupVariants(String(body.noHp));
        const cleanPhone = normalizePhone(String(body.noHp)) || String(body.noHp).replace(/[^0-9]/g, "");
        if (cleanPhone.length < 9) {
          return NextResponse.json({ ok: false, error: "Nomor WhatsApp tidak valid." }, { status: 400 });
        }
        const dipakai = await prisma.petugas.findFirst({
          where: {
            id: { not: petugasId },
            OR: [{ noHp: v.normalized }, { noHp: v.localZero }, { noHp: cleanPhone }],
          },
        });
        if (dipakai) {
          return NextResponse.json(
            { ok: false, error: `Nomor WhatsApp ${cleanPhone} sudah terdaftar atas nama ${dipakai.nama}.` },
            { status: 400 }
          );
        }
        dataToUpdate.noHp = cleanPhone;
      }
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
