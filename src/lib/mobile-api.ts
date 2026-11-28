import { prisma } from "@/lib/prisma";
import {
  AduanDomainError,
  createAduan,
  findAduanByFlexibleId,
} from "@/lib/aduan-service";
import {
  formatWitaDateTime,
  isValidIndonesianMobile,
  normalizePhone,
} from "@/lib/phone";
import { checkRateLimit, incrementRateLimit } from "@/lib/rate-limit";
import { getRuntimeSettingNumber } from "@/lib/settings";
import { TIPE_DOKUMENTASI_LABELS } from "@/lib/aduan-rules";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import { lookupCustomerBilling } from "@/lib/billing";

/**
 * Tiara Mobile API V12.13 Drop-in Compatible Dispatcher
 * Mendukung 100% kontrak 12_Mobile_API.gs (getCabangList, submitAduan, trackAduan, registerDevice)
 * + bonus actions (getPengumuman, getMeta, cekTagihan)
 */

export const MOBILE_API_ACTIONS = new Set([
  "getCabangList",
  "submitAduan",
  "trackAduan",
  "registerDevice",
  "getPengumuman",
  "getMeta",
  "cekTagihan",
  "sendChat",
  "getChatHistory",
]);

export function isMobileApiAction(action: unknown): action is string {
  return typeof action === "string" && MOBILE_API_ACTIONS.has(action);
}

export interface MobileApiResponse {
  success: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function ok(data: Record<string, unknown> = {}): MobileApiResponse {
  return { success: true, data };
}

function fail(code: string, message: string): MobileApiResponse {
  return { success: false, error: { code, message } };
}

export function buildMobileCorsHeaders(origin?: string | null): Record<string, string> {
  const allowedEnv = (process.env.ALLOWED_ORIGINS || "*").trim();
  const allowOrigin =
    allowedEnv === "*"
      ? "*"
      : origin && allowedEnv.split(",").map((s) => s.trim()).includes(origin)
      ? origin
      : "*";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
    "Cross-Origin-Resource-Policy": "cross-origin",
  };
}

function toAbsoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const base = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  return base ? `${base}${url.startsWith("/") ? "" : "/"}${url}` : url;
}

/**
 * Action 1: getCabangList — returns ordered 1-based cabang list matching V12.13
 */
export async function handleMobileGetCabangList(): Promise<MobileApiResponse> {
  const rows = await prisma.cabang.findMany({
    where: { aktif: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, kode: true, nama: true, wilayah: true, kontak: true },
  });

  return ok({
    cabang: rows.map((c, idx) => ({
      id: idx + 1,
      cabangId: c.id,
      kode: c.kode,
      nama: c.nama,
      wilayah: c.wilayah,
      kontak: c.kontak || null,
    })),
  });
}

/**
 * Action 2: submitAduan — exact V12.13 validation + anti-spam rate limits
 */
