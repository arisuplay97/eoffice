import { markChatWaiting } from "@/lib/chat-sla";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getWitaClockParts, normalizePhone, phoneLookupVariants } from "@/lib/phone";
import { checkAndMarkDedup, incrementRateLimit, isBlockedKey, setBlockKey } from "@/lib/rate-limit";
import { checkBusinessHours, getRuntimeSettingBool, getRuntimeSettingNumber } from "@/lib/settings";
import { extractAduanIdFromText, extractCoordinatesFromText } from "@/lib/aduan-rules";
import { sendKiriminInteractiveList, sendKiriminReplyButtons, sendKiriminMarkRead, sendKiriminText, sendKiriminTyping } from "@/lib/kirimin";
import {
  isAdminRequest,
  isBuatAduanCommand,
  isCancelCommand,
  isCekStatusCommand,
  isCekTagihanCommand,
  isInfoLayananCommand,
  isLihatFotoCommand,
  isMainMenuOpeningText,
  matchInfoLayananPage,
} from "@/lib/wa-keywords";
import { clearSessionState, getSessionState, setSessionState } from "@/lib/wa-shared";
import { handleStaffWhatsAppMessage } from "@/lib/wa-staff-flow";
import {
  FAST_STATES,
  handleAduanDraft,
  handleAwaitId,
  handleBillingInput,
  replyStatusById,
  sendLihatFoto,
  startBuatAduan,
  startCekStatus,
  startCekTagihan,
  tryStartAduanFromFreeText,
} from "@/lib/wa-customer-flow";
import { handleCustomerVirtualAssistant } from "@/lib/wa-ai-customer";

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
  kiriminMessageId: string;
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

  // "id" generik hanya diambil dari objek balasan list/tombol; data.id & body.id adalah ID pesan/event.
  const interactiveId =
    pickStr([listReply, buttonReply], ["id", "list_reply_id", "button_reply_id", "reply_id", "selected_id"]) ||
    pickStr(
      [data, contentObj, body],
      ["list_reply_id", "button_reply_id", "reply_id", "selected_id", "interactive_id"]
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

  // ID pesan Kirimin (data.message_id) dipakai untuk menandai pesan dibaca.
  const kiriminMessageId = pickStr([data, msgObj], ["message_id"]);
  const messageId =
    pickStr([data, msgObj, body], ["message_id", "wa_message_id", "msg_id", "uuid"]) ||
    crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 24);

  return {
    phone,
    customerId,
    customerName,
    channel: pickStr([body, data], ["channel"]) || "whatsapp",
    messageId,
    kiriminMessageId,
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
      OR: [{ noHp: v.normalized }, { noHp: v.localZero }, { noHp: v.plus62 }],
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

  await markChatWaiting(queue.id, now);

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

async function sendPelangganMainMenu(phone: string, customerName: string, showAdminOption = false, bodyOverride = "") {
  const useInteractive = await getRuntimeSettingBool("WHATSAPP_USE_INTERACTIVE_MENU", true);

  // Prepend active Pengumuman Layanan max once per PENGUMUMAN_REPEAT_HOURS
  let pengumumanBanner = "";
  const repeatHours = await getRuntimeSettingNumber("PENGUMUMAN_REPEAT_HOURS", 6);
  const bannerKey = `WA_PENGUMUMAN_SHOWN_${phone}`;
  const alreadyShown = Boolean(bodyOverride) || (repeatHours > 0 && (await isBlockedKey(bannerKey)));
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

  const body = bodyOverride ||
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

  // Tanda dibaca lalu indikator mengetik: tidak ditunggu, kegagalan diabaikan, sehingga tidak menambah lama balasan.
  void sendKiriminMarkRead(inbound.kiriminMessageId).finally(() =>
    sendKiriminTyping(inbound.customerId || inbound.phone)
  );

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
  // 8 digit terakhir hanya untuk mencari kandidat (format tersimpan bisa beragam);
  // peran petugas diberikan hanya bila nomor lengkapnya sama persis.
  const petugasCandidates = await prisma.petugas.findMany({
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
  const petugas = petugasCandidates.find((p) => normalizePhone(p.noHp) === v.normalized) || null;

  if (petugas) {
    const res = await handleStaffWhatsAppMessage(inbound, petugas);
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
    const [perMinRaw, perDayRaw, blockMinsRaw] = await Promise.all([
      getRuntimeSettingNumber("RATE_LIMIT_PER_MINUTE", 10),
      getRuntimeSettingNumber("RATE_LIMIT_CUSTOMER_DAILY", 15),
      getRuntimeSettingNumber("RATE_LIMIT_BLOCK_MINUTES", 3),
    ]);
    // Nilai kosong/nol dari Pengaturan tidak boleh membuat bot diam total.
    const perMin = perMinRaw >= 1 ? Math.floor(perMinRaw) : 10;
    const perDay = perDayRaw >= 1 ? Math.floor(perDayRaw) : 15;
    const blockMins = blockMinsRaw >= 1 ? Math.min(Math.floor(blockMinsRaw), 1440) : 3;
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

  // 8. Pelanggan: menu / batal
  const customerInbound = inbound;
  const handoff = (context: string) => enterAdminHandoff(inbound, context, false);
  const inDraft = FAST_STATES.includes(session.state);
  const isPlainText = !inbound.interactiveId;

  if (
    choice === "NAV_MENU" ||
    isCancelCommand(textLower) ||
    /^(menu|menu utama|home)$/.test(textLower) ||
    (!inDraft && isPlainText && isMainMenuOpeningText(inbound.text))
  ) {
    await clearSessionState(inbound.phone);
    const reply = await sendPelangganMainMenu(inbound.phone, inbound.customerName);
    return { ok: true, action: "MAIN_MENU", reply };
  }

  // 9. Hubungi Admin (di tengah draf aduan hanya lewat tombol atau kata persis)
  const wantsAdmin =
    choice === "PAY_ADMIN" ||
    /^(hubungi admin|admin|cs|operator|chat admin|customer service)$/.test(textLower) ||
    (!inDraft && isPlainText && (isAdminRequest(textLower) || (session.state === "MAIN" && textLower === "5")));
  if (wantsAdmin) {
    const bh = await checkBusinessHours();
    if (!bh.allowed) {
      const reply = `⏰ ${bh.message}\nAnda tetap dapat menggunakan layanan *Cek Status Aduan*, *Cek Tagihan*, dan *Info Layanan* 24 jam.`;
      await sendKiriminText(inbound.phone, reply, { messageType: "OUTSIDE_HOURS" });
      return { ok: true, action: "OUTSIDE_BUSINESS_HOURS", reply };
    }
    return { ok: true, ...(await enterAdminHandoff(inbound, "Permintaan Hubungi Admin", false)) };
  }

  // 10. Draf aduan berjalan: didahulukan agar isi keluhan tidak dialihkan ke menu lain
  if (inDraft) {
    return { ok: true, ...(await handleAduanDraft(customerInbound, session, handoff)) };
  }

  // 11. Tombol / list interaktif
  if (choice.startsWith("CEK_TIKET_")) {
    return { ok: true, ...(await replyStatusById(inbound.phone, inbound.interactiveId.replace(/^CEK_TIKET_/, ""))) };
  }
  if (choice.startsWith("LIHAT_FOTO_")) {
    return { ok: true, ...(await sendLihatFoto(inbound.phone, inbound.interactiveId.replace(/^LIHAT_FOTO_/, ""), session)) };
  }

  const sendInfoPage = async (pageId: string) => {
    const page = INFO_LAYANAN_PAGES[pageId];
    await setSessionState(inbound.phone, "INFO_LAYANAN_DETAIL", { page: pageId });
    const btns = [
      ...(page.showAdminBtn ? [{ id: "PAY_ADMIN", title: "Hubungi Admin" }] : []),
      { id: "MENU_5_INFO_LAYANAN", title: "Info Lainnya" },
      { id: "NAV_MENU", title: "Menu Utama" },
    ];
    await sendKiriminReplyButtons(inbound.phone, page.body, btns, "INFO_LAYANAN");
    return { ok: true, action: "INFO_LAYANAN_DETAIL", reply: page.body };
  };
  if (inbound.interactiveId in INFO_LAYANAN_PAGES) return sendInfoPage(inbound.interactiveId);

  const isMainNumber = (n: string) => session.state === "MAIN" && textLower === n;

  // 12. ID aduan di mana saja
  const directTicketId = isPlainText ? extractAduanIdFromText(inbound.text) : null;
  if (directTicketId) {
    return { ok: true, ...(await replyStatusById(inbound.phone, directTicketId)) };
  }

  // 13a. Pelanggan langsung mengirim data aduan lengkap tanpa membuka menu
  if (isPlainText) {
    const freeText = await tryStartAduanFromFreeText(customerInbound);
    if (freeText) return { ok: true, ...freeText };
  }

  // 13. Kata kunci layanan
  if (choice === "MENU_4_CEK_TAGIHAN" || isMainNumber("3") || (isPlainText && textLower !== "3" && isCekTagihanCommand(textLower))) {
    return { ok: true, ...(await startCekTagihan(inbound.phone)) };
  }
  if (isPlainText && isLihatFotoCommand(textLower)) {
    return { ok: true, ...(await sendLihatFoto(inbound.phone, "", session)) };
  }
  if (choice === "MENU_2_STATUS" || isMainNumber("2") || (isPlainText && isCekStatusCommand(textLower))) {
    return { ok: true, ...(await startCekStatus(inbound.phone)) };
  }
  {
    const infoPage = isPlainText ? matchInfoLayananPage(textLower) : null;
    if (infoPage && !isBuatAduanCommand(inbound.text)) return sendInfoPage(infoPage);
    if (choice === "MENU_5_INFO_LAYANAN" || isMainNumber("4") || (isPlainText && isInfoLayananCommand(textLower))) {
      await setSessionState(inbound.phone, "INFO_LAYANAN_MENU", {});
      const rows = Object.entries(INFO_LAYANAN_PAGES).map(([id, p]) => ({ id, title: p.title }));
      const body = "ℹ️ *INFO LAYANAN PERUMDAM TIARA*\nSilakan pilih topik informasi yang ingin Anda ketahui:";
      await sendKiriminInteractiveList(inbound.phone, body, "Pilih Info", [{ title: "Informasi Layanan", rows }], body);
      return { ok: true, action: "INFO_LAYANAN_MENU", reply: body };
    }
    if (choice === "MENU_2_ADUAN_CEPAT" || isMainNumber("1") || (isPlainText && textLower !== "1" && isBuatAduanCommand(inbound.text))) {
      return { ok: true, ...(await startBuatAduan(inbound.phone)) };
    }
  }

  // 14. Sesi yang menunggu input
  if (session.state === "BILLING_AWAIT_NOPEL") {
    return { ok: true, ...(await handleBillingInput(inbound.phone, inbound.text)) };
  }
  if (session.state === "AWAIT_ID") {
    return { ok: true, ...(await handleAwaitId(inbound.phone, inbound.text, session)) };
  }

  const confusedCount = Number(session.data.confused || 0) + 1;

  // TIARA Asisten Virtual: hanya teks bebas/media di menu awal; null = nonaktif atau AI gagal -> menu biasa.
  const ai = await handleCustomerVirtualAssistant(
    inbound.phone,
    isPlainText ? inbound.text : "",
    Boolean(inbound.mediaUrl) || inbound.latitude !== null,
    session.state,
    confusedCount
  ).catch(() => null);
  if (ai) {
    if (ai.primary === "STATUS") {
      await setSessionState(inbound.phone, "AWAIT_ID", { source: "AI_STATUS" });
    } else {
      await setSessionState(inbound.phone, "MAIN", { confused: confusedCount >= 2 ? 0 : confusedCount });
    }
    if (ai.interactiveMenu && (await getRuntimeSettingBool("WHATSAPP_USE_INTERACTIVE_MENU", true))) {
      await sendPelangganMainMenu(inbound.phone, inbound.customerName, ai.includeAdmin, ai.reply);
    } else if (ai.reply.length <= 1000) {
      await sendKiriminReplyButtons(inbound.phone, ai.reply, ai.navButtons, ai.action);
    } else {
      await sendKiriminText(inbound.phone, ai.reply, { messageType: ai.action });
    }
    return { ok: true, action: ai.action, reply: ai.reply };
  }

  // Default: tampilkan menu utama (opsi Hubungi Admin muncul setelah 2x pesan tidak dikenali)
  await setSessionState(inbound.phone, "MAIN", { ...session.data, confused: confusedCount });
  const reply = await sendPelangganMainMenu(inbound.phone, inbound.customerName, confusedCount >= 2);
  return { ok: true, action: "MAIN_MENU_GREETING", reply };
}
