import crypto from "node:crypto";
import { StatusAduan, TipeDokumentasi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  formatWitaDateTime,
  getWitaClockParts,
  normalizeNoPelanggan,
  normalizePhone,
  phoneLookupVariants,
} from "@/lib/phone";
import {
  checkAndMarkDedup,
  checkRateLimit,
  incrementRateLimit,
  isBlockedKey,
  setBlockKey,
} from "@/lib/rate-limit";
import {
  checkBusinessHours,
  getRuntimeSettingBool,
  getRuntimeSettingNumber,
} from "@/lib/settings";
import {
  extractAduanIdFromText,
  extractCoordinatesFromText,
  findMatchingBlockingPengumuman,
  normalizeJenisGangguan,
  normalizeStatusInput,
  resolveCabang,
  TIPE_DOKUMENTASI_LABELS,
} from "@/lib/aduan-rules";
import {
  AduanDomainError,
  countActiveAduanByPhone,
  createAduan,
  findAduanByFlexibleId,
  updateAduanStatus,
  uploadAduanDocumentation,
} from "@/lib/aduan-service";
import {
  sendKiriminInteractiveList,
  sendKiriminReplyButtons,
  sendKiriminText,
} from "@/lib/kirimin";
import { formatBillingWhatsAppReply, lookupCustomerBilling } from "@/lib/billing";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import { calculateSlaInfo, isStatusAktif } from "@/lib/sla";

/**
 * SIAGA TIARA WhatsApp Bot Engine — Kirimin.id Webhook + State Machine V12.13
 * Memindahkan seluruh logic dari:
 * - 04_WhatsApp_Core_ChatAdmin_Billing.gs (V12.11)
 * - 05_Pelanggan_Menu_Aduan.gs
 * - 07_Petugas_Flow_Dokumentasi.gs
 * - 08_Admin_Petugas_Notifikasi.gs
 * - 09_WhatsApp_Webhook_Kirimin_Tracking.gs (V12.12)
 * - ZZ_Final_Dashboard_Settings_Overrides.gs
 */

export interface ParsedWhatsAppInbound {
  phone: string;
  customerId: string;
  customerName: string;
  channel: string;
  messageId: string;
  text: string;
  interactiveId: string;
  interactiveTitle: string;
  mediaUrl: string;
  mediaCaption: string;
  latitude: number | null;
  longitude: number | null;
  locationAddress: string;
  isOutboundOrStatus: boolean;
  raw: Record<string, unknown>;
}

function pickStr(objs: Array<Record<string, unknown> | undefined>, keys: string[]): string {
  for (const obj of objs) {
    if (!obj || typeof obj !== "object") continue;
    for (const key of keys) {
      const val = obj[key];
      if (typeof val === "string" && val.trim()) return val.trim();
      if (typeof val === "number" && Number.isFinite(val)) return String(val);
    }
  }
  return "";
}

/**
 * Parse Kirimin.id & generic WhatsApp webhook payloads (parseIncomingPayload_)
 */
export function parseKiriminWebhookPayload(body: Record<string, unknown>): ParsedWhatsAppInbound {
  const data = (body.data && typeof body.data === "object" ? body.data : {}) as Record<string, unknown>;
  const msgObj = (data.message && typeof data.message === "object"
    ? data.message
    : body.message && typeof body.message === "object"
    ? body.message
    : {}) as Record<string, unknown>;
  const customerObj = (data.customer && typeof data.customer === "object"
    ? data.customer
    : body.customer && typeof body.customer === "object"
    ? body.customer
    : {}) as Record<string, unknown>;
  const contentObj = (data.content && typeof data.content === "object" ? data.content : {}) as Record<
    string,
    unknown
  >;
  const interactiveObj = (data.interactive && typeof data.interactive === "object"
    ? data.interactive
    : {}) as Record<string, unknown>;

  const listReply = (interactiveObj.list_reply ||
    data.list_reply ||
    contentObj.list_reply ||
    {}) as Record<string, unknown>;
  const buttonReply = (interactiveObj.button_reply ||
    data.button_reply ||
    contentObj.button_reply ||
    contentObj.reply ||
    {}) as Record<string, unknown>;

  // Outbound / delivery status detection
  const fromMe = Boolean(
    data.from_me || data.fromMe || data.is_from_me || data.outgoing || data.is_echo || body.from_me
  );
  const direction = pickStr([data, body], ["direction"]).toLowerCase();
  const eventName = pickStr([body, data], ["event", "event_type", "type"]).toLowerCase();
  const statusStr = pickStr([data, body], ["status", "delivery_status"]).toLowerCase();

  const isOutboundOrStatus =
    fromMe ||
    /^(out|outbound|outgoing|sent|api|bot)$/.test(direction) ||
    /message\.status|delivery|ack/.test(eventName) ||
    /^(sent|delivered|read|queued|sending|failed|undelivered)$/.test(statusStr);

  const rawPhone = pickStr(
    [data, customerObj, msgObj, body],
    ["customer_phone", "phone", "from", "sender_phone", "wa_id", "msisdn", "sender", "number"]
  );
  const phone = normalizePhone(rawPhone);
  const customerId = pickStr([data, customerObj, body], ["customer_id", "id"]);
  const customerName =
    pickStr([data, customerObj, body], ["customer_name", "push_name", "pushName", "name", "senderName"]) ||
    "Pelanggan";

  const interactiveId = pickStr(
    [data, listReply, buttonReply, contentObj, body],
    ["list_reply_id", "button_reply_id", "reply_id", "selected_id", "interactive_id", "id"]
  );
  const interactiveTitle = pickStr([listReply, buttonReply, contentObj], ["title", "text"]);

  // Media extraction (Image & Video)
  const mediaObj = (data.media ||
    data.image ||
    data.video ||
    msgObj.media ||
    msgObj.image ||
    msgObj.video ||
    contentObj.media ||
    contentObj.image ||
    contentObj.video ||
    body.media ||
    body.image ||
    body.video ||
    {}) as Record<string, unknown>;
  const attachments = Array.isArray(data.attachments)
    ? (data.attachments[0] as Record<string, unknown> | undefined)
    : undefined;
  const mediaUrl = pickStr(
    [data, mediaObj, attachments, msgObj, contentObj, body],
    [
      "media_url",
      "video_url",
      "image_url",
      "file_url",
      "attachment_url",
      "url",
      "link",
      "download_url",
      "src",
    ]
  );
  const mediaMimeOrType = pickStr(
    [mediaObj, attachments, data, msgObj, body],
    ["mime_type", "mimetype", "media_type", "type"]
  ).toLowerCase();
  const isVideoMedia =
    mediaMimeOrType.includes("video") || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl);
  const mediaCaption = pickStr([data, mediaObj, msgObj, contentObj, body], ["caption"]);

  // Location extraction
  const locObj = (data.location || contentObj.location || msgObj.location || body.location || {}) as Record<
    string,
    unknown
  >;
  const rawLat = locObj.latitude ?? locObj.lat ?? data.latitude ?? data.lat ?? body.latitude;
  const rawLng =
    locObj.longitude ?? locObj.lng ?? locObj.lon ?? data.longitude ?? data.lng ?? body.longitude;
  let latitude = rawLat !== undefined && rawLat !== "" ? Number(rawLat) : null;
  let longitude = rawLng !== undefined && rawLng !== "" ? Number(rawLng) : null;
  if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) latitude = null;
  if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) longitude = null;
  const locationAddress = pickStr([locObj, data], ["address", "formatted_address", "name", "title"]);

  let text =
    (typeof data.content === "string" ? data.content.trim() : "") ||
    pickStr([data, msgObj, body], ["text", "body", "message"]) ||
    mediaCaption ||
    interactiveTitle;

  if (latitude === null && text) {
    const parsed = extractCoordinatesFromText(text);
    if (parsed) {
      latitude = parsed.latitude;
      longitude = parsed.longitude;
    }
  }

  if (!text && mediaUrl) text = isVideoMedia ? "[VIDEO_WHATSAPP]" : "[FOTO_WHATSAPP]";
  if (!text && latitude !== null && longitude !== null) text = "[LOKASI_WHATSAPP]";

  const messageId =
    pickStr([data, msgObj, body], ["message_id", "wa_message_id", "msg_id", "uuid"]) ||
    crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 24);

  return {
    phone,
    customerId,
    customerName,
    channel: pickStr([body, data], ["channel"]) || "whatsapp",
    messageId,
    text,
    interactiveId,
    interactiveTitle,
    mediaUrl,
    mediaCaption,
    latitude,
    longitude,
    locationAddress,
    isOutboundOrStatus,
    raw: body,
  };
}