export async function handleMobileSubmitAduan(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const phoneRaw = String(payload.phone ?? payload.noHp ?? "").trim();
  const namaPelanggan = String(payload.namaPelanggan ?? "").trim();
  const noPelanggan = String(payload.noPelanggan ?? "").trim();
  const jenisGangguan = String(payload.jenisGangguan ?? "").trim();
  const keterangan = String(payload.keterangan ?? "").trim();
  const cabang = String(payload.cabang ?? payload.cabangId ?? "").trim();
  const lokasiDetail = String(payload.lokasiDetail ?? "").trim();

  // Check required fields
  const missing: string[] = [];
  if (!phoneRaw) missing.push("phone");
  if (!namaPelanggan) missing.push("namaPelanggan");
  if (!noPelanggan) missing.push("noPelanggan");
  if (!jenisGangguan) missing.push("jenisGangguan");
  if (!keterangan) missing.push("keterangan");
  if (!cabang) missing.push("cabang");

  if (missing.length > 0) {
    return fail("VALIDATION_ERROR", `Field wajib belum lengkap: ${missing.join(", ")}`);
  }

  const normalizedPhone = normalizePhone(phoneRaw);
  if (!isValidIndonesianMobile(normalizedPhone)) {
    return fail("VALIDATION_ERROR", "Nomor HP tidak valid.");
  }

  // Length caps matching 12_Mobile_API.gs
  if (
    namaPelanggan.length > 100 ||
    noPelanggan.length > 30 ||
    jenisGangguan.length > 60 ||
    keterangan.length > 1000 ||
    lokasiDetail.length > 300
  ) {
    return fail("VALIDATION_ERROR", "Isi salah satu field terlalu panjang.");
  }

  // Paired coordinate validation
  const rawLat = payload.lat !== undefined && payload.lat !== "" ? payload.lat : payload.latitude;
  const rawLng = payload.lng !== undefined && payload.lng !== "" ? payload.lng : payload.longitude;
  const hasLat = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== "";
  const hasLng = rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== "";

  if (hasLat !== hasLng) {
    return fail("VALIDATION_ERROR", "Koordinat harus berisi lat dan lng sekaligus.");
  }

  let lat: number | null = null;
  let lng: number | null = null;
  if (hasLat && hasLng) {
    lat = Number(rawLat);
    lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return fail("VALIDATION_ERROR", "Koordinat tidak valid.");
    }
  }

  // Verify cabang exists strictly in active Cabang list
  const cabangExists = await prisma.cabang.findFirst({
    where: {
      aktif: true,
      OR: [
        { nama: { equals: cabang, mode: "insensitive" } },
        { kode: { equals: cabang, mode: "insensitive" } },
        { id: cabang },
      ],
    },
  });
  if (!cabangExists) {
    return fail("VALIDATION_ERROR", "Cabang tidak dikenal. Ambil daftar cabang dari getCabangList.");
  }

  // Anti-spam rate limits (check before write, bump on success)
  const [maxPerPhone, maxGlobal] = await Promise.all([
    getRuntimeSettingNumber("MOBILE_SUBMIT_MAX_PER_PHONE", 3),
    getRuntimeSettingNumber("MOBILE_SUBMIT_MAX_GLOBAL_PER_HOUR", 60),
  ]);

  const phoneKey = `MOBILE_SUBMIT_PHONE_${normalizedPhone}`;
  const globalKey = "MOBILE_SUBMIT_GLOBAL";
  const [phoneCheck, globalCheck] = await Promise.all([
    checkRateLimit(phoneKey, maxPerPhone),
    checkRateLimit(globalKey, maxGlobal),
  ]);

  if (!phoneCheck.allowed) {
    return fail(
      "RATE_LIMITED",
      "Terlalu banyak aduan dari nomor ini. Coba lagi beberapa jam lagi."
    );
  }
  if (!globalCheck.allowed) {
    return fail("RATE_LIMITED", "Layanan sedang sibuk. Coba lagi beberapa saat lagi.");
  }

  // Optional photo URLs / base64
  const photoUrls: string[] = [];
  if (typeof payload.fotoUrl === "string" && payload.fotoUrl.trim()) {
    photoUrls.push(payload.fotoUrl.trim());
  }
  if (typeof payload.fotoBase64 === "string" && payload.fotoBase64.trim()) {
    photoUrls.push(payload.fotoBase64.trim());
  }
  if (Array.isArray(payload.dokumentasi)) {
    for (const item of payload.dokumentasi) {
      if (typeof item === "string" && item.trim()) photoUrls.push(item.trim());
      else if (item && typeof item === "object") {
        const u = (item as Record<string, unknown>).fotoUrl || (item as Record<string, unknown>).url;
        if (typeof u === "string" && u.trim()) photoUrls.push(u.trim());
      }
    }
  }

  try {
    const result = await createAduan({
      cabangId: cabangExists.id,
      wilayah: cabangExists.wilayah,
      namaPelanggan,
      noPelanggan,
      noHp: normalizedPhone,
      jenisGangguan,
      keterangan,
      lokasiDetail: lokasiDetail || undefined,
      latitude: lat,
      longitude: lng,
      sumberAduan: "APLIKASI",
      photoUrls,
      source: "APP_PELANGGAN",
      actorNama: `Tiara Mobile (${namaPelanggan})`,
      enforceBusinessHours: true,
      enforceActiveLimit: true,
      enforcePengumumanBlock: false,
    });

    // Bump rate limits on success (6h phone, 1h global)
    await Promise.all([
      incrementRateLimit(phoneKey, 6 * 3600),
      incrementRateLimit(globalKey, 3600),
    ]);

    return ok({
      id: result.aduan.id,
      status: STATUS_LABELS[result.aduan.status] || result.aduan.status,
      cabang: result.aduan.cabang.nama,
      createdAt: formatWitaDateTime(result.aduan.waktuMasuk),
    });
  } catch (err) {
    if (err instanceof AduanDomainError) {
      return fail(err.code, err.message);
    }
    console.error("[mobile-api] submitAduan error:", err);
    return fail("SERVER_ERROR", "Gagal membuat aduan. Coba lagi.");
  }
}

