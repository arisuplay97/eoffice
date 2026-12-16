import { buildTrackingUrl } from "@/lib/tracking";
import {
  JenisGangguan,
  Prioritas,
  StatusAduan,
  SumberAduan,
  TipeDokumentasi,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  determineAutoPriority,
  extractCoordinatesFromText,
  findMatchingBlockingPengumuman,
  generateUniqueAduanId,
  getKategoriLayananByJenis,
  getUnitByJenisGangguan,
  isAdminRelatedJenis,
  normalizeAduanIdLookup,
  normalizeJenisGangguan,
  normalizeStatusInput,
  normalizeSumberAduan,
  normalizeTipeDokumentasi,
  resolveCabang,
  TIPE_DOKUMENTASI_LABELS,
} from "@/lib/aduan-rules";
import {
  formatWitaDateTime,
  normalizeNoPelanggan,
  normalizePhone,
  phoneLookupVariants,
} from "@/lib/phone";
import {
  checkBusinessHours,
  getRuntimeSettingBool,
  getSlaResponseHours,
} from "@/lib/settings";
import {
  isWithinWhatsApp24hWindow,
  sendKiriminImageButtons,
  sendKiriminReplyButtons,
  sendKiriminText,
} from "@/lib/kirimin";
import { notifyMobileAduanStatusChanged } from "@/lib/fcm";
import { JENIS_GANGGUAN_LABELS, PRIORITAS_LABELS, STATUS_LABELS } from "@/lib/constants";
import { calculateSlaInfo, isStatusResponded } from "@/lib/sla";
import { deleteStored, saveBase64Image, saveRemoteImage, saveUpload } from "@/lib/storage";
import { ALASAN_LABEL } from "@/lib/wa-shared";

/**
 * Unified Aduan Lifecycle Engine — SIAGA TIARA V12.13
 * Dipakai bersama oleh Dashboard Manual Input, WhatsApp Bot, Mobile App API, dan Aksi Petugas.
 */

const ACTIVE_STATUSES: StatusAduan[] = [
  StatusAduan.BARU,
  StatusAduan.DIRESPONS,
  StatusAduan.PROSES,
  StatusAduan.DALAM_PENGERJAAN,
  StatusAduan.KENDALA,
  StatusAduan.DITUNDA,
];

export class AduanDomainError extends Error {
  code: string;
  httpStatus: number;