// =====================================================================
// SESSION HELPERS (PostgreSQL WhatsAppSession)
// =====================================================================

interface SessionData {
  [key: string]: unknown;
}

async function getSessionState(phone: string): Promise<{ state: string; data: SessionData; updatedAt: Date | null }> {
  const row = await prisma.whatsAppSession.findUnique({ where: { phone } });
  if (!row) return { state: "MAIN", data: {}, updatedAt: null };

  // Auto-expire idle sessions (ADMIN_HANDOFF = 24h in V12.5, others = 15 min)
  const ttlMs = row.state === "ADMIN_HANDOFF" ? 24 * 3600 * 1000 : 15 * 60 * 1000;
  if (Date.now() - row.updatedAt.getTime() > ttlMs) {
    await prisma.whatsAppSession.delete({ where: { phone } }).catch(() => {});
    return { state: "MAIN", data: {}, updatedAt: null };
  }

  let data: SessionData = {};
  try {
    data = JSON.parse(row.dataJson || "{}");
  } catch {
    data = {};
  }
  return { state: row.state, data, updatedAt: row.updatedAt };
}

async function setSessionState(phone: string, state: string, data: SessionData = {}) {
  await prisma.whatsAppSession.upsert({
    where: { phone },
    update: { state, dataJson: JSON.stringify(data) },
    create: { phone, state, dataJson: JSON.stringify(data) },
  });
}

async function clearSessionState(phone: string) {
  await prisma.whatsAppSession.delete({ where: { phone } }).catch(() => {});
}

// =====================================================================
// INFO LAYANAN CONTENT (8 Halaman Resmi PERUMDAM TIARA)
// =====================================================================

const INFO_LAYANAN_PAGES: Record<string, { title: string; body: string; showAdminBtn?: boolean }> = {
  PAY_SAMBUNGAN_BARU: {
    title: "Sambungan Baru",
    body: "🏠 *INFO SAMBUNGAN BARU*\nPersyaratan:\n1. Fotokopi KTP & KK\n2. Materai Rp10.000 (2 lembar)\n3. Denah lokasi rumah\n\nPendaftaran dapat dilakukan di kantor cabang PERUMDAM Tirta Ardhia Rinjani terdekat pada hari kerja 08.00–16.00 WITA.",
  },
  PAY_CARA_BAYAR: {
    title: "Cara Bayar Tagihan",
    body: "💳 *CARA BAYAR TAGIHAN AIR*\nPembayaran dapat dilakukan melalui:\n• Loket Kantor Cabang PERUMDAM TIARA\n• Bank NTB Syariah, BRI, BNI, Mandiri\n• Indomaret / Alfamart\n• Aplikasi e-Wallet (Dana, GoPay, OVO, ShopeePay, Tokopedia)\n\nBayar sebelum tanggal 20 setiap bulan untuk menghindari denda.",
  },
  PAY_KENDALA_BAYAR: {
    title: "Kendala Pembayaran",
    body: "⚠️ *KENDALA PEMBAYARAN*\nJika pembayaran sudah terpotong namun status belum terupdate:\n1. Simpan bukti transaksi/struk\n2. Siapkan Nomor Pelanggan\n3. Tekan tombol *Hubungi Admin* di bawah untuk dibantu verifikasi petugas.",
    showAdminBtn: true,
  },
  PAY_AIR_TANGKI: {
    title: "Layanan Air Tangki",
    body: "🚛 *LAYANAN AIR TANGKI PERUMDAM TIARA*\nMelayani pengiriman air bersih 4.000–5.000 liter untuk kategori Sosial & Niaga.\nSilakan hubungi kantor cabang terdekat atau admin layanan untuk jadwal pengiriman & tarif jarak.",
  },
  PAY_BALIK_NAMA: {
    title: "Balik Nama",
    body: "📝 *LAYANAN BALIK NAMA PELANGGAN*\nBiaya administrasi: *Rp55.500*\nSyarat: Fotokopi KTP pemilik baru, bukti kepemilikan/surat keterangan, serta melunasi tunggakan rekening terakhir.",
  },
  PAY_PINDAH_METER: {
    title: "Pindah Meter",
    body: "🔧 *LAYANAN PINDAH LETAK METER*\nPermohonan pemindahan posisi meter air dalam satu persil dapat diajukan di kantor cabang setempat dengan membawa identitas & nomor pelanggan.",
  },
  PAY_SAMBUNG_KEMBALI: {
    title: "Sambung Kembali",
    body: "💧 *LAYANAN SAMBUNG KEMBALI*\nBiaya penyambungan kembali mulai dari *Rp50.000* ditambah pelunasan tunggakan rekening (jika ada). Ajukan di kantor cabang terdekat.",
  },
  PAY_SAMBUNG_PINDAH: {
    title: "Sambungan Pindah",
    body: "📍 *SAMBUNGAN PINDAH ALAMAT*\nUntuk pemindahan sambungan antar lokasi, silakan berkonsultasi langsung di loket pelayanan cabang PERUMDAM TIARA.",
  },
};

// =====================================================================
// HELPER: ENTER ADMIN HANDOFF + SYNC CHAT_ADMIN_QUEUE & CRM_MESSAGE
// =====================================================================