/**
 * Action 3: trackAduan — STRICTLY NON-PII response matching V12.13
 */
export async function handleMobileTrackAduan(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const id = String(payload.id ?? "").trim();
  if (!id) {
    return fail("VALIDATION_ERROR", "id wajib diisi.");
  }

  const maxLookupFail = await getRuntimeSettingNumber("MOBILE_LOOKUP_MAX_FAIL_PER_HOUR", 300);
  const failKey = "MOBILE_LOOKUP_FAIL";
  const failCheck = await checkRateLimit(failKey, maxLookupFail);
  if (!failCheck.allowed) {
    return fail("RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi beberapa saat lagi.");
  }

  if (id.length > 40) {
    await incrementRateLimit(failKey, 3600);
    return fail("NOT_FOUND", "Aduan tidak ditemukan.");
  }

  const aduan = await findAduanByFlexibleId(id);
  if (!aduan) {
    await incrementRateLimit(failKey, 3600);
    return fail("NOT_FOUND", "Aduan tidak ditemukan.");
  }

  // Strictly non-PII projection: NO namaPelanggan, NO noHp, NO noPelanggan, NO alamat/keterangan, NO petugas name/caption
  return ok({
    id: aduan.id,
    status: STATUS_LABELS[aduan.status] || aduan.status,
    jenisGangguan: JENIS_GANGGUAN_LABELS[aduan.jenisGangguan] || aduan.jenisGangguan,
    cabang: aduan.cabang.nama,
    createdAt: formatWitaDateTime(aduan.waktuMasuk),
    completedAt: aduan.waktuSelesai ? formatWitaDateTime(aduan.waktuSelesai) : null,
    statusLogs: aduan.statusLogs.slice(0, 50).map((log) => ({
      waktu: formatWitaDateTime(log.waktu),
      status: STATUS_LABELS[log.statusBaru] || log.statusBaru,
    })),
    dokumentasi: aduan.dokumentasi
      .filter((d) => Boolean(d.fotoUrl))
      .slice(0, 5)
      .map((d) => {
        const abs = toAbsoluteUrl(d.fotoUrl);
        return {
          jenis: TIPE_DOKUMENTASI_LABELS[d.tipeFoto] || d.tipeFoto,
          waktu: formatWitaDateTime(d.createdAt),
          fotoUrl: abs,
          link: abs,
        };
      }),
  });
}

/**
 * Action 4: registerDevice — Bind FCM token server-side via Ticket ID possession
 */