  constructor(code: string, message: string, httpStatus = 400) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface CreateAduanInput {
  cabang?: string | null;
  cabangId?: string | null;
  wilayah?: string | null;
  desa?: string | null;
  noPelanggan?: string | null;
  namaPelanggan?: string | null;
  noHp?: string | null;
  jenisGangguan?: string | null;
  prioritas?: string | null;
  unit?: string | null;
  sumberAduan?: string | SumberAduan | null;
  keterangan?: string | null;
  lokasiDetail?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  linkMaps?: string | null;
  photoUrls?: string[];
  // Operational flags
  source:
    | "DASHBOARD_MANUAL"
    | "WA_PELANGGAN"
    | "APP_PELANGGAN"
    | "WEBHOOK_ADUAN"
    | "DASHBOARD_ALIHKAN_CABANG";
  actorNama: string;
  actorUserId?: string | null;
  enforceBusinessHours?: boolean;
  enforceActiveLimit?: boolean;
  enforcePengumumanBlock?: boolean;
  ignorePengumumanBlock?: boolean;
  strictNoPelanggan?: boolean;
  lockedCabangId?: string | null;
  skipCustomerNotif?: boolean;
  extraCatatan?: string | null;
}

function buildPublicPhotoUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  if (!appUrl) return url;
  return `${appUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function findAduanByFlexibleId(rawId: string) {
  const { compact, rawUpper } = normalizeAduanIdLookup(rawId);
  if (!rawUpper || rawUpper.length > 40) return null;

  const exact = await prisma.aduan.findFirst({
    where: {
      OR: [
        { id: { equals: rawUpper, mode: "insensitive" } },
        { id: { equals: compact, mode: "insensitive" } },
      ],
    },
    include: {
      cabang: true,
      statusLogs: {
        orderBy: { waktu: "asc" },
        include: { user: { select: { nama: true, role: true } } },
      },
      dokumentasi: {
        where: { isValid: true },
        orderBy: { createdAt: "desc" },
      },
      penugasan: {
        include: { petugas: true },
        orderBy: { assignedAt: "desc" },
      },
    },
  });

  return exact;
}

/**
 * Hitung aduan aktif milik nomor HP tertentu (aturan MAX_ACTIVE_ADUAN_PER_PHONE = 1)
 */
export async function countActiveAduanByPhone(phone: string): Promise<{
  count: number;
  activeId?: string;
}> {
  const v = phoneLookupVariants(phone);
  if (!v.normalized) return { count: 0 };

  const active = await prisma.aduan.findFirst({
    where: {
      status: { in: ACTIVE_STATUSES },
      OR: [
        { noHp: v.normalized },
        { noHp: v.localZero },
        { noHp: v.plus62 },
      ],
    },
    select: { id: true },
    orderBy: { waktuMasuk: "desc" },
  });

  return active ? { count: 1, activeId: active.id } : { count: 0 };
}

/**
 * Notifikasi Petugas Cabang + Copy Monitoring Admin Pusat saat aduan baru masuk
 * (Porting notifyPetugasCabang_ dari 08_Admin_Petugas_Notifikasi.gs)
 */
export async function notifyPetugasForNewAduan(aduan: {
  id: string;
  cabangId: string;
  cabangNama: string;
  wilayah: string;
  namaPelanggan: string;
  noPelanggan: string;
  noHp: string;
  jenisGangguan: JenisGangguan;
  prioritas: Prioritas;
  unit: string;
  keterangan?: string | null;
  lokasiDetail?: string | null;
  linkMaps?: string | null;
}): Promise<{ targeted: number; sent: number; skipped?: boolean }> {
  try {
    const enabled = await getRuntimeSettingBool("NOTIF_ADUAN_PETUGAS_ENABLED", true);
    if (!enabled) return { targeted: 0, sent: 0, skipped: true };

    const adminOnly = isAdminRelatedJenis(aduan.jenisGangguan, aduan.keterangan);
    const activePetugas = await prisma.petugas.findMany({
      where: {
        aktif: true,
        notifAduanBaru: true,
      },
      include: { cabang: { select: { nama: true, kode: true } } },
    });

    const isAdminOfficer = (p: (typeof activePetugas)[number]) =>
      /admin|pusat|direksi/i.test(`${p.role} ${p.cabang?.nama ?? ""}`);

    let recipients = activePetugas.filter((p) => {
      if (adminOnly) return isAdminOfficer(p);
      return p.cabangId === aduan.cabangId || isAdminOfficer(p);
    });

    if (recipients.length === 0) {
      recipients = activePetugas.filter(isAdminOfficer);
    }

    // Deduplicate by normalized phone
    const seen = new Set<string>();
    const uniqueRecipients = recipients.filter((p) => {
      const norm = normalizePhone(p.noHp);
      if (!norm || seen.has(norm)) return false;
      seen.add(norm);
      return true;
    });

    const prioIcon =
      aduan.prioritas === Prioritas.DARURAT
        ? "🚨"
        : aduan.prioritas === Prioritas.TINGGI
        ? "🟠"
        : aduan.prioritas === Prioritas.SEDANG
        ? "🟡"
        : "🔵";

    const msg = [
      `${prioIcon} *ADUAN BARU SIAGA TIARA*`,
      `ID Tiket: *${aduan.id}*`,
      `Cabang: ${aduan.cabangNama} (${aduan.wilayah})`,
      `Prioritas: *${PRIORITAS_LABELS[aduan.prioritas]}*`,
      `Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]} (${aduan.unit})`,
      `Pelanggan: ${aduan.namaPelanggan} | No.Pel: ${aduan.noPelanggan}`,
      `No HP: ${/^(fb|ig):/i.test(aduan.noHp) ? "-" : aduan.noHp}`,
      aduan.lokasiDetail ? `Lokasi: ${aduan.lokasiDetail}` : null,
      aduan.keterangan ? `Keluhan: ${aduan.keterangan}` : null,
      aduan.linkMaps ? `Maps: ${aduan.linkMaps}` : null,
      ``,
      `_Balas dengan "${aduan.id} respon" atau kirim foto ber-caption "${aduan.id} respon" / "${aduan.id} selesai"._`,
    ]
      .filter(Boolean)
      .join("\n");

    let sent = 0;
    await Promise.allSettled(
      uniqueRecipients.map(async (p) => {
        const res = await sendKiriminText(p.noHp, msg, {
          messageType: "PETUGAS_NOTIFY",
          fallbackCustomerLookup: true,
        });
        if (res.ok) sent++;
      })
    );

    return { targeted: uniqueRecipients.length, sent };
  } catch (err) {
    console.warn("[aduan-service] notifyPetugasForNewAduan error:", err);
    return { targeted: 0, sent: 0 };
  }
}

/**
 * Notifikasi Pelanggan saat aduan manual dibuat (hanya jika dalam jendela WA 24 jam)
 */
async function notifyCustomerManualCreated(aduan: {
  id: string;
  noHp: string;
  cabangNama: string;
  jenisGangguan: JenisGangguan;
}): Promise<"SENT" | "META_SENT" | "NO_PHONE" | "DISABLED" | "WINDOW_CLOSED" | "SKIPPED" | "FAILED"> {
  if (/^(fb|ig):/i.test(aduan.noHp.trim())) return notifyMetaCustomerManualCreated(aduan.id, aduan.noHp, aduan.jenisGangguan);
  const norm = normalizePhone(aduan.noHp);
  if (!norm) return "NO_PHONE";

  const enabled = await getRuntimeSettingBool("NOTIF_ADUAN_PETUGAS_ENABLED", true);
  if (!enabled) return "DISABLED";

  const win = await isWithinWhatsApp24hWindow(norm);
  if (!win.open) return "WINDOW_CLOSED";

  const trackingUrl = buildTrackingUrl(aduan.id);
  const text = [
    `✅ *ADUAN ANDA TELAH TERCATAT*`,
    `ID Tiket: *${aduan.id}*`,
    `Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`,
    `Status: *Baru*`,
    ``,
    `Tim PERUMDAM Tirta Ardhia Rinjani akan segera menindaklanjuti laporan Anda. Simpan ID Tiket di atas untuk memantau perkembangan.`,
    ...(trackingUrl ? [``, `Pantau progres aduan:`, trackingUrl] : []),
  ].join("\n");

  const res = await sendKiriminReplyButtons(
    norm,
    text,
    [
      { id: `CEK_TIKET_${aduan.id}`, title: "Cek Tiket Ini" },
      { id: "MENU_2_STATUS", title: "Cek Status Aduan" },
      { id: "NAV_MENU", title: "Menu Utama" },
    ],
    "MANUAL_CUSTOMER_NOTIFY"
  );
  if (res.skipped) return "SKIPPED";
  return res.ok ? "SENT" : "FAILED";
}

/**
 * Buat Aduan Baru (Unified Entrypoint untuk Dashboard Manual, WA Bot, Mobile API, Webhook)
 */
export async function createAduan(input: CreateAduanInput) {
  // 1. Business hours guard (WA & Mobile)
  if (input.enforceBusinessHours) {
    const bh = await checkBusinessHours();
    if (!bh.allowed) {
      throw new AduanDomainError(
        "OUTSIDE_BUSINESS_HOURS",
        "Pembuatan aduan baru sedang tidak tersedia di luar jam kerja.",
        403
      );
    }
  }

  // 2. Normalize phone & check active ticket limit (max 1 per phone for WA/Mobile)
  const normalizedPhone = normalizePhone(input.noHp || "");
  if (input.enforceActiveLimit && normalizedPhone) {
    const active = await countActiveAduanByPhone(normalizedPhone);
    if (active.count > 0) {
      throw new AduanDomainError(
        "ACTIVE_LIMIT_REACHED",
        `Nomor ini masih punya aduan aktif (${active.activeId}) yang belum selesai.`,
        409
      );
    }
  }

  // 3. Resolve cabang (locked cabang for branch admin)
  const targetCabang = input.lockedCabangId
    ? await prisma.cabang.findUnique({ where: { id: input.lockedCabangId } })
    : await resolveCabang(input.cabangId || input.cabang, input.wilayah);

  if (!targetCabang) {
    throw new AduanDomainError(
      "VALIDATION_ERROR",
      "Cabang tidak valid atau belum dipilih.",
      400
    );
  }

  // 4. Normalize No Pelanggan (preserve leading zero!)
  let noPelanggan = String(input.noPelanggan ?? "").trim() || "-";
  if (input.strictNoPelanggan) {
    const check = normalizeNoPelanggan(input.noPelanggan, { minLen: 5, maxLen: 20 });
    if (!check.valid) {
      throw new AduanDomainError("VALIDATION_ERROR", check.error || "No Pelanggan tidak valid.", 400);
    }
    noPelanggan = check.value;
  }

  // 5. Normalize jenis, priority, unit, sumber
  const jenisGangguan = normalizeJenisGangguan(input.jenisGangguan);
  const { prioritas, reason: prioReason } = determineAutoPriority(
    jenisGangguan,
    input.keterangan,
    input.prioritas
  );
  const unit = input.unit?.trim() || getUnitByJenisGangguan(jenisGangguan);
  const kategori = getKategoriLayananByJenis(jenisGangguan);
  const sumberAduan = normalizeSumberAduan(
    input.sumberAduan ? String(input.sumberAduan) : null,
    input.source === "APP_PELANGGAN"
      ? SumberAduan.APLIKASI
      : input.source === "WA_PELANGGAN"
      ? SumberAduan.WHATSAPP
      : SumberAduan.LANGSUNG
  );
  const wilayah =
    input.wilayah?.trim() ||
    targetCabang.wilayah ||
    targetCabang.nama.replace(/^Cabang\s+/i, "");

  // 6. Blocking Pengumuman check
  if (input.enforcePengumumanBlock && !input.ignorePengumumanBlock) {
    const blocking = await findMatchingBlockingPengumuman({
      cabangId: targetCabang.id,
      wilayah,
      jenisGangguan,
    });
    if (blocking) {
      throw new AduanDomainError(
        "BLOCKED_BY_ANNOUNCEMENT",
        `Sedang ada gangguan terencana/pengumuman layanan: ${blocking.judul} — ${blocking.isi}`,
        409
      );
    }
  }

  // 7. Coordinates & Maps link
  let lat =
    input.latitude !== undefined && input.latitude !== null && input.latitude !== ""
      ? Number(input.latitude)
      : null;
  let lng =
    input.longitude !== undefined && input.longitude !== null && input.longitude !== ""
      ? Number(input.longitude)
      : null;
  if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) lat = null;
  if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) lng = null;

  let linkMaps = input.linkMaps?.trim() || null;
  if (lat === null || lng === null) {
    const extracted = extractCoordinatesFromText(
      `${input.lokasiDetail || ""} ${input.keterangan || ""}`
    );
    if (extracted) {
      lat = extracted.latitude;
      lng = extracted.longitude;
      if (!linkMaps) linkMaps = extracted.linkMaps;
    }
  } else if (!linkMaps) {
    linkMaps = `https://www.google.com/maps?q=${lat},${lng}`;
  }

  // 8. Generate collision-free ID & SLA hours from SystemSetting
  const [aduanId, slaJam] = await Promise.all([
    generateUniqueAduanId(targetCabang.kode),
    getSlaResponseHours(),
  ]);

  const sumberLabel =
    sumberAduan === SumberAduan.APLIKASI
      ? "Tiara Mobile"
      : sumberAduan === SumberAduan.FACEBOOK
      ? "Facebook"
      : sumberAduan === SumberAduan.INSTAGRAM
      ? "Instagram"
      : sumberAduan === SumberAduan.TELEPON || sumberAduan === SumberAduan.WHATSAPP
      ? "Call Center / WhatsApp"
      : "Langsung";

  const structuredCatatan = [
    `Sumber Aduan: ${sumberLabel}`,
    `Kategori: ${kategori}`,
    `Unit: ${unit}`,
    `Prioritas: ${PRIORITAS_LABELS[prioritas]} (${prioReason})`,
    input.extraCatatan || null,
  ]
    .filter(Boolean)
    .join(" | ");

  const created = await prisma.aduan.create({
    data: {
      id: aduanId,
      cabangId: targetCabang.id,
      wilayah,
      desa: input.desa?.trim() || null,
      noPelanggan,
      namaPelanggan: input.namaPelanggan?.trim() || "Pelanggan",
      noHp: /^(fb|ig):/i.test(String(input.noHp || "").trim())
        ? String(input.noHp).trim().toLowerCase()
        : normalizedPhone || String(input.noHp || "-").trim(),
      jenisGangguan,
      prioritas,
      status: StatusAduan.BARU,
      sumberAduan,
      unit,
      keterangan: input.keterangan?.trim() || "-",
      catatan: structuredCatatan,
      slaJam,
      latitude: lat,
      longitude: lng,
      linkMaps,
      lokasiDetail: input.lokasiDetail?.trim() || null,
    },
    include: { cabang: true },
  });

  // 9. Initial status log
  await prisma.statusLog.create({
    data: {
      aduanId: created.id,
      statusSebelumnya: null,
      statusBaru: StatusAduan.BARU,
      userId: input.actorUserId || null,
      actorNama: input.actorNama,
      source: input.source,
      keterangan: `Aduan dibuat (${sumberLabel})`,
    },
  });

  // 10. Optional initial photos (FOTO_SEBELUM)
  if (input.photoUrls && input.photoUrls.length > 0) {
    const validUrls = input.photoUrls
      .map((u) => String(u || "").trim())
      .filter((u) => u.startsWith("http") || u.startsWith("/") || u.startsWith("data:image/"))
      .slice(0, 5);

    for (let i = 0; i < validUrls.length; i++) {
      let finalUrl = validUrls[i];
      if (finalUrl.startsWith("data:image/")) {
        try {
          const saved = await saveBase64Image(finalUrl, `${created.id}_sebelum_${i + 1}.jpg`);
          finalUrl = saved.url;
        } catch {
          continue;
        }
      }
      await prisma.dokumentasiAduan.create({
        data: {
          aduanId: created.id,
          tipeFoto: TipeDokumentasi.FOTO_SEBELUM,
          fotoUrl: finalUrl,
          caption: `Foto laporan pelanggan #${i + 1}`,
          uploadedBy: input.actorNama,
        },
      });
    }
  }

  // 11. Fault-isolated notifications (Petugas + Customer)
  const petugasNotif = await notifyPetugasForNewAduan({
    id: created.id,
    cabangId: created.cabangId,
    cabangNama: created.cabang.nama,
    wilayah: created.wilayah,
    namaPelanggan: created.namaPelanggan,
    noPelanggan: created.noPelanggan,
    noHp: created.noHp,
    jenisGangguan: created.jenisGangguan,
    prioritas: created.prioritas,
    unit: created.unit,
    keterangan: created.keterangan,
    lokasiDetail: created.lokasiDetail,
    linkMaps: created.linkMaps,
  });

  let customerNotifStatus: string = "SKIPPED";
  if (input.source === "DASHBOARD_MANUAL" && !input.skipCustomerNotif) {
    customerNotifStatus = await notifyCustomerManualCreated({
      id: created.id,
      noHp: created.noHp,
      cabangNama: created.cabang.nama,
      jenisGangguan: created.jenisGangguan,
    });
  }

  return {
    aduan: created,
    petugasNotif,
    customerNotifStatus,
  };
}