async function enterAdminHandoff(
  inbound: ParsedWhatsAppInbound,
  context: string,
  silentFollowUp = false
): Promise<{ reply: string; action: string }> {
  const now = new Date();
  const windowExpiresAt = new Date(now.getTime() + 24 * 3600 * 1000);

  await setSessionState(inbound.phone, "ADMIN_HANDOFF", {
    context,
    lastCustomerMessage: inbound.text,
    lastCustomerAt: now.toISOString(),
  });

  // Find latest active aduan for context
  const v = phoneLookupVariants(inbound.phone);
  const latestAduan = await prisma.aduan.findFirst({
    where: {
      OR: [{ noHp: v.normalized }, { noHp: v.localZero }, { noHp: { endsWith: v.last8 } }],
    },
    orderBy: { waktuMasuk: "desc" },
    select: { id: true },
  });

  const queue = await prisma.chatAdminQueue.upsert({
    where: { phone: inbound.phone },
    update: {
      nama: inbound.customerName || "Pelanggan",
      aduanId: latestAduan?.id || undefined,
      status: "OPEN",
      channel: "WHATSAPP",
      context,
      lastCustomerMessage: inbound.text,
      lastCustomerAt: now,
      windowExpiresAt,
      unreadCount: { increment: 1 },
    },
    create: {
      phone: inbound.phone,
      nama: inbound.customerName || "Pelanggan",
      aduanId: latestAduan?.id || null,
      status: "OPEN",
      channel: "WHATSAPP",
      context,
      lastCustomerMessage: inbound.text,
      lastCustomerAt: now,
      windowExpiresAt,
      unreadCount: 1,
    },
  });

  await prisma.crmMessage.create({
    data: {
      queueId: queue.id,
      sender: "CUSTOMER",
      message: inbound.text || "[Pesan Pelanggan]",
      mediaUrl: inbound.mediaUrl || null,
    },
  });

  // Alert Admin Pusat (with 15-min cooldown on follow-ups)
  const cooldownKey = `CHAT_ADMIN_ALERT_${inbound.phone}`;
  const isCooling = silentFollowUp && (await isBlockedKey(cooldownKey));
  if (!isCooling) {
    await setBlockKey(cooldownKey, 900);
    const admins = await prisma.petugas.findMany({
      where: { aktif: true },
      include: { cabang: { select: { nama: true } } },
    });
    const adminPusat = admins.filter((p) => /admin|pusat/i.test(`${p.role} ${p.cabang?.nama ?? ""}`));
    const alertMsg = [
      `💬 *PELANGGAN MEMBUTUHKAN ADMIN*`,
      `Nama: ${inbound.customerName}`,
      `No WA: ${inbound.phone}`,
      latestAduan?.id ? `ID Aduan: ${latestAduan.id}` : null,
      `Konteks: ${context}`,
      `Pesan: ${inbound.text.slice(0, 200)}`,
    ]
      .filter(Boolean)
      .join("\n");

    await Promise.allSettled(
      adminPusat.map((a) => sendKiriminText(a.noHp, alertMsg, { messageType: "CHAT_ADMIN_ALERT" }))
    );
  }

  if (silentFollowUp) {
    return { reply: "", action: "ADMIN_HANDOFF_NO_REPLY" };
  }

  const reply =
    "👩‍💼 *Terhubung ke Admin Layanan*\nPesan Anda sudah diteruskan ke petugas Admin kami. Silakan sampaikan detail kebutuhan Anda.\n\n_Ketik *menu* kapan saja untuk kembali ke layanan otomatis._";
  await sendKiriminText(inbound.phone, reply, { messageType: "ADMIN_HANDOFF_START" });
  return { reply, action: "ADMIN_HANDOFF_START" };
}

// =====================================================================
// SEND PELANGGAN MAIN MENU
// =====================================================================

async function sendPelangganMainMenu(phone: string, customerName: string, showAdminOption = false) {
  const useInteractive = await getRuntimeSettingBool("WHATSAPP_USE_INTERACTIVE_MENU", true);

  // Prepend active Pengumuman Layanan max once per PENGUMUMAN_REPEAT_HOURS
  let pengumumanBanner = "";
  const repeatHours = await getRuntimeSettingNumber("PENGUMUMAN_REPEAT_HOURS", 6);
  const bannerKey = `WA_PENGUMUMAN_SHOWN_${phone}`;
  const alreadyShown = repeatHours > 0 && (await isBlockedKey(bannerKey));
  if (!alreadyShown) {
    const now = new Date();
    const activeAnn = await prisma.pengumumanLayanan.findFirst({
      where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
      orderBy: { mulai: "desc" },
    });
    if (activeAnn) {
      pengumumanBanner = `📢 *INFO LAYANAN: ${activeAnn.judul}*\n${activeAnn.isi}\n\n`;
      if (repeatHours > 0) await setBlockKey(bannerKey, repeatHours * 3600);
    }
  }

  const body =
    `${pengumumanBanner}Halo *${customerName || "Pelanggan"}* 👋\n` +
    `Selamat datang di *SIAGA TIARA* — Layanan Digital PERUMDAM Tirta Ardhia Rinjani.\n\n` +
    `Silakan pilih layanan yang Anda butuhkan:`;

  const rows = [
    { id: "MENU_2_ADUAN_CEPAT", title: "1. Buat Aduan", description: "Laporkan gangguan air / pipa bocor" },
    { id: "MENU_2_STATUS", title: "2. Cek Status Aduan", description: "Pantau progres tiket aduan Anda" },
    { id: "MENU_4_CEK_TAGIHAN", title: "3. Cek Tagihan", description: "Informasi rincian tagihan rekening air" },
    { id: "MENU_5_INFO_LAYANAN", title: "4. Info Layanan", description: "Cara bayar, sambungan baru, tangki, dll" },
  ];
  if (showAdminOption) {
    rows.push({ id: "PAY_ADMIN", title: "5. Hubungi Admin", description: "Terhubung langsung ke petugas CS" });
  }

  const fallbackText =
    `${body}\n\n` +
    rows.map((r) => `• *${r.title}* — ${r.description}`).join("\n") +
    `\n\n_Balas dengan angka 1–${rows.length} atau ketik langsung ID Tiket Anda._`;

  if (useInteractive) {
    await sendKiriminInteractiveList(
      phone,
      body,
      "Pilih Layanan",
      [{ title: "Layanan Utama", rows }],
      fallbackText
    );
  } else {
    await sendKiriminText(phone, fallbackText, { messageType: "MAIN_MENU" });
  }

  return fallbackText;
}

// =====================================================================
// PETUGAS / ADMIN / DIREKSI WHATSAPP FLOWS
// =====================================================================