export async function handleMobileRegisterDevice(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const id = String(payload.id ?? "").trim();
  const fcmToken = String(payload.fcmToken ?? "").trim();
  const platform = String(payload.platform ?? "").trim().slice(0, 20) || null;

  if (!id || !fcmToken) {
    return fail("VALIDATION_ERROR", "id dan fcmToken wajib diisi.");
  }
  if (id.length > 40 || fcmToken.length > 4096) {
    return fail("VALIDATION_ERROR", "Format id atau fcmToken tidak valid.");
  }

  const maxLookupFail = await getRuntimeSettingNumber("MOBILE_LOOKUP_MAX_FAIL_PER_HOUR", 300);
  const failKey = "MOBILE_LOOKUP_FAIL";
  const failCheck = await checkRateLimit(failKey, maxLookupFail);
  if (!failCheck.allowed) {
    return fail("RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi beberapa saat lagi.");
  }

  const aduan = await findAduanByFlexibleId(id);
  const phone = normalizePhone(aduan?.noHp || "");
  if (!aduan || !phone) {
    await incrementRateLimit(failKey, 3600);
    return fail("NOT_FOUND", "Aduan tidak ditemukan.");
  }

  await prisma.deviceToken.upsert({
    where: { phone },
    update: { fcmToken, platform },
    create: { phone, fcmToken, platform },
  });

  return ok({});
}

/**
 * Bonus Action 5: getPengumuman — Active service announcements for Mobile App banner
 */
export async function handleMobileGetPengumuman(): Promise<MobileApiResponse> {
  const now = new Date();
  const rows = await prisma.pengumumanLayanan.findMany({
    where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
    include: { cabang: { select: { nama: true, kode: true } } },
    orderBy: { mulai: "desc" },
    take: 10,
  });

  return ok({
    pengumuman: rows.map((p) => ({
      id: p.id,
      judul: p.judul,
      isi: p.isi,
      cabang: p.cabang?.nama || "Semua Cabang",
      wilayahTerdampak: p.wilayahTerdampak || "Semua Wilayah",
      mulai: formatWitaDateTime(p.mulai),
      selesai: formatWitaDateTime(p.selesai),
      cegahAduan: p.cegahAduan,
    })),
  });
}

/**
 * Bonus Action 6: getMeta — Cabang + Jenis Gangguan metadata for Mobile App dropdowns
 */
export async function handleMobileGetMeta(): Promise<MobileApiResponse> {
  const cabangRes = await handleMobileGetCabangList();
  return ok({
    cabang: cabangRes.data?.cabang ?? [],
    jenisGangguan: Object.entries(JENIS_GANGGUAN_LABELS).map(([key, label]) => ({
      key,
      label,
    })),
  });
}

/**
 * Bonus Action 7: cekTagihan — Proxy PDAM Billing API
 */
export async function handleMobileCekTagihan(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const noPelanggan = String(payload.noPelanggan ?? payload.nosamw ?? "").trim();
  if (!noPelanggan) {
    return fail("VALIDATION_ERROR", "noPelanggan wajib diisi.");
  }
  const res = await lookupCustomerBilling(noPelanggan);
  if (!res.ok) {
    return fail(res.status, res.message);
  }
  return ok(res as unknown as Record<string, unknown>);
}

/**
 * Bonus Action 8: sendChat — Customer chat from Tiara Mobile App -> CRM Inbox (channel: MOBILE)
 */