type MetaQueueRef = { id: string; phone: string; nama: string; windowExpiresAt: Date | null };

async function findMetaQueueForAduan(aduanId: string, noHp: string): Promise<MetaQueueRef | null> {
  const select = { id: true, phone: true, nama: true, windowExpiresAt: true };
  const raw = String(noHp || "").trim().toLowerCase();
  try {
    if (/^(fb|ig):/.test(raw)) {
      const byKey = await prisma.chatAdminQueue.findUnique({ where: { phone: raw }, select });
      if (byKey) return byKey;
    }
    return await prisma.chatAdminQueue.findFirst({
      where: { aduanId, OR: [{ phone: { startsWith: "fb:" } }, { phone: { startsWith: "ig:" } }] },
      select,
    });
  } catch {
    return null;
  }
}

/** ID tiket ke Messenger/Instagram DM saat aduan diinput manual; hanya dalam jendela 24 jam Meta. */
async function notifyMetaCustomerManualCreated(
  aduanId: string,
  queueKey: string,
  jenisGangguan: JenisGangguan
): Promise<"META_SENT" | "NO_PHONE" | "DISABLED" | "WINDOW_CLOSED" | "SKIPPED" | "FAILED"> {
  const enabled = await getRuntimeSettingBool("NOTIF_ADUAN_PETUGAS_ENABLED", true);
  if (!enabled) return "DISABLED";
  try {
    const queue = await findMetaQueueForAduan(aduanId, queueKey);
    if (!queue) return "NO_PHONE";
    await prisma.chatAdminQueue.update({ where: { id: queue.id }, data: { aduanId } });
    if (!queue.windowExpiresAt || queue.windowExpiresAt.getTime() < Date.now()) return "WINDOW_CLOSED";
    const { sendMetaMessage } = await import("@/lib/meta-omnichannel");
    const trackingUrl = buildTrackingUrl(aduanId);
    const text = [
      `ADUAN ANDA BERHASIL DIBUAT`,
      `ID Tiket: ${aduanId}`,
      `Jenis: ${JENIS_GANGGUAN_LABELS[jenisGangguan]}`,
      `Status: Baru`,
      ``,
      `Tim PERUMDAM Tirta Ardhia Rinjani akan segera menindaklanjuti laporan Anda. Simpan ID Tiket di atas untuk memantau perkembangan.`,
    ].join("\n");
    const channel = queue.phone.startsWith("ig:") ? "INSTAGRAM" : "FACEBOOK";
    const res = await sendMetaMessage({ channel, recipientId: queue.phone, text });
    if (!res.ok) return res.skipped ? "SKIPPED" : "FAILED";
    // Pesan bertombol selalu tampil tebal di Instagram, jadi tombol dikirim sebagai pesan pendek terpisah.
    if (trackingUrl) {
      const linkRes = await sendMetaMessage({
        channel,
        recipientId: queue.phone,
        text: `Pantau progres aduan Anda:\n${trackingUrl}`,
        buttonText: `Pantau progres aduan Anda:`,
        linkButtons: [{ title: "Cek Status Aduan", url: trackingUrl }],
      });
      if (!linkRes.ok) console.warn("[meta] pesan link pantau gagal:", linkRes.error);
    }
    const logged = trackingUrl ? `${text}\n\nPantau progres aduan Anda:\n${trackingUrl}` : text;
    await prisma.crmMessage.create({ data: { queueId: queue.id, sender: "ADMIN", message: logged } });
    await prisma.chatAdminQueue.update({
      where: { id: queue.id },
      data: { lastAdminMessage: logged, lastAdminAt: new Date() },
    });
    return "META_SENT";
  } catch (err) {
    console.warn("[meta] notifikasi aduan manual gagal:", err);
    return "FAILED";
  }
}