async function handlePetugasOrAdminFlow(
  inbound: ParsedWhatsAppInbound,
  petugas: {
    id: string;
    nama: string;
    noHp: string;
    role: string;
    cabangId: string;
    cabang: { id: string; kode: string; nama: string; wilayah: string };
  }
): Promise<{ reply: string; action: string }> {
  const isDireksi = /direksi|direktur|dirut|manajemen|executive/i.test(
    `${petugas.role} ${petugas.cabang.nama} ${petugas.nama}`
  );
  const isAdmin = isDireksi || /admin|pusat/i.test(`${petugas.role} ${petugas.cabang.nama}`);
  const session = await getSessionState(inbound.phone);
  const textLower = inbound.text.toLowerCase().trim();
  const choice = inbound.interactiveId || textLower;

  // Global reset to menu
  if (/^(menu|menu petugas|menu admin|halo|hai|start|batal)$/i.test(textLower) || choice === "PETUGAS_MENU") {
    await clearSessionState(inbound.phone);
    if (isDireksi && !textLower.includes("petugas")) {
      const [totalBulan, aktif, selesai] = await Promise.all([
        prisma.aduan.count(),
        prisma.aduan.count({ where: { status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] } } }),
        prisma.aduan.count({ where: { status: StatusAduan.SELESAI } }),
      ]);
      const reply = [
        `📊 *RINGKASAN EKSEKUTIF DIREKSI — SIAGA TIARA*`,
        `Total Aduan Tercatat: *${totalBulan}*`,
        `Sedang Aktif/Ditangani: *${aktif}*`,
        `Terselesaikan: *${selesai}*`,
        ``,
        `Ketik *rekap* untuk rekap harian, *daftar* untuk aduan aktif, atau kirim *ID Tiket* untuk melihat detail.`,
      ].join("\n");
      await sendKiriminText(inbound.phone, reply, { messageType: "DIREKSI_SUMMARY" });
      return { reply, action: "DIREKSI_SUMMARY" };
    }

    const body = `👷 *MENU ${isAdmin ? "ADMIN PUSAT" : "PETUGAS"} — ${petugas.cabang.nama}*\nHalo *${petugas.nama}*, pilih menu atau langsung kirim perintah seperti:\n• \`PRY7K2A respon\` (+ foto)\n• \`PRY7K2A selesai\` (+ foto)`;
    const rows = [
      { id: "PETUGAS_DAFTAR", title: "1. Daftar Aduan Aktif", description: "Lihat aduan yang belum selesai" },
      { id: "PETUGAS_CARI", title: "2. Cari Aduan", description: "Cari berdasarkan ID / No HP" },
      ...(isAdmin
        ? [{ id: "ADMIN_REKAP_HARI_INI", title: "3. Rekap Hari Ini", description: "Ringkasan aduan masuk hari ini" }]
        : []),
    ];
    await sendKiriminInteractiveList(inbound.phone, body, "Pilih Menu", [{ title: "Menu Petugas", rows }], body);
    return { reply: body, action: "PETUGAS_MENU" };
  }

  // Handle PETUGAS_AWAIT_PHOTO (after text command or status prompt)
  if (session.state === "PETUGAS_AWAIT_PHOTO" && inbound.mediaUrl) {
    const aduanId = String(session.data.aduanId || "");
    const tipeFoto = String(session.data.tipeFoto || "FOTO_PROSES") as TipeDokumentasi;
    const caption = inbound.mediaCaption || String(session.data.catatan || "");

    const res = await uploadAduanDocumentation({
      aduanId,
      tipeFoto,
      remoteUrl: inbound.mediaUrl,
      caption,
      actorNama: petugas.nama,
      source: "WA_PETUGAS",
      lockedCabangId: isAdmin ? null : petugas.cabangId,
    });
    await clearSessionState(inbound.phone);
    const statusText = res.autoTransitionedTo
      ? STATUS_LABELS[res.autoTransitionedTo]
      : "Tersimpan";
    const reply = `✅ *${TIPE_DOKUMENTASI_LABELS[tipeFoto]}* untuk tiket *${aduanId}* berhasil disimpan.\nStatus tiket: *${statusText}*`;
    await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_FOTO_SAVED" });
    return { reply, action: "PETUGAS_FOTO_SAVED" };
  }

  // Direct Semi-AI command (with ID + status keyword, optional photo)
  const detectedId = extractAduanIdFromText(inbound.text);
  const detectedStatus = normalizeStatusInput(inbound.text);

  if (detectedId && (detectedStatus || inbound.mediaUrl)) {
    const aduan = await findAduanByFlexibleId(detectedId);
    if (!aduan) {
      const reply = `⚠️ Tiket *${detectedId}* tidak ditemukan.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_NOT_FOUND" });
      return { reply, action: "PETUGAS_NOT_FOUND" };
    }
    if (!isAdmin && aduan.cabangId !== petugas.cabangId) {
      const reply = `⛔ Tiket *${aduan.id}* milik *${aduan.cabang.nama}*, di luar wilayah akses Anda.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_FORBIDDEN" });
      return { reply, action: "PETUGAS_FORBIDDEN" };
    }

    // Photo attached -> upload + immediate auto-status (V12.5 PETUGAS_CONFIRM_AFTER_PHOTO=TIDAK)
    if (inbound.mediaUrl) {
      const tipeFoto =
        detectedStatus === StatusAduan.SELESAI
          ? TipeDokumentasi.FOTO_SELESAI
          : detectedStatus === StatusAduan.DIRESPONS
          ? TipeDokumentasi.FOTO_RESPONS
          : TipeDokumentasi.FOTO_PROSES;

      const uploadRes = await uploadAduanDocumentation({
        aduanId: aduan.id,
        tipeFoto,
        remoteUrl: inbound.mediaUrl,
        caption: inbound.text,
        actorNama: petugas.nama,
        source: "WA_PETUGAS",
      });

      // Also apply explicit status if it's KENDALA/PROSES/DITUNDA/DALAM_PENGERJAAN
      if (
        detectedStatus &&
        detectedStatus !== StatusAduan.DIRESPONS &&
        detectedStatus !== StatusAduan.SELESAI
      ) {
        await updateAduanStatus({
          aduanId: aduan.id,
          status: detectedStatus,
          catatan: inbound.text,
          actorNama: petugas.nama,
          source: "WA_PETUGAS",
        });
      }

      const finalStatus = uploadRes.autoTransitionedTo || detectedStatus || aduan.status;
      const reply = `✅ Foto & update tiket *${aduan.id}* berhasil dicatat oleh *${petugas.nama}*.\nStatus terbaru: *${STATUS_LABELS[finalStatus]}*`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_UPDATE_STATUS_OK" });
      return { reply, action: "PETUGAS_UPDATE_STATUS_OK" };
    }

    // Text-only command: enforce photo for DIRESPONS / SELESAI
    if (detectedStatus === StatusAduan.DIRESPONS || detectedStatus === StatusAduan.SELESAI) {
      const tipeFoto =
        detectedStatus === StatusAduan.SELESAI
          ? TipeDokumentasi.FOTO_SELESAI
          : TipeDokumentasi.FOTO_RESPONS;
      await setSessionState(inbound.phone, "PETUGAS_AWAIT_PHOTO", {
        aduanId: aduan.id,
        tipeFoto,
        catatan: inbound.text,
      });
      const reply = `📸 Untuk mengubah tiket *${aduan.id}* ke *${STATUS_LABELS[detectedStatus]}*, silakan kirim *${TIPE_DOKUMENTASI_LABELS[tipeFoto]}* sekarang (tanpa caption juga bisa).`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_NEED_PHOTO" });
      return { reply, action: "PETUGAS_NEED_PHOTO" };
    }

    if (detectedStatus) {
      await updateAduanStatus({
        aduanId: aduan.id,
        status: detectedStatus,
        catatan: inbound.text,
        actorNama: petugas.nama,
        source: "WA_PETUGAS",
      });
      const reply = `✅ Status tiket *${aduan.id}* diperbarui ke *${STATUS_LABELS[detectedStatus]}* oleh *${petugas.nama}*.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_UPDATE_STATUS_OK" });
      return { reply, action: "PETUGAS_UPDATE_STATUS_OK" };
    }
  }

  // Daftar Aduan Aktif
  if (choice === "PETUGAS_DAFTAR" || textLower === "1" || textLower.includes("daftar")) {
    const items = await prisma.aduan.findMany({
      where: {
        ...(isAdmin ? {} : { cabangId: petugas.cabangId }),
        status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] },
      },
      include: { cabang: { select: { nama: true } } },
      orderBy: { waktuMasuk: "desc" },
      take: 10,
    });

    const reply =
      items.length === 0
        ? `✅ Tidak ada aduan aktif saat ini${isAdmin ? "" : ` untuk ${petugas.cabang.nama}`}.`
        : `📋 *DAFTAR ADUAN AKTIF (${items.length})*\n\n` +
          items
            .map(
              (a, idx) =>
                `${idx + 1}. *${a.id}* [${STATUS_LABELS[a.status]}]\n` +
                `   ${a.namaPelanggan} • ${JENIS_GANGGUAN_LABELS[a.jenisGangguan]}\n` +
                `   ${a.cabang.nama} • ${formatWitaDateTime(a.waktuMasuk)}`
            )
            .join("\n\n") +
          `\n\n_Kirim ID Tiket + aksi (mis. \`${items[0].id} respon\` + foto) untuk update cepat._`;
    await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_LIST" });
    return { reply, action: "PETUGAS_LIST" };
  }

  // Rekap Hari Ini (Admin/Direksi)
  if (choice === "ADMIN_REKAP_HARI_INI" || textLower === "3" || textLower.includes("rekap")) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayRows = await prisma.aduan.findMany({
      where: {
        waktuMasuk: { gte: startOfDay },
        ...(isAdmin ? {} : { cabangId: petugas.cabangId }),
      },
    });
    const baru = todayRows.filter((a) => a.status === StatusAduan.BARU).length;
    const selesai = todayRows.filter((a) => a.status === StatusAduan.SELESAI).length;
    const proses = todayRows.length - baru - selesai;
    const reply = [
      `📈 *REKAP ADUAN HARI INI*`,
      `Total Masuk: *${todayRows.length}*`,
      `• Baru: ${baru}`,
      `• Diproses/Aktif: ${proses}`,
      `• Selesai: ${selesai}`,
    ].join("\n");
    await sendKiriminText(inbound.phone, reply, { messageType: "ADMIN_REKAP" });
    return { reply, action: "ADMIN_REKAP" };
  }

  // Ticket detail lookup by ID
  if (detectedId) {
    const aduan = await findAduanByFlexibleId(detectedId);
    if (!aduan) {
      const reply = `⚠️ Tiket *${detectedId}* tidak ditemukan.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_NOT_FOUND" });
      return { reply, action: "PETUGAS_NOT_FOUND" };
    }
    const sla = calculateSlaInfo(aduan);
    const reply = [
      `🔎 *DETAIL TIKET ${aduan.id}*`,
      `Status: *${STATUS_LABELS[aduan.status]}* (${sla.statusLabel})`,
      `Cabang: ${aduan.cabang.nama}`,
      `Pelanggan: ${aduan.namaPelanggan} (${aduan.noPelanggan})`,
      `No HP: ${aduan.noHp}`,
      `Gangguan: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`,
      `Keluhan: ${aduan.keterangan || "-"}`,
      aduan.lokasiDetail ? `Lokasi: ${aduan.lokasiDetail}` : null,
      aduan.linkMaps ? `Maps: ${aduan.linkMaps}` : null,
      ``,
      `_Kirim foto + caption \`${aduan.id} respon\` atau \`${aduan.id} selesai\` untuk memperbarui tiket._`,
    ]
      .filter(Boolean)
      .join("\n");
    await sendKiriminText(inbound.phone, reply, { messageType: "PETUGAS_DETAIL" });
    return { reply, action: "PETUGAS_DETAIL" };
  }

  const fallback = `👷 Ketik *menu* untuk membuka menu petugas, *daftar* untuk aduan aktif, atau kirim perintah seperti \`PRY7K2A respon\` beserta foto.`;
  await sendKiriminText(inbound.phone, fallback, { messageType: "PETUGAS_HELP" });
  return { reply: fallback, action: "PETUGAS_HELP" };
}