export async function handleMobileSendChat(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const phoneRaw = String(payload.phone ?? payload.noHp ?? "").trim();
  const nama = String(payload.namaPelanggan ?? payload.nama ?? "Pelanggan Mobile").trim();
  const rawMessage = String(payload.message ?? payload.pesan ?? "").trim();
  const mediaUrlRaw = String(
    payload.mediaUrl ?? payload.fotoUrl ?? payload.videoUrl ?? payload.attachmentUrl ?? ""
  ).trim();
  const mediaUrl = mediaUrlRaw || null;
  const aduanId = payload.aduanId ? String(payload.aduanId).trim() : null;

  if (!phoneRaw || (!rawMessage && !mediaUrl)) {
    return fail("VALIDATION_ERROR", "phone dan message atau mediaUrl wajib diisi.");
  }

  const isVideo = mediaUrl ? /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl) : false;
  const message = rawMessage || (isVideo ? "[Video Pelanggan]" : "[Foto Pelanggan]");

  const normalized = normalizePhone(phoneRaw) || phoneRaw.replace(/[^0-9]/g, "");
  const queueKey = `mobile:${normalized}`;
  const now = new Date();

  const queue = await prisma.chatAdminQueue.upsert({
    where: { phone: queueKey },
    update: {
      nama,
      channel: "MOBILE",
      status: "OPEN",
      ...(aduanId ? { aduanId } : {}),
      context: "Tiara Mobile App",
      lastCustomerMessage: message.slice(0, 500),
      lastCustomerAt: now,
      unreadCount: { increment: 1 },
    },
    create: {
      phone: queueKey,
      nama,
      channel: "MOBILE",
      status: "OPEN",
      aduanId,
      context: "Tiara Mobile App",
      lastCustomerMessage: message.slice(0, 500),
      lastCustomerAt: now,
      unreadCount: 1,
    },
  });

  const saved = await prisma.crmMessage.create({
    data: {
      queueId: queue.id,
      sender: "CUSTOMER",
      message: message.slice(0, 2000),
      mediaUrl,
      createdAt: now,
    },
  });

  return ok({
    queueId: queue.id,
    messageId: saved.id,
    createdAt: saved.createdAt.toISOString(),
  });
}

/**
 * Bonus Action 9: getChatHistory — Read Tiara Mobile conversation history
 */
export async function handleMobileGetChatHistory(
  payload: Record<string, unknown>
): Promise<MobileApiResponse> {
  const phoneRaw = String(payload.phone ?? payload.noHp ?? "").trim();
  if (!phoneRaw) {
    return fail("VALIDATION_ERROR", "phone wajib diisi.");
  }
  const normalized = normalizePhone(phoneRaw) || phoneRaw.replace(/[^0-9]/g, "");
  const queueKey = `mobile:${normalized}`;

  const queue = await prisma.chatAdminQueue.findUnique({
    where: { phone: queueKey },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        take: 100,
      },
    },
  });

  return ok({
    queueId: queue?.id || null,
    status: queue?.status || "NONE",
    messages: (queue?.messages || []).map((m) => ({
      id: m.id,
      sender: m.sender,
      message: m.message,
      mediaUrl: m.mediaUrl,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

/**
 * Master Router matching routeMobileApiRequest_(body) in 12_Mobile_API.gs
 */
export async function routeMobileApiRequest(
  body: Record<string, unknown>
): Promise<MobileApiResponse> {
  const action = String(body.action ?? "").trim();
  // Support both nested { action, payload: {...} } and flat { action, ... }
  const payload =
    body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : body;

  try {
    switch (action) {
      case "getCabangList":
        return await handleMobileGetCabangList();
      case "submitAduan":
        return await handleMobileSubmitAduan(payload);
      case "trackAduan":
        return await handleMobileTrackAduan(payload);
      case "registerDevice":
        return await handleMobileRegisterDevice(payload);
      case "getPengumuman":
        return await handleMobileGetPengumuman();
      case "getMeta":
        return await handleMobileGetMeta();
      case "cekTagihan":
        return await handleMobileCekTagihan(payload);
      case "sendChat":
        return await handleMobileSendChat(payload);
      case "getChatHistory":
        return await handleMobileGetChatHistory(payload);
      default:
        return fail("VALIDATION_ERROR", `Action tidak dikenal: ${action}`);
    }
  } catch (err) {
    console.error("[mobile-api] route error:", err);
    return fail("SERVER_ERROR", "Terjadi kesalahan internal server.");
  }
}