/** Pesan "aduan selesai" ke Messenger/Instagram DM; hanya dalam jendela 24 jam Meta. */
async function notifyMetaCustomerDone(
  queue: MetaQueueRef,
  aduanId: string,
  finalPhotoUrl?: string | null
): Promise<string> {
  const enabled = await getRuntimeSettingBool("NOTIF_STATUS_PELANGGAN_ENABLED", true);
  if (!enabled) return "DISABLED";
  if (!queue.windowExpiresAt || queue.windowExpiresAt.getTime() < Date.now()) return "WINDOW_CLOSED";
  try {
    const { getMetaConfig, sendMetaMessage } = await import("@/lib/meta-omnichannel");
    const cfg = await getMetaConfig();
    if (!cfg.autoReplyEnabled) return "DISABLED";
    const trackingUrl = buildTrackingUrl(aduanId);
    const aduan = await prisma.aduan.findUnique({
      where: { id: aduanId },
      select: { jenisGangguan: true },
    });
    const text = [
      `ADUAN ANDA TELAH SELESAI`,
      `ID Tiket: ${aduanId}`,
      ...(aduan ? [`Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`] : []),
      `Status: Selesai`,
      ``,
      `Halo ${queue.nama}, laporan Anda sudah ditangani oleh tim kami. Jika masih ada kendala, silakan balas pesan ini.`,
      ``,
      `Terima kasih atas kesabaran dan kepercayaan Anda kepada PERUMDAM Tirta Ardhia Rinjani.`,
    ].join("\n");
    const ratingAsk = `Demi peningkatan dan kelancaran pelayanan kami, mohon kesediaan Anda untuk memberikan penilaian atas penanganan aduan ini. Terima kasih.`;
    const channel = queue.phone.startsWith("ig:") ? "INSTAGRAM" : "FACEBOOK";
    // Foto hasil penanganan dikirim lebih dulu; bila gagal, pesan teks tetap dikirim.
    let photoUrl = finalPhotoUrl || null;
    if (!photoUrl) {
      const latestFinal = await prisma.dokumentasiAduan.findFirst({
        where: { aduanId, tipeFoto: TipeDokumentasi.FOTO_SELESAI, isValid: true },
        orderBy: { createdAt: "desc" },
        select: { fotoUrl: true },
      });
      photoUrl = latestFinal?.fotoUrl || null;
    }
    let photoSent = false;
    // Alasan foto tidak terkirim dicatat di Chat Pelanggan (hanya terlihat admin).
    let photoNote = "";
    if (!photoUrl) photoNote = "foto selesai tidak ditemukan pada aduan ini";
    else if (!/^https:\/\//i.test(photoUrl)) photoNote = "alamat foto bukan alamat publik (https)";
    if (photoUrl && /^https:\/\//i.test(photoUrl)) {
      const photoRes = await sendMetaMessage({
        channel,
        recipientId: queue.phone,
        text: "",
        mediaUrl: photoUrl,
        mediaType: "image",
      });
      photoSent = photoRes.ok;
      if (!photoRes.ok) {
        console.warn("[meta] foto selesai gagal dikirim:", photoRes.error, photoUrl);
        photoNote = `ditolak ${channel === "INSTAGRAM" ? "Instagram" : "Facebook"}: ${String(photoRes.error || "tanpa keterangan").slice(0, 200)} (${photoUrl.split("?")[0].split(".").pop()})`;
      }
    }
    const res = await sendMetaMessage({ channel, recipientId: queue.phone, text });
    if (!res.ok) return res.skipped ? "SKIPPED" : "FAILED";
    if (trackingUrl) {
      const linkRes = await sendMetaMessage({
        channel,
        recipientId: queue.phone,
        text: `${ratingAsk}\n${trackingUrl}`,
        buttonText: ratingAsk,
        linkButtons: [{ title: "Beri Penilaian", url: trackingUrl }],
      });
      if (!linkRes.ok) console.warn("[meta] pesan link penilaian gagal:", linkRes.error);
    }
    const loggedBase = trackingUrl ? `${text}\n\n${ratingAsk}\n${trackingUrl}` : text;
    const logged = photoNote ? `${loggedBase}\n\n[Catatan sistem: foto selesai tidak terkirim, ${photoNote}]` : loggedBase;
    await prisma.crmMessage.create({
      data: {
        queueId: queue.id,
        sender: "ADMIN",
        message: logged,
        mediaUrl: photoSent ? photoUrl : null,
      },
    });
    await prisma.chatAdminQueue.update({
      where: { id: queue.id },
      data: { lastAdminMessage: logged, lastAdminAt: new Date() },
    });
    return "META_SENT";
  } catch (err) {
    console.warn("[meta] notifikasi selesai gagal:", err);
    return "FAILED";
  }
}

async function sendMetaCustomerStatusText(
  queue: MetaQueueRef,
  aduanId: string,
  buildText: () => Promise<string>,
  options: { dedupeProgress?: boolean; failureMessage: string }
): Promise<string> {
  const enabled = await getRuntimeSettingBool("NOTIF_STATUS_PELANGGAN_ENABLED", true);
  if (!enabled) return "DISABLED";
  if (!queue.windowExpiresAt || queue.windowExpiresAt.getTime() < Date.now()) return "WINDOW_CLOSED";
  try {
    const { getMetaConfig, sendMetaMessage } = await import("@/lib/meta-omnichannel");
    const cfg = await getMetaConfig();
    if (!cfg.autoReplyEnabled) return "DISABLED";
    if (options.dedupeProgress) {
      const existing = await prisma.crmMessage.findFirst({
        where: {
          queueId: queue.id,
          sender: "ADMIN",
          message: {
            startsWith: `ADUAN ANDA SEDANG DITANGANI\nID Tiket: ${aduanId}\n`,
          },
        },
      });
      if (existing) return "ALREADY_SENT";
    }
    const text = await buildText();
    const trackingUrl = buildTrackingUrl(aduanId);
    const channel = queue.phone.startsWith("ig:") ? "INSTAGRAM" : "FACEBOOK";
    const res = await sendMetaMessage({ channel, recipientId: queue.phone, text });
    if (!res.ok) return res.skipped ? "SKIPPED" : "FAILED";
    if (trackingUrl) {
      const linkRes = await sendMetaMessage({
        channel,
        recipientId: queue.phone,
        text: `Pantau progres aduan Anda:\n${trackingUrl}`,
        buttonText: "Pantau progres aduan Anda:",
        linkButtons: [{ title: "Cek Status Aduan", url: trackingUrl }],
      });
      if (!linkRes.ok) console.warn("[meta] pesan link pantau gagal:", linkRes.error);
    }
    const logged = trackingUrl ? `${text}\n\nPantau progres aduan Anda:\n${trackingUrl}` : text;
    await prisma.crmMessage.create({ data: { queueId: queue.id, sender: "ADMIN", message: logged } });
    await prisma.chatAdminQueue.update({
      where: { id: queue.id },
      data: { lastAdminMessage: logged, lastAdminAt: new Date() },
    });
    return "META_SENT";
  } catch (err) {
    console.warn(options.failureMessage, err);
    return "FAILED";
  }
}

/** Pesan Kendala/Ditunda beserta alasannya ke Messenger/Instagram DM; hanya dalam jendela 24 jam Meta. */
async function notifyMetaCustomerHold(
  queue: MetaQueueRef,
  aduanId: string,
  status: typeof StatusAduan.KENDALA | typeof StatusAduan.DITUNDA,
  catatan?: string | null
): Promise<string> {
  return sendMetaCustomerStatusText(
    queue,
    aduanId,
    async () => {
      const aduan = await prisma.aduan.findUnique({
        where: { id: aduanId },
        select: { jenisGangguan: true },
      });
      const reason = catatan?.trim().slice(0, 300);
      const kendala = status === StatusAduan.KENDALA;
      return [
        kendala ? "ADUAN ANDA MENEMUI KENDALA" : "ADUAN ANDA DITUNDA SEMENTARA",
        `ID Tiket: ${aduanId}`,
        `Jenis: ${aduan ? JENIS_GANGGUAN_LABELS[aduan.jenisGangguan] : "-"}`,
        `Status: ${kendala ? "Kendala" : "Ditunda"}`,
        ...(reason ? [`${ALASAN_LABEL[status]}: ${reason}`] : []),
        ``,
        kendala
          ? "Petugas tetap melanjutkan penanganan secepatnya. Kami mohon maaf atas ketidaknyamanan ini."
          : "Penanganan akan dilanjutkan pada jadwal berikutnya. Kami mohon maaf atas ketidaknyamanan ini.",
      ].join("\n");
    },
    { failureMessage: "[meta] notifikasi kendala/ditunda gagal:" }
  );
}

/** Notifikasi saat laporan mulai ditangani; hanya dikirim sekali dalam jendela 24 jam Meta. */
async function notifyMetaCustomerProgress(queue: MetaQueueRef, aduanId: string): Promise<string> {
  return sendMetaCustomerStatusText(
    queue,
    aduanId,
    async () => {
      const aduan = await prisma.aduan.findUnique({
        where: { id: aduanId },
        select: { jenisGangguan: true },
      });
      return [
        "ADUAN ANDA SEDANG DITANGANI",
        `ID Tiket: ${aduanId}`,
        `Jenis: ${aduan ? JENIS_GANGGUAN_LABELS[aduan.jenisGangguan] : "-"}`,
        "Status: Dalam Pengerjaan",
        "Petugas: Tim Teknis PERUMDAM",
        ``,
        "Tim kami sedang menangani laporan Anda di lapangan.",
      ].join("\n");
    },
    {
      dedupeProgress: true,
      failureMessage: "[meta] notifikasi penanganan gagal:",
    }
  );
}

/**
 * Kirim notifikasi perubahan status ke pelanggan melalui kanal asal & FCM Push
 * Porting notifyCustomerStatusChange_ & sendCustomerCompletionDoneNotification_
 */
export async function notifyCustomerStatusUpdated(params: {
  aduanId: string;
  noHp: string;
  newStatus: StatusAduan;
  catatan?: string | null;
  finalPhotoUrl?: string | null;
}): Promise<{ waSent: boolean; fcmSent: boolean; reason?: string }> {
  const statusLabel = STATUS_LABELS[params.newStatus] || params.newStatus;

  // Aduan selesai: percakapan terkait di Chat Pelanggan pindah ke tab Selesai (terbuka lagi bila pelanggan chat).
  if (params.newStatus === StatusAduan.SELESAI) {
    await prisma.chatAdminQueue
      .updateMany({
        where: { aduanId: params.aduanId, status: { not: "RESOLVED" } },
        data: { status: "RESOLVED", waitingSince: null },
      })
      .catch((err) => console.warn("[crm] gagal menandai chat selesai:", err));
  }

  // Aduan Facebook/Instagram memakai DM untuk Direspons, Proses, Dalam Pengerjaan, Kendala, Ditunda, dan Selesai—tidak lewat WhatsApp.
  const metaQueue = await findMetaQueueForAduan(params.aduanId, params.noHp);
  if (metaQueue) {
    if (params.newStatus === StatusAduan.KENDALA || params.newStatus === StatusAduan.DITUNDA) {
      return {
        waSent: false,
        fcmSent: false,
        reason: await notifyMetaCustomerHold(metaQueue, params.aduanId, params.newStatus, params.catatan),
      };
    }
    if (
      params.newStatus === StatusAduan.DIRESPONS ||
      params.newStatus === StatusAduan.PROSES ||
      params.newStatus === StatusAduan.DALAM_PENGERJAAN
    ) {
      return {
        waSent: false,
        fcmSent: false,
        reason: await notifyMetaCustomerProgress(metaQueue, params.aduanId),
      };
    }
    if (params.newStatus !== StatusAduan.SELESAI) {
      return { waSent: false, fcmSent: false, reason: "META_ONLY_ON_DONE" };
    }
    const sent = await notifyMetaCustomerDone(metaQueue, params.aduanId, params.finalPhotoUrl);
    return { waSent: false, fcmSent: false, reason: sent };
  }

  // Aduan bersumber Facebook/Instagram tidak pernah dikabari lewat WhatsApp, meski No HP-nya terisi.
  const asal = await prisma.aduan
    .findUnique({ where: { id: params.aduanId }, select: { sumberAduan: true } })
    .catch(() => null);
  if (asal?.sumberAduan === "FACEBOOK" || asal?.sumberAduan === "INSTAGRAM") {
    return { waSent: false, fcmSent: false, reason: "META_NO_CHAT" };
  }

  // 1. FCM Push (Tiara Mobile) — selalu dicoba non-blocking
  const fcm = await notifyMobileAduanStatusChanged(params.noHp, params.aduanId, statusLabel);

  // 2. WhatsApp Notification (gated by setting & 24h window)
  const waEnabled = await getRuntimeSettingBool("NOTIF_STATUS_PELANGGAN_ENABLED", true);
  const norm = normalizePhone(params.noHp);
  if (!waEnabled || !norm) {
    return { waSent: false, fcmSent: fcm.sent, reason: !waEnabled ? "DISABLED" : "NO_PHONE" };
  }

  const win = await isWithinWhatsApp24hWindow(norm);
  if (!win.open) {
    return { waSent: false, fcmSent: fcm.sent, reason: "WINDOW_CLOSED" };
  }

  const navButtons = [
    { id: "MENU_2_STATUS", title: "Cek Aduan" },
    { id: "NAV_MENU", title: "Menu Utama" },
  ];

  // Selesai -> Single-bubble Foto Selesai + Caption + Nav Buttons (hides personal officer name)
  if (params.newStatus === StatusAduan.SELESAI) {
    let photoUrl = params.finalPhotoUrl || null;
    if (!photoUrl) {
      const latestFinal = await prisma.dokumentasiAduan.findFirst({
        where: { aduanId: params.aduanId, tipeFoto: TipeDokumentasi.FOTO_SELESAI, isValid: true },
        orderBy: { createdAt: "desc" },
      });
      photoUrl = latestFinal?.fotoUrl || null;
    }

    const caption = [
      `✅ *ADUAN ANDA TELAH SELESAI*`,
      `ID Tiket: *${params.aduanId}*`,
      `Status: *Selesai*`,
      `Petugas: Tim Teknis PERUMDAM`,
      params.catatan ? `Catatan: ${params.catatan}` : null,
      ``,
      `Terima kasih telah melapor. Jika masih ada kendala, silakan hubungi kami kembali.`,
    ]
      .filter(Boolean)
      .join("\n");

    const res = photoUrl
      ? await sendKiriminImageButtons(norm, buildPublicPhotoUrl(photoUrl), caption, navButtons)
      : await sendKiriminReplyButtons(norm, caption, navButtons, "STATUS_SELESAI");
    return { waSent: res.ok, fcmSent: fcm.sent };
  }

  // Direspons / Proses / Dalam Pengerjaan -> Teks "Dalam Pengerjaan" (NEVER sends internal Foto Respons!)
  if (
    params.newStatus === StatusAduan.DIRESPONS ||
    params.newStatus === StatusAduan.PROSES ||
    params.newStatus === StatusAduan.DALAM_PENGERJAAN
  ) {
    const text = [
      `🔧 *UPDATE STATUS ADUAN*`,
      `ID Tiket: *${params.aduanId}*`,
      `Status: *Dalam Pengerjaan*`,
      `Petugas: Tim Teknis PERUMDAM`,
      params.catatan ? `Catatan: ${params.catatan}` : null,
      ``,
      `Tim kami sedang menangani laporan Anda di lapangan.`,
    ]
      .filter(Boolean)
      .join("\n");

    const res = await sendKiriminReplyButtons(norm, text, navButtons, "STATUS_PROSES");
    return { waSent: res.ok, fcmSent: fcm.sent };
  }

  // Kendala / Ditunda / Batal / lainnya
  const text = [
    `ℹ️ *UPDATE STATUS ADUAN*`,
    `ID Tiket: *${params.aduanId}*`,
    `Status: *${statusLabel}*`,
    params.catatan ? `Catatan Petugas: ${params.catatan}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await sendKiriminReplyButtons(norm, text, navButtons, "STATUS_OTHER");
  return { waSent: res.ok, fcmSent: fcm.sent };
}

/**
 * Update Status Aduan + Validasi Foto Wajib + Multi-Petugas Assignment + Notifikasi
 */
export async function updateAduanStatus(params: {
  aduanId: string;
  status?: string | StatusAduan | null;
  prioritas?: string | Prioritas | null;
  unit?: string | null;
  noHp?: string | null;
  catatan?: string | null;
  fotoUrl?: string | null;
  tipeFoto?: string | TipeDokumentasi | null;
  petugasId?: string | null;
  petugasIds?: string[] | null;
  actorNama: string;
  actorUserId?: string | null;
  source: string;
  enforceMandatoryPhoto?: boolean;
  lockedCabangId?: string | null;
  requireHoldReason?: boolean;
}) {
  const existing = await prisma.aduan.findUnique({
    where: { id: params.aduanId },
    include: {
      dokumentasi: { where: { isValid: true } },
      cabang: true,
    },
  });

  if (!existing) {
    throw new AduanDomainError("NOT_FOUND", "Aduan tidak ditemukan.", 404);
  }
  if (params.lockedCabangId && existing.cabangId !== params.lockedCabangId) {
    throw new AduanDomainError("FORBIDDEN", "Akses cabang ditolak.", 403);
  }

  const assignmentTargetIds = Array.isArray(params.petugasIds)
    ? [...new Set(params.petugasIds.filter(Boolean))]
    : params.petugasId
    ? [params.petugasId]
    : [];
  if (assignmentTargetIds.length > 0) {
    const branchPetugas = await prisma.petugas.findMany({
      where: { id: { in: assignmentTargetIds }, cabangId: existing.cabangId },
      select: { id: true },
    });
    if (branchPetugas.length !== assignmentTargetIds.length) {
      throw new AduanDomainError(
        "FORBIDDEN",
        "Petugas yang dipilih bukan petugas cabang aduan ini.",
        403
      );
    }
  }

  const nextStatus = params.status
    ? normalizeStatusInput(String(params.status)) || existing.status
    : existing.status;
  if (
    params.requireHoldReason &&
    nextStatus !== existing.status &&
    (nextStatus === StatusAduan.KENDALA || nextStatus === StatusAduan.DITUNDA) &&
    !params.catatan?.trim()
  ) {
    throw new AduanDomainError(
      "VALIDATION_ERROR",
      "Alasan wajib diisi untuk status Kendala/Ditunda.",
      400
    );
  }

  // Handle inline photo upload if provided
  let uploadedPhotoUrl: string | null = null;
  let uploadedPhotoType: TipeDokumentasi | null = null;
  if (params.fotoUrl && String(params.fotoUrl).trim()) {
    let resolvedUrl = String(params.fotoUrl).trim();
    if (resolvedUrl.startsWith("data:image/")) {
      const saved = await saveBase64Image(resolvedUrl, `${existing.id}_doc.jpg`);
      resolvedUrl = saved.url;
    }
    uploadedPhotoType = params.tipeFoto
      ? normalizeTipeDokumentasi(String(params.tipeFoto))
      : nextStatus === StatusAduan.SELESAI
      ? TipeDokumentasi.FOTO_SELESAI
      : nextStatus === StatusAduan.DIRESPONS
      ? TipeDokumentasi.FOTO_RESPONS
      : TipeDokumentasi.FOTO_PROSES;

    if (uploadedPhotoType === TipeDokumentasi.FOTO_SELESAI) {
      await prisma.dokumentasiAduan.updateMany({
        where: { aduanId: existing.id, tipeFoto: TipeDokumentasi.FOTO_SELESAI, isValid: true },
        data: { isValid: false },
      });
    }

    await prisma.dokumentasiAduan.create({
      data: {
        aduanId: existing.id,
        tipeFoto: uploadedPhotoType,
        fotoUrl: resolvedUrl,
        caption: params.catatan?.trim() || `Update status ke ${STATUS_LABELS[nextStatus]}`,
        uploadedBy: params.actorNama,
      },
    });
    uploadedPhotoUrl = resolvedUrl;
  }

  // Enforce mandatory photo gates (matching Apps Script V11/V12)
  if (params.enforceMandatoryPhoto && nextStatus !== existing.status) {
    const hasResponsPhoto =
      uploadedPhotoType === TipeDokumentasi.FOTO_RESPONS ||
      existing.dokumentasi.some((d) => d.tipeFoto === TipeDokumentasi.FOTO_RESPONS);
    const hasSelesaiPhoto =
      uploadedPhotoType === TipeDokumentasi.FOTO_SELESAI ||
      existing.dokumentasi.some((d) => d.tipeFoto === TipeDokumentasi.FOTO_SELESAI);

    if (nextStatus === StatusAduan.DIRESPONS && !hasResponsPhoto) {
      throw new AduanDomainError(
        "PHOTO_REQUIRED",
        "Status Direspons wajib melampirkan Foto Respons terlebih dahulu.",
        400
      );
    }
    if (nextStatus === StatusAduan.SELESAI && !hasSelesaiPhoto) {
      throw new AduanDomainError(
        "PHOTO_REQUIRED",
        "Status Selesai wajib melampirkan Foto Selesai terlebih dahulu.",
        400
      );
    }
  }

  const now = new Date();
  const updateData: Record<string, unknown> = { status: nextStatus };

  if (params.prioritas) {
    const p = String(params.prioritas).toUpperCase().trim();
    if (p in Prioritas) updateData.prioritas = p as Prioritas;
  }
  if (params.unit && params.unit.trim()) updateData.unit = params.unit.trim();
  if (params.noHp && params.noHp.trim()) {
    updateData.noHp = /^(fb|ig):/i.test(params.noHp.trim())
      ? params.noHp.trim().toLowerCase()
      : normalizePhone(params.noHp) || params.noHp.trim();
  }
  if (params.catatan !== undefined) {
    const note = String(params.catatan || "").trim();
    if (note) {
      updateData.catatan = existing.catatan
        ? `${existing.catatan}\n[${formatWitaDateTime(now)} - ${params.actorNama}] ${note}`
        : `[${formatWitaDateTime(now)} - ${params.actorNama}] ${note}`;
    }
  }

  // Lock first response timestamp (V11.10.6)
  if (!existing.waktuRespons && isStatusResponded(nextStatus)) {
    updateData.waktuRespons = now;
  }

  // Set or clear waktuSelesai
  if (nextStatus === StatusAduan.SELESAI && !existing.waktuSelesai) {
    updateData.waktuSelesai = now;
  } else if (nextStatus !== StatusAduan.SELESAI && existing.waktuSelesai) {
    updateData.waktuSelesai = null;
  }

  const updated = await prisma.aduan.update({
    where: { id: existing.id },
    data: updateData,
    include: { cabang: true },
  });

  // Append status log
  const statusChanged = nextStatus !== existing.status;
  if (statusChanged || params.catatan?.trim() || uploadedPhotoUrl) {
    await prisma.statusLog.create({
      data: {
        aduanId: existing.id,
        statusSebelumnya: existing.status,
        statusBaru: nextStatus,
        userId: params.actorUserId || null,
        actorNama: params.actorNama,
        source: params.source,
        keterangan:
          params.catatan?.trim() ||
          `Status diperbarui dari ${STATUS_LABELS[existing.status]} ke ${STATUS_LABELS[nextStatus]}`,
      },
    });
  }

  // Multi-petugas assignment sync (replaces assignments if petugasIds array passed)
  if (Array.isArray(params.petugasIds)) {
    const validIds = params.petugasIds.filter(Boolean);
    await prisma.penugasanAduan.deleteMany({ where: { aduanId: existing.id } });
    if (validIds.length > 0) {
      await prisma.penugasanAduan.createMany({
        data: validIds.map((pid) => ({
          aduanId: existing.id,
          petugasId: pid,
          assignedBy: params.actorNama,
        })),
      });
      await prisma.statusLog.create({
        data: {
          aduanId: existing.id,
          statusSebelumnya: nextStatus,
          statusBaru: nextStatus,
          userId: params.actorUserId || null,
          actorNama: params.actorNama,
          source: "DASHBOARD_PENUGASAN",
          keterangan: `Penugasan diperbarui (${validIds.length} petugas)`,
        },
      });
    }
  } else if (params.petugasId) {
    const alreadyAssigned = await prisma.penugasanAduan.findFirst({
      where: { aduanId: existing.id, petugasId: params.petugasId },
    });
    if (!alreadyAssigned) {
      await prisma.penugasanAduan.create({
        data: {
          aduanId: existing.id,
          petugasId: params.petugasId,
          assignedBy: params.actorNama,
        },
      });
    }
  }

  // Trigger customer WA + FCM notifications when status changed
  let notifResult = { waSent: false, fcmSent: false };
  if (statusChanged) {
    notifResult = await notifyCustomerStatusUpdated({
      aduanId: updated.id,
      noHp: updated.noHp,
      newStatus: nextStatus,
      catatan: params.catatan,
      finalPhotoUrl: uploadedPhotoType === TipeDokumentasi.FOTO_SELESAI ? uploadedPhotoUrl : null,
    });
  }

  return { aduan: updated, statusChanged, notifResult };
}

/**
 * Upload Dokumentasi Foto (File multipart, Base64, atau Remote URL) dengan aturan auto-status V12.13
 */
export async function uploadAduanDocumentation(params: {
  aduanId: string;
  tipeFoto: string | TipeDokumentasi;
  file?: File | null;
  base64DataUrl?: string | null;
  remoteUrl?: string | null;
  caption?: string | null;
  actorNama: string;
  actorUserId?: string | null;
  source: "DASHBOARD_UPLOAD" | "WA_PETUGAS" | "MOBILE_UPLOAD";
  lockedCabangId?: string | null;
}) {
  const existing = await prisma.aduan.findUnique({
    where: { id: params.aduanId },
    include: { cabang: true },
  });
  if (!existing) throw new AduanDomainError("NOT_FOUND", "Aduan tidak ditemukan.", 404);
  if (params.lockedCabangId && existing.cabangId !== params.lockedCabangId) {
    throw new AduanDomainError("FORBIDDEN", "Akses cabang ditolak.", 403);
  }

  const tipeFoto = normalizeTipeDokumentasi(String(params.tipeFoto));
  let storedUrl = "";

  if (params.file) {
    const saved = await saveUpload(params.file);
    storedUrl = saved.url;
  } else if (params.base64DataUrl) {
    const saved = await saveBase64Image(
      params.base64DataUrl,
      `${existing.id}_${tipeFoto.toLowerCase()}.jpg`
    );
    storedUrl = saved.url;
  } else if (params.remoteUrl) {
    const downloaded = await saveRemoteImage(
      params.remoteUrl,
      `${existing.id}_${tipeFoto.toLowerCase()}.jpg`
    );
    storedUrl = downloaded?.url || params.remoteUrl;
  } else {
    throw new AduanDomainError("VALIDATION_ERROR", "File atau URL foto wajib disertakan.", 400);
  }

  // Uploading new FOTO_SELESAI invalidates previous FOTO_SELESAI rows (keeps archive)
  if (tipeFoto === TipeDokumentasi.FOTO_SELESAI) {
    await prisma.dokumentasiAduan.updateMany({
      where: { aduanId: existing.id, tipeFoto: TipeDokumentasi.FOTO_SELESAI, isValid: true },
      data: { isValid: false },
    });
  }

  const doc = await prisma.dokumentasiAduan.create({
    data: {
      aduanId: existing.id,
      tipeFoto,
      fotoUrl: storedUrl,
      caption: params.caption?.trim() || TIPE_DOKUMENTASI_LABELS[tipeFoto],
      uploadedBy: params.actorNama,
      isValid: true,
    },
  });

  // Auto-status transitions matching GAS 01_Dashboard_WebApp_Auth_Manual.gs & 07_Petugas_Flow_Dokumentasi.gs
  let autoTransitionedTo: StatusAduan | null = null;
  const now = new Date();

  if (tipeFoto === TipeDokumentasi.FOTO_RESPONS && !isStatusResponded(existing.status)) {
    autoTransitionedTo =
      params.source === "WA_PETUGAS" ? StatusAduan.DALAM_PENGERJAAN : StatusAduan.DIRESPONS;
    await prisma.aduan.update({
      where: { id: existing.id },
      data: {
        status: autoTransitionedTo,
        waktuRespons: existing.waktuRespons || now,
      },
    });
    await prisma.statusLog.create({
      data: {
        aduanId: existing.id,
        statusSebelumnya: existing.status,
        statusBaru: autoTransitionedTo,
        userId: params.actorUserId || null,
        actorNama: params.actorNama,
        source: params.source === "WA_PETUGAS" ? "WA_PETUGAS" : "DASHBOARD_RESPONSE_PHOTO",
        keterangan: `Auto-respons dari upload ${TIPE_DOKUMENTASI_LABELS[tipeFoto]}`,
      },
    });
    await notifyCustomerStatusUpdated({
      aduanId: existing.id,
      noHp: existing.noHp,
      newStatus: autoTransitionedTo,
      catatan: params.caption,
    });
  } else if (tipeFoto === TipeDokumentasi.FOTO_SELESAI) {
    if (existing.status !== StatusAduan.SELESAI) {
      autoTransitionedTo = StatusAduan.SELESAI;
      await prisma.aduan.update({
        where: { id: existing.id },
        data: {
          status: StatusAduan.SELESAI,
          waktuRespons: existing.waktuRespons || now,
          waktuSelesai: now,
        },
      });
      await prisma.statusLog.create({
        data: {
          aduanId: existing.id,
          statusSebelumnya: existing.status,
          statusBaru: StatusAduan.SELESAI,
          userId: params.actorUserId || null,
          actorNama: params.actorNama,
          source: params.source === "WA_PETUGAS" ? "WA_PETUGAS" : "DASHBOARD_FINAL_PHOTO",
          keterangan: `Auto-selesai dari upload ${TIPE_DOKUMENTASI_LABELS[tipeFoto]}`,
        },
      });
    }
    await notifyCustomerStatusUpdated({
      aduanId: existing.id,
      noHp: existing.noHp,
      newStatus: StatusAduan.SELESAI,
      catatan: params.caption,
      finalPhotoUrl: storedUrl,
    });
  }

  return { dokumentasi: doc, autoTransitionedTo };
}

/**
 * Tolak / Reject Dokumentasi Foto + Automatic Status Rollback (V11/V12 Admin/Direksi only)
 */
export async function rejectAduanDocumentation(params: {
  aduanId: string;
  dokumentasiId: string;
  alasan?: string | null;
  actorNama: string;
  actorUserId?: string | null;
}) {
  const doc = await prisma.dokumentasiAduan.findFirst({
    where: { id: params.dokumentasiId, aduanId: params.aduanId, isValid: true },
  });
  if (!doc) throw new AduanDomainError("NOT_FOUND", "Dokumentasi tidak ditemukan.", 404);

  const aduan = await prisma.aduan.findUnique({ where: { id: params.aduanId } });
  if (!aduan) throw new AduanDomainError("NOT_FOUND", "Aduan tidak ditemukan.", 404);

  await prisma.dokumentasiAduan.update({
    where: { id: doc.id },
    data: { isValid: false },
  });

  // Delete physical file if stored locally/blob
  if (doc.fotoUrl.startsWith("/api/files/")) {
    const key = doc.fotoUrl.replace(/^\/api\/files\//, "");
    await deleteStored(doc.fotoUrl, key);
  }

  // Check remaining valid docs of the same type for automatic rollback
  const remainingSameType = await prisma.dokumentasiAduan.count({
    where: { aduanId: aduan.id, tipeFoto: doc.tipeFoto, isValid: true },
  });

  let rolledBackTo: StatusAduan | null = null;
  if (
    doc.tipeFoto === TipeDokumentasi.FOTO_RESPONS &&
    remainingSameType === 0 &&
    aduan.status !== StatusAduan.SELESAI &&
    aduan.status !== StatusAduan.BATAL &&
    aduan.status !== StatusAduan.BARU
  ) {
    rolledBackTo = StatusAduan.BARU;
    await prisma.aduan.update({
      where: { id: aduan.id },
      data: { status: StatusAduan.BARU, waktuRespons: null },
    });
  } else if (
    doc.tipeFoto === TipeDokumentasi.FOTO_SELESAI &&
    remainingSameType === 0 &&
    aduan.status === StatusAduan.SELESAI
  ) {
    rolledBackTo = StatusAduan.DALAM_PENGERJAAN;
    await prisma.aduan.update({
      where: { id: aduan.id },
      data: { status: StatusAduan.DALAM_PENGERJAAN, waktuSelesai: null },
    });
  }

  await prisma.statusLog.create({
    data: {
      aduanId: aduan.id,
      statusSebelumnya: aduan.status,
      statusBaru: rolledBackTo || aduan.status,
      userId: params.actorUserId || null,
      actorNama: params.actorNama,
      source: "DASHBOARD_REJECT_PHOTO",
      keterangan:
        `Foto ${TIPE_DOKUMENTASI_LABELS[doc.tipeFoto]} ditolak` +
        (params.alasan ? `: ${params.alasan}` : "") +
        (rolledBackTo ? ` (status dikembalikan ke ${STATUS_LABELS[rolledBackTo]})` : ""),
    },
  });

  return { rejectedId: doc.id, rolledBackTo };
}

/**
 * Transactional Alihkan Cabang (memperbaiki bug lookup kode vs cuid + notifikasi WA & FCM)
 */
export async function alihkanCabangAduan(params: {
  aduanId: string;
  targetCabangInput: string;
  alasan: string;
  actorNama: string;
  actorUserId?: string | null;
}) {
  const [oldAduan, targetCabang] = await Promise.all([
    prisma.aduan.findUnique({ where: { id: params.aduanId }, include: { cabang: true } }),
    resolveCabang(params.targetCabangInput),
  ]);

  if (!oldAduan) throw new AduanDomainError("NOT_FOUND", "Aduan tidak ditemukan.", 404);
  if (!targetCabang) {
    throw new AduanDomainError("VALIDATION_ERROR", "Cabang tujuan tidak valid.", 400);
  }
  if (oldAduan.status === StatusAduan.SELESAI || oldAduan.status === StatusAduan.BATAL) {
    throw new AduanDomainError(
      "INVALID_STATE",
      "Aduan yang sudah Selesai atau Batal tidak dapat dialihkan.",
      400
    );
  }
  if (oldAduan.cabangId === targetCabang.id) {
    throw new AduanDomainError("VALIDATION_ERROR", "Cabang tujuan sama dengan cabang saat ini.", 400);
  }

  const newId = await generateUniqueAduanId(targetCabang.kode);
  const alasanClean = params.alasan?.trim() || "Penyesuaian wilayah pelayanan";

  const newAduan = await prisma.$transaction(async (tx) => {
    const created = await tx.aduan.create({
      data: {
        id: newId,
        cabangId: targetCabang.id,
        wilayah: targetCabang.wilayah,
        desa: oldAduan.desa,
        noPelanggan: oldAduan.noPelanggan,
        namaPelanggan: oldAduan.namaPelanggan,
        noHp: oldAduan.noHp,
        jenisGangguan: oldAduan.jenisGangguan,
        prioritas: oldAduan.prioritas,
        status: StatusAduan.BARU,
        sumberAduan: oldAduan.sumberAduan,
        unit: oldAduan.unit,
        keterangan: oldAduan.keterangan,
        catatan: `Dialihkan dari ${oldAduan.cabang.nama} (ID Lama: ${oldAduan.id}) oleh ${params.actorNama}. Alasan: ${alasanClean}`,
        slaJam: oldAduan.slaJam,
        latitude: oldAduan.latitude,
        longitude: oldAduan.longitude,
        linkMaps: oldAduan.linkMaps,
        lokasiDetail: oldAduan.lokasiDetail,
        idAduanLama: oldAduan.id,
        alasanAlih: alasanClean,
      },
      include: { cabang: true },
    });

    await tx.aduan.update({
      where: { id: oldAduan.id },
      data: {
        status: StatusAduan.BATAL,
        alasanAlih: `Dialihkan ke ${targetCabang.nama} (ID Baru: ${newId})`,
        catatan: `${oldAduan.catatan ? oldAduan.catatan + "\n" : ""}[Dialihkan ke ${targetCabang.nama} → ID Baru: ${newId}] ${alasanClean}`,
      },
    });

    await tx.statusLog.createMany({
      data: [
        {
          aduanId: oldAduan.id,
          statusSebelumnya: oldAduan.status,
          statusBaru: StatusAduan.BATAL,
          userId: params.actorUserId || null,
          actorNama: params.actorNama,
          source: "DASHBOARD_ALIHKAN_CABANG",
          keterangan: `Dialihkan ke ${targetCabang.nama} (ID Baru: ${newId}). Alasan: ${alasanClean}`,
        },
        {
          aduanId: newId,
          statusSebelumnya: null,
          statusBaru: StatusAduan.BARU,
          userId: params.actorUserId || null,
          actorNama: params.actorNama,
          source: "DASHBOARD_ALIHKAN_CABANG",
          keterangan: `Aduan pindahan dari ${oldAduan.cabang.nama} (ID Lama: ${oldAduan.id}). Alasan: ${alasanClean}`,
        },
      ],
    });

    return created;
  });

  // Notify target branch officers & customer (non-blocking)
  await Promise.allSettled([
    notifyPetugasForNewAduan({
      id: newAduan.id,
      cabangId: newAduan.cabangId,
      cabangNama: newAduan.cabang.nama,
      wilayah: newAduan.wilayah,
      namaPelanggan: newAduan.namaPelanggan,
      noPelanggan: newAduan.noPelanggan,
      noHp: newAduan.noHp,
      jenisGangguan: newAduan.jenisGangguan,
      prioritas: newAduan.prioritas,
      unit: newAduan.unit,
      keterangan: newAduan.keterangan,
      lokasiDetail: newAduan.lokasiDetail,
      linkMaps: newAduan.linkMaps,
    }),
    notifyCustomerStatusUpdated({
      aduanId: oldAduan.id,
      noHp: oldAduan.noHp,
      newStatus: StatusAduan.BATAL,
      catatan: `Aduan dialihkan ke ${targetCabang.nama} dengan ID Tiket baru: ${newId}`,
    }),
  ]);

  return { oldAduanId: oldAduan.id, newAduan };
}

/**
 * Validasi konsistensi data aduan (porting buildAduanValidationInfo_)
 */
export function buildAduanValidationInfo(aduan: {
  status: StatusAduan;
  waktuMasuk: Date;
  waktuRespons: Date | null;
  waktuSelesai: Date | null;
  slaJam: number;
  dokumentasi: Array<{ tipeFoto: TipeDokumentasi; isValid: boolean }>;
  statusLogs: Array<{ statusBaru: StatusAduan }>;
}) {
  const issues: string[] = [];
  const sla = calculateSlaInfo(aduan);
  const validDocs = aduan.dokumentasi.filter((d) => d.isValid);

  if (isStatusResponded(aduan.status) && !aduan.waktuRespons) {
    issues.push("Status sudah ditangani tetapi timestamp respons belum tercatat.");
  }
  if (
    aduan.status === StatusAduan.DIRESPONS &&
    !validDocs.some((d) => d.tipeFoto === TipeDokumentasi.FOTO_RESPONS)
  ) {
    issues.push("Belum ada Foto Respons yang valid.");
  }
  if (
    aduan.status === StatusAduan.SELESAI &&
    !validDocs.some((d) => d.tipeFoto === TipeDokumentasi.FOTO_SELESAI)
  ) {
    issues.push("Aduan Selesai belum dilengkapi Foto Selesai.");
  }
  if (aduan.statusLogs.length === 0) {
    issues.push("Riwayat status log kosong.");
  }

  return {
    valid: issues.length === 0,
    issues,
    sla,
  };
}