// =====================================================================
// MASTER WHATSAPP WEBHOOK ORCHESTRATOR
// =====================================================================

export async function processWhatsAppWebhook(body: Record<string, unknown>): Promise<{
  ok: boolean;
  action: string;
  reply?: string;
  skipped?: boolean;
}> {
  const inbound = parseKiriminWebhookPayload(body);

  // 1. Outbound/status echo skip
  if (inbound.isOutboundOrStatus) {
    return { ok: true, action: "WEBHOOK_OUTBOUND_STATUS_SKIP", skipped: true };
  }
  if (!inbound.phone) {
    return { ok: true, action: "WEBHOOK_NO_PHONE_SKIP", skipped: true };
  }

  // 2. Deduplication (10 minutes)
  const isDup = await checkAndMarkDedup(`WA_DEDUP_${inbound.messageId}`, 600);
  if (isDup) {
    return { ok: true, action: "WEBHOOK_DUPLICATE_SKIP", skipped: true };
  }

  // 3. Log inbound message to WhatsAppLog (also refreshes 24h window!)
  await prisma.whatsAppLog
    .create({
      data: {
        phone: inbound.phone,
        direction: "INBOUND",
        messageType: inbound.mediaUrl
          ? "MEDIA"
          : inbound.latitude !== null
          ? "LOCATION"
          : inbound.interactiveId
          ? "INTERACTIVE"
          : "TEXT",
        content: (inbound.text || "[Pesan Masuk]").slice(0, 4000),
        status: "RECEIVED",
      },
    })
    .catch(() => {});

  // 4. Identify Petugas / Admin / Direksi (unlimited rate limit in V12.1)
  const v = phoneLookupVariants(inbound.phone);
  const petugas = await prisma.petugas.findFirst({
    where: {
      aktif: true,
      OR: [
        { noHp: v.normalized },
        { noHp: v.localZero },
        { noHp: v.plus62 },
        ...(v.last8.length >= 8 ? [{ noHp: { endsWith: v.last8 } }] : []),
      ],
    },
    include: { cabang: true },
  });

  if (petugas) {
    const res = await handlePetugasOrAdminFlow(inbound, petugas);
    return { ok: true, ...res };
  }

  // 5. Pelanggan session lookup
  const session = await getSessionState(inbound.phone);
  const textLower = inbound.text.toLowerCase().trim();
  const choice = inbound.interactiveId || textLower;

  // 6. Active ADMIN_HANDOFF -> bypass rate limit (V12.9), forward silently to human admin
  if (session.state === "ADMIN_HANDOFF") {
    if (/^(menu|menu utama|home|selesai chat)$/i.test(textLower) || choice === "NAV_MENU") {
      await clearSessionState(inbound.phone);
      const reply = await sendPelangganMainMenu(inbound.phone, inbound.customerName);
      return { ok: true, action: "ADMIN_HANDOFF_ENDED_BY_USER", reply };
    }
    const handoffRes = await enterAdminHandoff(inbound, String(session.data.context || "Chat Admin"), true);
    return { ok: true, ...handoffRes };
  }

  // 7. Customer Rate Limiting (V12.2: 10/min + 15/day, V12.3: silent drop!)
  const rlEnabled = await getRuntimeSettingBool("RATE_LIMIT_ENABLED", true);
  if (rlEnabled) {
    const blockKey = `WA_BLOCK_${inbound.phone}`;
    if (await isBlockedKey(blockKey)) {
      return { ok: true, action: "RATE_LIMIT_SILENT_DROP", skipped: true };
    }
    const [perMin, perDay, blockMins] = await Promise.all([
      getRuntimeSettingNumber("RATE_LIMIT_PER_MINUTE", 10),
      getRuntimeSettingNumber("RATE_LIMIT_CUSTOMER_DAILY", 15),
      getRuntimeSettingNumber("RATE_LIMIT_BLOCK_MINUTES", 3),
    ]);
    const todayKey = getWitaClockParts().dateKey;
    const minRes = await incrementRateLimit(`WA_RL_MIN_${inbound.phone}`, 60, perMin);
    const dayRes = await incrementRateLimit(`WA_RL_DAY_${inbound.phone}_${todayKey}`, 86400, perDay);
    if (!minRes.allowed) {
      await setBlockKey(blockKey, blockMins * 60);
      return { ok: true, action: "RATE_LIMIT_MINUTE_SILENT_DROP", skipped: true };
    }
    if (!dayRes.allowed) {
      return { ok: true, action: "RATE_LIMIT_DAILY_SILENT_DROP", skipped: true };
    }
  }

  // 8. Pelanggan Global Commands
  if (
    /^(hubungi admin|admin|cs|operator|chat admin|customer service|manusia)$/i.test(textLower) ||
    choice === "PAY_ADMIN"
  ) {
    const bh = await checkBusinessHours();
    if (!bh.allowed) {
      const reply = `⏰ ${bh.message}\nAnda tetap dapat menggunakan layanan *Cek Status Aduan*, *Cek Tagihan*, dan *Info Layanan* 24 jam.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "OUTSIDE_HOURS" });
      return { ok: true, action: "OUTSIDE_BUSINESS_HOURS", reply };
    }
    const handoffRes = await enterAdminHandoff(inbound, "Permintaan Hubungi Admin", false);
    return { ok: true, ...handoffRes };
  }

  if (/^(menu|menu utama|home|batal|cancel|reset|ulang)$/i.test(textLower) || choice === "NAV_MENU") {
    await clearSessionState(inbound.phone);
    const reply = await sendPelangganMainMenu(inbound.phone, inbound.customerName);
    return { ok: true, action: "MAIN_MENU", reply };
  }

  // Direct Cek Tiket / Ticket ID anywhere
  const directTicketId =
    choice.startsWith("CEK_TIKET_")
      ? choice.replace(/^CEK_TIKET_/, "")
      : extractAduanIdFromText(inbound.text);
  if (directTicketId && session.state !== "FAST_TEXT") {
    const aduan = await findAduanByFlexibleId(directTicketId);
    if (aduan) {
      const reply = [
        `🔎 *STATUS ADUAN ${aduan.id}*`,
        `Status: *${STATUS_LABELS[aduan.status]}*`,
        `Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`,
        `Cabang: ${aduan.cabang.nama}`,
        `Waktu Masuk: ${formatWitaDateTime(aduan.waktuMasuk)}`,
        aduan.waktuSelesai ? `Waktu Selesai: ${formatWitaDateTime(aduan.waktuSelesai)}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      await sendKiriminReplyButtons(inbound.phone, reply, [
        { id: "MENU_2_STATUS", title: "Cek Aduan Lain" },
        { id: "NAV_MENU", title: "Menu Utama" },
      ]);
      return { ok: true, action: "STATUS_BY_ID", reply };
    }
  }

  // 9. Info Layanan Menu & Detail
  if (choice in INFO_LAYANAN_PAGES) {
    const page = INFO_LAYANAN_PAGES[choice];
    await setSessionState(inbound.phone, "INFO_LAYANAN_DETAIL", { page: choice });
    const btns = [
      ...(page.showAdminBtn ? [{ id: "PAY_ADMIN", title: "Hubungi Admin" }] : []),
      { id: "MENU_5_INFO_LAYANAN", title: "Info Lainnya" },
      { id: "NAV_MENU", title: "Menu Utama" },
    ];
    await sendKiriminReplyButtons(inbound.phone, page.body, btns, "INFO_LAYANAN");
    return { ok: true, action: "INFO_LAYANAN_DETAIL", reply: page.body };
  }

  if (choice === "MENU_5_INFO_LAYANAN" || (session.state === "MAIN" && textLower === "4") || /info layanan|cara bayar/.test(textLower)) {
    await setSessionState(inbound.phone, "INFO_LAYANAN_MENU", {});
    const rows = Object.entries(INFO_LAYANAN_PAGES).map(([id, p]) => ({
      id,
      title: p.title,
    }));
    const body = "ℹ️ *INFO LAYANAN PERUMDAM TIARA*\nSilakan pilih topik informasi yang ingin Anda ketahui:";
    await sendKiriminInteractiveList(inbound.phone, body, "Pilih Info", [{ title: "Informasi Layanan", rows }], body);
    return { ok: true, action: "INFO_LAYANAN_MENU", reply: body };
  }

  // 10. Cek Tagihan Flow (BILLING_AWAIT_NOPEL)
  if (
    choice === "MENU_4_CEK_TAGIHAN" ||
    (session.state === "MAIN" && textLower === "3") ||
    /cek tagihan|cek rekening|tagihan air/i.test(textLower)
  ) {
    await setSessionState(inbound.phone, "BILLING_AWAIT_NOPEL", {});
    const reply = "💳 *CEK TAGIHAN AIR*\nSilakan ketik *Nomor Pelanggan* Anda (contoh: `0010082341`):";
    await sendKiriminText(inbound.phone, reply, { messageType: "BILLING_PROMPT" });
    return { ok: true, action: "BILLING_AWAIT_NOPEL", reply };
  }

  if (session.state === "BILLING_AWAIT_NOPEL") {
    const billingRes = await lookupCustomerBilling(inbound.text);
    const reply = formatBillingWhatsAppReply(billingRes);
    await sendKiriminReplyButtons(inbound.phone, reply, [{ id: "NAV_MENU", title: "Menu Utama" }], "BILLING_RESULT");
    return { ok: true, action: "BILLING_RESULT", reply };
  }

  // 11. Cek Status Aduan Flow
  if (choice === "MENU_2_STATUS" || (session.state === "MAIN" && textLower === "2") || /cek status/i.test(textLower)) {
    const recent = await prisma.aduan.findFirst({
      where: {
        OR: [{ noHp: v.normalized }, { noHp: v.localZero }, { noHp: { endsWith: v.last8 } }],
      },
      include: { cabang: true },
      orderBy: [{ waktuMasuk: "desc" }],
    });

    if (recent) {
      const reply = [
        `🔎 *STATUS ADUAN TERAKHIR ANDA*`,
        `ID Tiket: *${recent.id}*`,
        `Status: *${STATUS_LABELS[recent.status]}*`,
        `Jenis: ${JENIS_GANGGUAN_LABELS[recent.jenisGangguan]}`,
        `Cabang: ${recent.cabang.nama}`,
        `Waktu Masuk: ${formatWitaDateTime(recent.waktuMasuk)}`,
        recent.waktuSelesai ? `Selesai: ${formatWitaDateTime(recent.waktuSelesai)}` : null,
        ``,
        `_Untuk mengecek tiket lain, balas dengan ID Tiket atau Nomor Pelanggan Anda._`,
      ]
        .filter(Boolean)
        .join("\n");
      await setSessionState(inbound.phone, "AWAIT_ID", {});
      await sendKiriminReplyButtons(inbound.phone, reply, [{ id: "NAV_MENU", title: "Menu Utama" }], "STATUS_LATEST");
      return { ok: true, action: "STATUS_LATEST", reply };
    }

    await setSessionState(inbound.phone, "AWAIT_ID", {});
    const reply = "🔎 *CEK STATUS ADUAN*\nSilakan ketik *ID Tiket* (contoh: `PRY7K2A`) atau *Nomor Pelanggan* Anda:";
    await sendKiriminText(inbound.phone, reply, { messageType: "AWAIT_ID" });
    return { ok: true, action: "AWAIT_ID", reply };
  }

  if (session.state === "AWAIT_ID") {
    const byId = await findAduanByFlexibleId(inbound.text);
    const byNopel = !byId
      ? await prisma.aduan.findFirst({
          where: { noPelanggan: inbound.text.replace(/[^0-9]/g, "") },
          include: { cabang: true },
          orderBy: { waktuMasuk: "desc" },
        })
      : null;
    const found = byId || byNopel;
    if (!found) {
      const fails = Number(session.data.fails || 0) + 1;
      await setSessionState(inbound.phone, "AWAIT_ID", { fails });
      const reply =
        fails >= 3
          ? "⚠️ Data tidak ditemukan. Ketik *Hubungi Admin* jika Anda butuh bantuan petugas, atau ketik *menu*."
          : "⚠️ Tiket/Nomor Pelanggan tidak ditemukan. Pastikan penulisan benar, atau ketik *menu*.";
      await sendKiriminText(inbound.phone, reply, { messageType: "AWAIT_ID_NOT_FOUND" });
      return { ok: true, action: "AWAIT_ID_NOT_FOUND", reply };
    }
    const reply = [
      `🔎 *STATUS ADUAN ${found.id}*`,
      `Status: *${STATUS_LABELS[found.status]}*`,
      `Jenis: ${JENIS_GANGGUAN_LABELS[found.jenisGangguan]}`,
      `Cabang: ${found.cabang.nama}`,
      `Waktu Masuk: ${formatWitaDateTime(found.waktuMasuk)}`,
      found.waktuSelesai ? `Selesai: ${formatWitaDateTime(found.waktuSelesai)}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    await clearSessionState(inbound.phone);
    await sendKiriminReplyButtons(inbound.phone, reply, [{ id: "NAV_MENU", title: "Menu Utama" }], "STATUS_FOUND");
    return { ok: true, action: "STATUS_FOUND", reply };
  }

  // 12. Buat Aduan Flow (FAST_CABANG -> FAST_TEXT -> FAST_CONFIRM -> FAST_LOKASI)
  if (
    choice === "MENU_2_ADUAN_CEPAT" ||
    (session.state === "MAIN" && textLower === "1") ||
    /^(buat aduan|lapor|pengaduan)$/i.test(textLower)
  ) {
    const bh = await checkBusinessHours();
    if (!bh.allowed) {
      const reply = `⏰ ${bh.message}`;
      await sendKiriminText(inbound.phone, reply, { messageType: "OUTSIDE_HOURS" });
      return { ok: true, action: "OUTSIDE_BUSINESS_HOURS", reply };
    }
    const active = await countActiveAduanByPhone(inbound.phone);
    if (active.count > 0) {
      const reply = `ℹ️ Anda masih memiliki aduan aktif dengan ID *${active.activeId}*. Mohon tunggu hingga selesai sebelum membuat aduan baru.`;
      await sendKiriminReplyButtons(inbound.phone, reply, [
        { id: `CEK_TIKET_${active.activeId}`, title: "Cek Tiket Ini" },
        { id: "NAV_MENU", title: "Menu Utama" },
      ]);
      return { ok: true, action: "ACTIVE_LIMIT_REACHED", reply };
    }

    const cabangs = await prisma.cabang.findMany({ where: { aktif: true }, orderBy: { createdAt: "asc" } });
    await setSessionState(inbound.phone, "FAST_CABANG", {
      cabangIds: cabangs.map((c) => ({ id: c.id, nama: c.nama, kode: c.kode, wilayah: c.wilayah })),
      fails: 0,
    });
    const reply =
      `📝 *BUAT ADUAN GANGGUAN*\nPilih nomor *Cabang Pelayanan* Anda:\n\n` +
      cabangs.map((c, i) => `${i + 1}. ${c.nama}`).join("\n") +
      `\n\n_Balas dengan angka 1–${cabangs.length} atau ketik nama kecamatan Anda._`;
    await sendKiriminText(inbound.phone, reply, { messageType: "FAST_CABANG" });
    return { ok: true, action: "FAST_CABANG", reply };
  }

  if (session.state === "FAST_CABANG") {
    const list = (session.data.cabangIds as Array<{ id: string; nama: string; kode: string; wilayah: string }>) || [];
    const num = Number(textLower);
    let picked =
      Number.isInteger(num) && num >= 1 && num <= list.length ? list[num - 1] : null;
    if (!picked) {
      const resolved = await resolveCabang(inbound.text);
      if (resolved) {
        picked = { id: resolved.id, nama: resolved.nama, kode: resolved.kode, wilayah: resolved.wilayah };
      }
    }

    if (!picked) {
      const fails = Number(session.data.fails || 0) + 1;
      if (fails >= 3) {
        return { ok: true, ...(await enterAdminHandoff(inbound, "Auto-handoff 3x gagal pilih cabang", false)) };
      }
      await setSessionState(inbound.phone, "FAST_CABANG", { ...session.data, fails });
      const reply = "⚠️ Cabang tidak dikenali. Balas dengan angka `1–12` atau nama cabang/kecamatan Anda.";
      await sendKiriminText(inbound.phone, reply, { messageType: "FAST_CABANG_INVALID" });
      return { ok: true, action: "FAST_CABANG_INVALID", reply };
    }

    await setSessionState(inbound.phone, "FAST_TEXT", {
      cabangId: picked.id,
      cabangNama: picked.nama,
      wilayah: picked.wilayah,
      fails: 0,
    });
    const reply =
      `✅ Cabang dipilih: *${picked.nama}*\n\n` +
      `Silakan kirim data aduan Anda dalam *1 pesan* dengan format:\n` +
      `Nama: ...\nNo Pelanggan: ...\nKeluhan: ...\nLokasi/Patokan: ...\n\n` +
      `_Contoh: Budi Santoso, 0010082341, Pipa bocor depan rumah, Jl. Gajah Mada dekat Masjid_`;
    await sendKiriminText(inbound.phone, reply, { messageType: "FAST_TEXT_PROMPT" });
    return { ok: true, action: "FAST_TEXT", reply };
  }

  if (session.state === "FAST_TEXT") {
    // Parse labeled lines OR comma-separated fields
    const lines = inbound.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let nama = inbound.customerName || "Pelanggan";
    let noPel = "";
    let keluhan = "";
    let lokasi = "";

    const extractLabel = (re: RegExp) => {
      const found = lines.find((l) => re.test(l));
      return found ? found.replace(re, "").trim() : "";
    };

    const lNama = extractLabel(/^nama(?:\s+pelanggan)?\s*[:=-]\s*/i);
    const lNopel = extractLabel(/^(?:no\.?\s*pel(?:anggan)?|id\s*pel(?:anggan)?|nosamw)\s*[:=-]\s*/i);
    const lKeluhan = extractLabel(/^(?:keluhan|gangguan|aduan|keterangan)\s*[:=-]\s*/i);
    const lLokasi = extractLabel(/^(?:lokasi(?:\s*\/\s*patokan)?|alamat|patokan)\s*[:=-]\s*/i);

    if (lNama || lNopel || lKeluhan) {
      nama = lNama || nama;
      noPel = lNopel;
      keluhan = lKeluhan || inbound.text;
      lokasi = lLokasi || String(session.data.wilayah || "");
    } else {
      const parts = inbound.text.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 3) {
        nama = parts[0];
        noPel = parts[1];
        keluhan = parts[2];
        lokasi = parts.slice(3).join(", ") || String(session.data.wilayah || "");
      } else {
        const nopelMatch = inbound.text.match(/\b\d{5,20}\b/);
        noPel = nopelMatch ? nopelMatch[0] : "";
        keluhan = inbound.text;
        lokasi = String(session.data.wilayah || "");
      }
    }

    const nopelCheck = normalizeNoPelanggan(noPel, { allowBlank: false, minLen: 5, maxLen: 20 });
    if (!nopelCheck.valid || keluhan.length < 5) {
      const fails = Number(session.data.fails || 0) + 1;
      if (fails >= 3) {
        return { ok: true, ...(await enterAdminHandoff(inbound, "Auto-handoff 3x gagal format aduan", false)) };
      }
      await setSessionState(inbound.phone, "FAST_TEXT", { ...session.data, fails });
      const reply =
        "⚠️ Mohon sertakan *Nomor Pelanggan (5–20 digit)* dan *Keluhan minimal 5 karakter*.\n" +
        "Contoh: `Ahmad, 0010082341, Air mati sejak pagi, Dusun Tengari`";
      await sendKiriminText(inbound.phone, reply, { messageType: "FAST_TEXT_MISSING" });
      return { ok: true, action: "FAST_TEXT_MISSING", reply };
    }

    const jenis = normalizeJenisGangguan(keluhan);
    const blocking = await findMatchingBlockingPengumuman({
      cabangId: String(session.data.cabangId),
      wilayah: String(session.data.wilayah || ""),
      jenisGangguan: jenis,
    });

    const draft = {
      ...session.data,
      namaPelanggan: nama,
      noPelanggan: nopelCheck.value,
      jenisGangguan: jenis,
      keterangan: keluhan,
      lokasiDetail: lokasi,
      latitude: inbound.latitude,
      longitude: inbound.longitude,
      photoUrl: inbound.mediaUrl || null,
    };

    await setSessionState(inbound.phone, "FAST_CONFIRM", draft);

    const pengumumanWarn = blocking
      ? `📢 *Pemberitahuan Layanan:* ${blocking.judul} — ${blocking.isi}\n\n`
      : "";

    const reply =
      `${pengumumanWarn}📋 *KONFIRMASI DATA ADUAN*\n` +
      `Cabang: *${String(session.data.cabangNama || "-")}*\n` +
      `Nama: ${draft.namaPelanggan}\n` +
      `No Pelanggan: ${draft.noPelanggan}\n` +
      `Jenis: ${JENIS_GANGGUAN_LABELS[jenis]}\n` +
      `Keluhan: ${draft.keterangan}\n` +
      `Lokasi: ${draft.lokasiDetail}\n\n` +
      `Apakah data sudah benar?`;

    await sendKiriminReplyButtons(
      inbound.phone,
      reply,
      [
        { id: "FAST_CONFIRM_YES", title: "Ya, Buat Aduan" },
        { id: "FAST_ADD_LOCATION", title: "Tambah Lokasi" },
        { id: "FAST_EDIT", title: "Ubah Data" },
      ],
      "FAST_CONFIRM"
    );
    return { ok: true, action: "FAST_CONFIRM", reply };
  }

  if (session.state === "FAST_CONFIRM") {
    // Allow direct share-location while on FAST_CONFIRM
    if (inbound.latitude !== null && inbound.longitude !== null) {
      const updatedDraft = {
        ...session.data,
        latitude: inbound.latitude,
        longitude: inbound.longitude,
        lokasiDetail: inbound.locationAddress || session.data.lokasiDetail,
      };
      await setSessionState(inbound.phone, "FAST_CONFIRM", updatedDraft);
      const reply = "📍 Lokasi GPS berhasil ditambahkan! Tekan *Ya, Buat Aduan* untuk mengirim laporan.";
      await sendKiriminReplyButtons(inbound.phone, reply, [
        { id: "FAST_CONFIRM_YES", title: "Ya, Buat Aduan" },
        { id: "FAST_EDIT", title: "Ubah Data" },
      ]);
      return { ok: true, action: "FAST_LOCATION_ATTACHED", reply };
    }

    if (choice === "FAST_ADD_LOCATION") {
      await setSessionState(inbound.phone, "FAST_LOKASI", session.data);
      const reply = "📍 Silakan kirim *Share Location WhatsApp* atau ketik patokan lokasi Anda (atau ketik *lewati*).";
      await sendKiriminText(inbound.phone, reply, { messageType: "FAST_LOKASI" });
      return { ok: true, action: "FAST_LOKASI", reply };
    }

    if (choice === "FAST_EDIT") {
      await setSessionState(inbound.phone, "FAST_TEXT", {
        cabangId: session.data.cabangId,
        cabangNama: session.data.cabangNama,
        wilayah: session.data.wilayah,
        fails: 0,
      });
      const reply = "✏️ Silakan kirim ulang data aduan Anda (Nama, No Pelanggan, Keluhan, Lokasi):";
      await sendKiriminText(inbound.phone, reply, { messageType: "FAST_EDIT" });
      return { ok: true, action: "FAST_EDIT", reply };
    }

    if (choice === "FAST_CONFIRM_YES" || /^(ya|oke|ok|kirim|setuju|benar)$/i.test(textLower)) {
      try {
        const res = await createAduan({
          cabangId: String(session.data.cabangId),
          wilayah: String(session.data.wilayah || ""),
          namaPelanggan: String(session.data.namaPelanggan || inbound.customerName),
          noPelanggan: String(session.data.noPelanggan || "-"),
          noHp: inbound.phone,
          jenisGangguan: String(session.data.jenisGangguan || "LAINNYA"),
          keterangan: String(session.data.keterangan || "-"),
          lokasiDetail: String(session.data.lokasiDetail || ""),
          latitude: (session.data.latitude as number | null) ?? null,
          longitude: (session.data.longitude as number | null) ?? null,
          photoUrls: session.data.photoUrl ? [String(session.data.photoUrl)] : [],
          sumberAduan: "WHATSAPP",
          source: "WA_PELANGGAN",
          actorNama: `WhatsApp (${session.data.namaPelanggan || inbound.customerName})`,
          enforceBusinessHours: true,
          enforceActiveLimit: true,
        });
        await clearSessionState(inbound.phone);
        const reply = [
          `✅ *ADUAN BERHASIL DIBUAT*`,
          `ID Tiket: *${res.aduan.id}*`,
          `Cabang: ${res.aduan.cabang.nama}`,
          `Status: *Baru*`,
          ``,
          `Simpan ID Tiket ini untuk memantau progres penanganan. Anda akan menerima notifikasi saat status diperbarui.`,
        ].join("\n");
        await sendKiriminReplyButtons(
          inbound.phone,
          reply,
          [
            { id: `CEK_TIKET_${res.aduan.id}`, title: "Cek Tiket Ini" },
            { id: "MENU_2_STATUS", title: "Cek Status Aduan" },
            { id: "NAV_MENU", title: "Menu Utama" },
          ],
          "FAST_ADUAN_CREATED"
        );
        return { ok: true, action: "FAST_ADUAN_CREATED", reply };
      } catch (err) {
        const msg =
          err instanceof AduanDomainError
            ? err.message
            : "Maaf, terjadi kendala saat menyimpan aduan. Silakan coba lagi.";
        await clearSessionState(inbound.phone);
        await sendKiriminText(inbound.phone, `⚠️ ${msg}`, { messageType: "FAST_ADUAN_ERROR" });
        return { ok: false, action: "FAST_ADUAN_ERROR", reply: msg };
      }
    }
  }

  if (session.state === "FAST_LOKASI") {
    const updatedDraft = {
      ...session.data,
      ...(inbound.latitude !== null ? { latitude: inbound.latitude, longitude: inbound.longitude } : {}),
      ...(textLower !== "lewati" && inbound.text !== "[LOKASI_WHATSAPP]"
        ? { lokasiDetail: inbound.text }
        : {}),
    };
    await setSessionState(inbound.phone, "FAST_CONFIRM", updatedDraft);
    const reply = "✅ Lokasi disimpan. Tekan *Ya, Buat Aduan* untuk menyelesaikan laporan.";
    await sendKiriminReplyButtons(inbound.phone, reply, [
      { id: "FAST_CONFIRM_YES", title: "Ya, Buat Aduan" },
      { id: "FAST_EDIT", title: "Ubah Data" },
    ]);
    return { ok: true, action: "FAST_LOKASI_SAVED", reply };
  }

  // Default fallback: show main menu (show Hubungi Admin after 2+ confused messages)
  const confusedCount = Number(session.data.confused || 0) + 1;
  await setSessionState(inbound.phone, "MAIN", { confused: confusedCount });
  const reply = await sendPelangganMainMenu(inbound.phone, inbound.customerName, confusedCount >= 2);
  return { ok: true, action: "MAIN_MENU_GREETING", reply };
}
