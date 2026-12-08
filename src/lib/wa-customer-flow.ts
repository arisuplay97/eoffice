import { JENIS_GANGGUAN_LABELS } from "@/lib/constants";
import { buildTrackingUrl } from "@/lib/tracking";
import { JenisGangguan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { phoneLookupVariants } from "@/lib/phone";
import { checkBusinessHours } from "@/lib/settings";
import { findMatchingBlockingPengumuman, normalizeJenisGangguan, resolveCabang } from "@/lib/aduan-rules";
import {
  AduanDomainError,
  countActiveAduanByPhone,
  createAduan,
  findAduanByFlexibleId,
} from "@/lib/aduan-service";
import { sendKiriminImage, sendKiriminReplyButtons, sendKiriminText, type ReplyButton } from "@/lib/kirimin";
import { formatBillingWhatsAppReply, lookupCustomerBilling } from "@/lib/billing";
import { TIPE_DOKUMENTASI_LABELS } from "@/lib/aduan-rules";
import {
  extractAduanId,
  hasLokasiPatokan,
  inferJenisGangguanLabel,
  isAdminRelatedCustomerText,
  isAduanBackCommand,
  isCekTagihanCommand,
  isFastAddLocationCommand,
  isFastConfirmYes,
  isFastEditCommand,
  isSkipLocationText,
  normalizeNamaPelangganInput,
  normalizeNoPelangganText,
  parseFastAduanText,
} from "@/lib/wa-keywords";
import {
  buildNotFoundReply,
  buildTrackingReply,
  clearSessionState,
  setSessionState,
  type SessionData,
  type WaReply,
  type WaSession,
} from "@/lib/wa-shared";

/**
 * Alur pelanggan: buat aduan (FAST_*), cek status, lihat foto, cek tagihan.
 * Diporting dari 05_Pelanggan_Menu_Aduan.gs (V12.13), tanpa Asisten Virtual.
 */

export interface CustomerInbound {
  phone: string;
  customerName: string;
  text: string;
  interactiveId: string;
  mediaUrl: string;
  latitude: number | null;
  longitude: number | null;
  locationAddress: string;
}

type Handoff = (context: string) => Promise<WaReply>;

interface Draft extends SessionData {
  cabangId?: string;
  cabangNama?: string;
  wilayah?: string;
  namaPelanggan?: string;
  noPelanggan?: string;
  jenis?: string;
  keterangan?: string;
  lokasiDetail?: string;
  latitude?: number | null;
  longitude?: number | null;
  photoUrl?: string | null;
  fails?: number;
}

export const FAST_STATES = ["FAST_CABANG", "FAST_TEXT", "FAST_CONFIRM", "FAST_LOKASI"];

const MENU_BTN: ReplyButton = { id: "NAV_MENU", title: "Menu Utama" };
const CONFIRM_BUTTONS: ReplyButton[] = [
  { id: "FAST_CONFIRM_YES", title: "Ya, Buat Aduan" },
  { id: "FAST_ADD_LOCATION", title: "Tambah Lokasi" },
  { id: "FAST_EDIT", title: "Ubah Data" },
];

async function send(phone: string, reply: string, action: string, buttons?: ReplyButton[]): Promise<WaReply> {
  if (buttons?.length) await sendKiriminReplyButtons(phone, reply, buttons, action);
  else await sendKiriminText(phone, reply, { messageType: action });
  return { reply, action };
}

const phoneWhere = (phone: string) => {
  const v = phoneLookupVariants(phone);
  return {
    OR: [
      { noHp: v.normalized },
      { noHp: v.localZero },
      { noHp: v.plus62 },
    ],
  };
};

// ---------------------------------------------------------------------
// CEK STATUS, LIHAT FOTO, TAGIHAN
// ---------------------------------------------------------------------

export async function replyStatusById(phone: string, rawId: string): Promise<WaReply> {
  const aduan = await findAduanByFlexibleId(rawId);
  if (!aduan) {
    return send(phone, buildNotFoundReply(rawId), "STATUS_NOT_FOUND", [
      { id: "MENU_2_STATUS", title: "Cek Status Aduan" },
      MENU_BTN,
    ]);
  }
  await setSessionState(phone, "MAIN", { lastAduanId: aduan.id });
  const buttons: ReplyButton[] = [
    ...(aduan.dokumentasi.length ? [{ id: `LIHAT_FOTO_${aduan.id}`, title: "Lihat Foto" }] : []),
    { id: "MENU_2_STATUS", title: "Cek Aduan Lain" },
    MENU_BTN,
  ];
  return send(phone, buildTrackingReply(aduan, aduan.dokumentasi.length), "STATUS_BY_ID", buttons);
}

export async function startCekStatus(phone: string): Promise<WaReply> {
  const recent = await prisma.aduan.findFirst({
    where: phoneWhere(phone),
    include: { cabang: true, dokumentasi: { where: { isValid: true }, select: { id: true } } },
    orderBy: { waktuMasuk: "desc" },
  });
  if (!recent) {
    await setSessionState(phone, "AWAIT_ID", {});
    return send(
      phone,
      "🔎 *CEK STATUS ADUAN*\nSilakan ketik *ID Aduan* (contoh: `PRY7K2A`) atau *Nomor Pelanggan* Anda:",
      "AWAIT_ID"
    );
  }
  await setSessionState(phone, "AWAIT_ID", { lastAduanId: recent.id });
  const reply =
    buildTrackingReply(recent, recent.dokumentasi.length) +
    "\n\n_Untuk mengecek aduan lain, balas dengan ID Aduan atau Nomor Pelanggan Anda._";
  return send(phone, reply, "STATUS_LATEST", [
    ...(recent.dokumentasi.length ? [{ id: `LIHAT_FOTO_${recent.id}`, title: "Lihat Foto" }] : []),
    MENU_BTN,
  ]);
}

export async function handleAwaitId(phone: string, text: string, session: WaSession): Promise<WaReply> {
  const id = extractAduanId(text);
  if (id) {
    const found = await findAduanByFlexibleId(id);
    if (found) return replyStatusById(phone, found.id);
  }
  const nopel = normalizeNoPelangganText(text);
  const byNopel = nopel
    ? await prisma.aduan.findFirst({ where: { noPelanggan: nopel }, select: { id: true }, orderBy: { waktuMasuk: "desc" } })
    : null;
  if (byNopel) return replyStatusById(phone, byNopel.id);

  const fails = Number(session.data.fails || 0) + 1;
  await setSessionState(phone, "AWAIT_ID", { ...session.data, fails });
  const reply =
    fails >= 3
      ? "⚠️ Data tidak ditemukan. Ketik *Hubungi Admin* jika Anda butuh bantuan petugas, atau ketik *menu*."
      : "⚠️ ID Aduan/Nomor Pelanggan tidak ditemukan. Pastikan penulisan benar, atau ketik *menu*.";
  return send(phone, reply, "AWAIT_ID_NOT_FOUND");
}

export async function sendLihatFoto(phone: string, rawId: string, session: WaSession): Promise<WaReply> {
  const wantedId = rawId || String(session.data.lastAduanId || "");
  const aduan = wantedId
    ? await findAduanByFlexibleId(wantedId)
    : await prisma.aduan.findFirst({
        where: phoneWhere(phone),
        include: { dokumentasi: { where: { isValid: true }, orderBy: { createdAt: "desc" } } },
        orderBy: { waktuMasuk: "desc" },
      });
  if (!aduan) {
    return send(phone, "Belum ada aduan yang bisa ditampilkan fotonya. Kirim *ID Aduan* terlebih dahulu.", "LIHAT_FOTO_NO_ADUAN", [MENU_BTN]);
  }
  const docs = aduan.dokumentasi.slice(0, 5);
  if (!docs.length) {
    return send(phone, `Belum ada foto dokumentasi untuk aduan *${aduan.id}*.`, "LIHAT_FOTO_EMPTY", [MENU_BTN]);
  }
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  for (const doc of docs) {
    const url = /^https?:\/\//i.test(doc.fotoUrl) ? doc.fotoUrl : `${appUrl}${doc.fotoUrl.startsWith("/") ? "" : "/"}${doc.fotoUrl}`;
    await sendKiriminImage(phone, url, `${TIPE_DOKUMENTASI_LABELS[doc.tipeFoto]} · ${aduan.id}`);
  }
  return send(phone, `📷 ${docs.length} foto dokumentasi aduan *${aduan.id}* sudah dikirim.`, "LIHAT_FOTO_SENT", [MENU_BTN]);
}

export async function startCekTagihan(phone: string): Promise<WaReply> {
  await setSessionState(phone, "BILLING_AWAIT_NOPEL", {});
  return send(phone, "💳 *CEK TAGIHAN AIR*\nSilakan ketik *Nomor Pelanggan* Anda (contoh: `0010082341`):", "BILLING_AWAIT_NOPEL");
}

export async function handleBillingInput(phone: string, text: string): Promise<WaReply> {
  const billingRes = await lookupCustomerBilling(text);
  return send(phone, formatBillingWhatsAppReply(billingRes), "BILLING_RESULT", [MENU_BTN]);
}

// ---------------------------------------------------------------------
// BUAT ADUAN
// ---------------------------------------------------------------------

function firstMissing(d: Draft): "nama" | "noPelanggan" | "jenis" | "keterangan" | "lokasi" | null {
  if (!d.namaPelanggan) return "nama";
  if (!d.noPelanggan) return "noPelanggan";
  if (!d.jenis) return "jenis";
  if (String(d.keterangan || "").trim().length < 8) return "keterangan";
  if (!hasLokasiPatokan(d)) return "lokasi";
  return null;
}

function missingReply(d: Draft): string {
  const head = [`Cabang: ${d.cabangNama || "-"}`];
  if (d.namaPelanggan) head.push(`Nama: ${d.namaPelanggan}`);
  if (d.noPelanggan) head.push(`No Pelanggan: ${d.noPelanggan}`);
  if (d.jenis) head.push(`Jenis Gangguan: ${d.jenis}`);
  if (d.keterangan) head.push(`Keterangan: ${d.keterangan}`);
  const ask: Record<string, string[]> = {
    nama: ["Nama pelanggan/pelapor belum terisi.", "Silakan kirim nama pelanggan/pelapor."],
    noPelanggan: ["No Pelanggan belum terbaca.", "Silakan kirim No Pelanggan Anda (5–20 angka)."],
    jenis: [
      "Jenis gangguan belum terbaca.",
      "Silakan jelaskan gangguannya, contoh: *air mati*, *pipa bocor*, *air keruh*, *tekanan kecil*, *meter rusak*.",
    ],
    keterangan: ["Keluhan belum jelas.", "Silakan tulis keluhan Anda minimal 8 huruf."],
    lokasi: [
      "Lokasi/patokan belum terisi.",
      "Silakan ketik alamat/patokan lokasi, atau kirim *Share Location* WhatsApp.",
    ],
  };
  const missing = firstMissing(d) || "keterangan";
  return ["*Data aduan belum lengkap.*", "", ...head, "", ...ask[missing], "", "Ketik *kembali* untuk mundur atau *batal* untuk membatalkan."].join("\n");
}

function dataPrompt(d: Draft): string {
  return [
    `✅ Cabang dipilih: *${d.cabangNama}*`,
    "",
    "Silakan kirim data aduan Anda dalam *1 pesan*:",
    "Nama: ...",
    "No Pelanggan: ...",
    "Keluhan: ...",
    "Lokasi/Patokan: ...",
    "",
    "_Contoh: Budi Santoso, 0010082341, Pipa bocor depan rumah, Jl. Gajah Mada dekat Masjid_",
    "",
    "Ketik *kembali* untuk memilih cabang lagi.",
  ].join("\n");
}

async function sendCabangPrompt(phone: string, extra: Draft, intro: string): Promise<WaReply> {
  const cabangs = await prisma.cabang.findMany({ where: { aktif: true }, orderBy: { createdAt: "asc" } });
  await setSessionState(phone, "FAST_CABANG", {
    ...extra,
    cabangIds: cabangs.map((c) => ({ id: c.id, nama: c.nama, kode: c.kode, wilayah: c.wilayah })),
    fails: 0,
  });
  const reply =
    `${intro}\n\n` +
    cabangs.map((c, i) => `${i + 1}. ${c.nama}`).join("\n") +
    `\n\n_Balas dengan angka 1–${cabangs.length} atau ketik nama kecamatan Anda._`;
  return send(phone, reply, "FAST_CABANG");
}

async function sendConfirm(phone: string, d: Draft): Promise<WaReply> {
  const jenisEnum = normalizeJenisGangguan(d.jenis);
  const blocking = await findMatchingBlockingPengumuman({
    cabangId: String(d.cabangId),
    wilayah: String(d.wilayah || ""),
    jenisGangguan: jenisEnum,
  });
  await setSessionState(phone, "FAST_CONFIRM", { ...d, fails: 0 });
  const lokasi = [d.lokasiDetail, d.latitude && d.longitude ? "📍 GPS terlampir" : ""].filter(Boolean).join(" · ");
  const reply = [
    ...(blocking ? [`📢 *Pemberitahuan Layanan:* ${blocking.judul} — ${blocking.isi}`, ""] : []),
    "📋 *KONFIRMASI DATA ADUAN*",
    `Cabang: *${d.cabangNama || "-"}*`,
    `Nama: ${d.namaPelanggan}`,
    `No Pelanggan: ${d.noPelanggan}`,
    `Jenis: ${d.jenis}`,
    `Keluhan: ${d.keterangan}`,
    `Lokasi: ${lokasi || "-"}`,
    "",
    "Apakah data sudah benar?",
    "1. *Ya*, buat aduan",
    "2. *Tambah lokasi*",
    "3. *Ubah* data",
  ].join("\n");
  return send(phone, reply, "FAST_CONFIRM", CONFIRM_BUTTONS);
}

/** Lanjutkan draf: minta data yang kurang, arahkan ke admin, atau tampilkan konfirmasi. */
async function advanceDraft(phone: string, d: Draft, handoff: Handoff, countFail: boolean): Promise<WaReply> {
  // Tagihan / sambungan baru bukan aduan teknis: diarahkan ke Admin
  if (d.jenis === "Tagihan" || d.jenis === "Sambungan Baru" || isAdminRelatedCustomerText(String(d.keterangan || ""))) {
    return handoff("Keluhan administrasi (tagihan/sambungan) dari alur aduan");
  }
  if (firstMissing(d)) {
    const fails = Number(d.fails || 0) + (countFail ? 1 : 0);
    if (fails >= 3) return handoff("Auto-handoff 3x gagal melengkapi data aduan");
    await setSessionState(phone, "FAST_TEXT", { ...d, fails });
    return send(phone, missingReply(d), "FAST_TEXT_MISSING");
  }
  return sendConfirm(phone, d);
}

function mergeParsed(d: Draft, inbound: CustomerInbound): { draft: Draft; changed: boolean } {
  const text = inbound.text.trim();
  const isPlaceholder = /^\[(FOTO|VIDEO|LOKASI)_WHATSAPP\]$/.test(text);
  const next: Draft = { ...d };
  const before = JSON.stringify(next);

  if (inbound.latitude !== null && inbound.longitude !== null) {
    next.latitude = inbound.latitude;
    next.longitude = inbound.longitude;
    if (inbound.locationAddress && !next.lokasiDetail) next.lokasiDetail = inbound.locationAddress;
  }
  if (inbound.mediaUrl && !next.photoUrl) next.photoUrl = inbound.mediaUrl;

  if (text && !isPlaceholder) {
    const missing = firstMissing(next);
    const parsed = parseFastAduanText(text);
    const isMultiField = /[\n,;]/.test(text) || /[:=]/.test(text);
    const hasAnyData = Boolean(next.namaPelanggan || next.noPelanggan || next.keterangan);

    if (!hasAnyData || isMultiField) {
      if (parsed.nama && !next.namaPelanggan) next.namaPelanggan = parsed.nama;
      if (parsed.noPelanggan && !next.noPelanggan) next.noPelanggan = parsed.noPelanggan;
      if (parsed.jenis && !next.jenis) next.jenis = parsed.jenis;
      if (parsed.keterangan && String(next.keterangan || "").length < 8) next.keterangan = parsed.keterangan;
      if (parsed.lokasiDetail && !hasLokasiPatokan(next)) next.lokasiDetail = parsed.lokasiDetail;
    } else if (missing === "nama") {
      next.namaPelanggan = normalizeNamaPelangganInput(text) || undefined;
    } else if (missing === "noPelanggan") {
      next.noPelanggan = normalizeNoPelangganText(text) || parsed.noPelanggan || undefined;
    } else if (missing === "jenis") {
      next.jenis = inferJenisGangguanLabel(text) || undefined;
      // Sudah diminta menjelaskan dan tetap tidak dikenali: terima sebagai "Lainnya"
      // agar pelanggan tidak mentok; isi keluhan disimpan apa adanya untuk admin.
      if (!next.jenis && /[a-z]{3,}/i.test(text) && text.length >= 8) {
        next.jenis = "Lainnya";
        next.keterangan = text.substring(0, 500);
      }
      if (next.jenis && String(next.keterangan || "").length < 8) next.keterangan = text;
    } else if (missing === "keterangan") {
      next.keterangan = text;
      if (!next.jenis) next.jenis = inferJenisGangguanLabel(text) || undefined;
    } else if (missing === "lokasi") {
      next.lokasiDetail = text.substring(0, 180);
    }
  }
  return { draft: next, changed: JSON.stringify(next) !== before };
}

export async function startBuatAduan(phone: string, prefill: Draft = {}): Promise<WaReply> {
  const bh = await checkBusinessHours();
  if (!bh.allowed) return send(phone, `⏰ ${bh.message}`, "OUTSIDE_BUSINESS_HOURS");
  const active = await countActiveAduanByPhone(phone);
  if (active.count > 0) {
    const reply = `ℹ️ Anda masih memiliki aduan aktif dengan ID *${active.activeId}*. Mohon tunggu hingga selesai sebelum membuat aduan baru.`;
    return send(phone, reply, "ACTIVE_LIMIT_REACHED", [{ id: `CEK_TIKET_${active.activeId}`, title: "Cek Aduan Ini" }, MENU_BTN]);
  }
  const hasPrefill = Boolean(prefill.keterangan);
  return sendCabangPrompt(
    phone,
    prefill,
    hasPrefill
      ? "Data aduan Anda sudah kami baca. Agar masuk ke petugas yang tepat, silakan pilih *Cabang Pelayanan* Anda terlebih dahulu:"
      : "📝 *BUAT ADUAN GANGGUAN*\nPilih nomor *Cabang Pelayanan* Anda:"
  );
}

/** tryStartFastAduanFromFreeText_ : pelanggan langsung mengirim data lengkap tanpa membuka menu. */
export async function tryStartAduanFromFreeText(inbound: CustomerInbound): Promise<WaReply | null> {
  const text = inbound.text.trim();
  if (text.length < 20 || text.split(/\s+/).length < 4) return null;
  if (isCekTagihanCommand(text) || extractAduanId(text)) return null;
  const parsed = parseFastAduanText(text);
  if (!parsed.nama || parsed.nama.length < 3 || !parsed.noPelanggan || !parsed.jenis) return null;
  if (parsed.keterangan.trim().length < 8 || !hasLokasiPatokan({ lokasiDetail: parsed.lokasiDetail })) return null;
  if (parsed.jenis === "Tagihan" || parsed.jenis === "Sambungan Baru" || isAdminRelatedCustomerText(parsed.keterangan)) return null;
  return startBuatAduan(inbound.phone, {
    namaPelanggan: parsed.nama,
    noPelanggan: parsed.noPelanggan,
    jenis: parsed.jenis,
    keterangan: parsed.keterangan,
    lokasiDetail: parsed.lokasiDetail,
    latitude: inbound.latitude,
    longitude: inbound.longitude,
    photoUrl: inbound.mediaUrl || null,
  });
}

async function submitAduan(inbound: CustomerInbound, d: Draft): Promise<WaReply> {
  const jenisEnum: JenisGangguan = normalizeJenisGangguan(d.jenis);
  try {
    const res = await createAduan({
      cabangId: String(d.cabangId),
      wilayah: String(d.wilayah || ""),
      namaPelanggan: String(d.namaPelanggan || inbound.customerName),
      noPelanggan: String(d.noPelanggan || "-"),
      noHp: inbound.phone,
      jenisGangguan: jenisEnum,
      keterangan: String(d.keterangan || "-"),
      lokasiDetail: String(d.lokasiDetail || ""),
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      photoUrls: d.photoUrl ? [String(d.photoUrl)] : [],
      sumberAduan: "WHATSAPP",
      source: "WA_PELANGGAN",
      actorNama: `WhatsApp (${d.namaPelanggan || inbound.customerName})`,
      enforceBusinessHours: true,
      enforceActiveLimit: true,
    });
    await setSessionState(inbound.phone, "MAIN", { lastAduanId: res.aduan.id });
    const trackingUrl = buildTrackingUrl(res.aduan.id);
    // Teks mengikuti buildNewAduanCreatedReply_ (Apps Script V12.13), ditambah link pantau.
    const reply = [
      "✅ *Aduan Berhasil Dibuat*",
      "",
      `ID Aduan: *${res.aduan.id}*`,
      "",
      "Aduan Anda telah berhasil diterima dan tercatat di sistem.",
      "Status: 🆕 *Baru*",
      `Nama: ${res.aduan.namaPelanggan || "-"}`,
      `Cabang: ${res.aduan.cabang.nama || "-"}`,
      `Jenis: ${JENIS_GANGGUAN_LABELS[res.aduan.jenisGangguan] || "-"}`,
      "",
      "Mohon maaf atas ketidaknyamanannya. Petugas akan segera melakukan pengecekan dan penanganan.",
      "",
      ...(trackingUrl
        ? [
            "Pantau progres pengerjaan secara langsung di:",
            trackingUrl,
            "",
            "Link ini hanya dikirim sekali, mohon simpan pesan ini. Anda juga bisa memberi penilaian layanan di halaman yang sama.",
          ]
        : ["Simpan ID Aduan ini untuk tracking. Gunakan tombol *Cek Tiket Ini* untuk melihat perkembangan aduan."]),
    ].join("\n");
    return send(inbound.phone, reply, "FAST_ADUAN_CREATED", [
      { id: `CEK_TIKET_${res.aduan.id}`, title: "Cek Tiket Ini" },
      MENU_BTN,
    ]);
  } catch (err) {
    const msg = err instanceof AduanDomainError ? err.message : "Maaf, terjadi kendala saat menyimpan aduan. Silakan coba lagi.";
    await clearSessionState(inbound.phone);
    return send(inbound.phone, `⚠️ ${msg}`, "FAST_ADUAN_ERROR", [MENU_BTN]);
  }
}

/** Menangani pesan selama draf aduan berjalan; isi keluhan tidak dialihkan ke menu lain. */
export async function handleAduanDraft(inbound: CustomerInbound, session: WaSession, handoff: Handoff): Promise<WaReply> {
  const { phone } = inbound;
  const text = inbound.text.trim();
  const lower = text.toLowerCase();
  const choice = inbound.interactiveId || lower;
  const d = session.data as Draft;
  const isBack = isAduanBackCommand(choice);

  if (session.state === "FAST_CABANG") {
    if (isBack) {
      await clearSessionState(phone);
      return send(phone, "Baik, pembuatan aduan dibatalkan. Ketik *menu* untuk melihat layanan.", "FAST_BACK_TO_MENU", [MENU_BTN]);
    }
    const list = (d.cabangIds as Array<{ id: string; nama: string; kode: string; wilayah: string }>) || [];
    const num = Number(lower);
    let picked = Number.isInteger(num) && num >= 1 && num <= list.length ? list[num - 1] : null;
    if (!picked) {
      const resolved = await resolveCabang(text);
      if (resolved) picked = { id: resolved.id, nama: resolved.nama, kode: resolved.kode, wilayah: resolved.wilayah };
    }
    if (!picked) {
      const fails = Number(d.fails || 0) + 1;
      if (fails >= 3) return handoff("Auto-handoff 3x gagal pilih cabang");
      await setSessionState(phone, "FAST_CABANG", { ...d, fails });
      return send(phone, `⚠️ Cabang tidak dikenali. Balas dengan angka 1–${list.length || 12} atau nama cabang/kecamatan Anda.`, "FAST_CABANG_INVALID");
    }
    const { cabangIds: _omit, ...rest } = d;
    void _omit;
    const next: Draft = { ...rest, cabangId: picked.id, cabangNama: picked.nama, wilayah: picked.wilayah, fails: 0 };
    if (!next.keterangan && !next.namaPelanggan) {
      await setSessionState(phone, "FAST_TEXT", next);
      return send(phone, dataPrompt(next), "FAST_TEXT");
    }
    return advanceDraft(phone, next, handoff, false);
  }

  if (session.state === "FAST_TEXT") {
    if (isBack) {
      const { cabangId: _c, cabangNama: _n, wilayah: _w, ...rest } = d;
      void _c; void _n; void _w;
      return sendCabangPrompt(phone, rest, "Silakan pilih kembali *Cabang Pelayanan* Anda:");
    }
    const { draft, changed } = mergeParsed(d, inbound);
    return advanceDraft(phone, draft, handoff, !changed);
  }

  if (session.state === "FAST_LOKASI") {
    if (isBack || isSkipLocationText(lower)) return sendConfirm(phone, d);
    const next: Draft = { ...d };
    if (inbound.latitude !== null && inbound.longitude !== null) {
      next.latitude = inbound.latitude;
      next.longitude = inbound.longitude;
      if (inbound.locationAddress) next.lokasiDetail = inbound.locationAddress;
    } else if (text && !/^\[(FOTO|VIDEO|LOKASI)_WHATSAPP\]$/.test(text)) {
      next.lokasiDetail = text.substring(0, 180);
    }
    return sendConfirm(phone, next);
  }

  // FAST_CONFIRM
  if (inbound.latitude !== null && inbound.longitude !== null) {
    return sendConfirm(phone, {
      ...d,
      latitude: inbound.latitude,
      longitude: inbound.longitude,
      lokasiDetail: d.lokasiDetail || inbound.locationAddress || "",
    });
  }
  if (isBack || isFastEditCommand(choice)) {
    const next: Draft = { cabangId: d.cabangId, cabangNama: d.cabangNama, wilayah: d.wilayah, fails: 0 };
    await setSessionState(phone, "FAST_TEXT", next);
    return send(phone, "✏️ Silakan kirim ulang data aduan Anda (Nama, No Pelanggan, Keluhan, Lokasi/Patokan) dalam 1 pesan.", "FAST_EDIT");
  }
  if (isFastAddLocationCommand(choice)) {
    await setSessionState(phone, "FAST_LOKASI", d);
    return send(phone, "📍 Silakan kirim *Share Location WhatsApp* atau ketik patokan lokasi Anda (atau ketik *lewati*).", "FAST_LOKASI");
  }
  if (isFastConfirmYes(choice) || /^(kirim|setuju|benar|betul|sudah benar)$/.test(lower)) {
    if (firstMissing(d)) return advanceDraft(phone, d, handoff, false);
    return submitAduan(inbound, d);
  }
  if (/^(tidak|tdk|bukan|salah|belum)$/.test(lower)) {
    return send(phone, "Baik. Pilih *Ubah Data* untuk memperbaiki, *Tambah Lokasi* untuk melengkapi lokasi, atau ketik *batal*.", "FAST_CONFIRM_NO", CONFIRM_BUTTONS);
  }
  return send(
    phone,
    "Data aduan Anda masih menunggu konfirmasi. Balas *1/Ya* untuk membuat aduan, *2* untuk tambah lokasi, *3* untuk ubah data, atau *batal*.",
    "FAST_CONFIRM_WAIT",
    CONFIRM_BUTTONS
  );
}
