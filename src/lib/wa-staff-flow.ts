import { Prisma, StatusAduan, TipeDokumentasi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatWitaDateTime, phoneLookupVariants } from "@/lib/phone";
import {
  AduanDomainError,
  findAduanByFlexibleId,
  updateAduanStatus,
  uploadAduanDocumentation,
} from "@/lib/aduan-service";
import { sendKiriminInteractiveList, type ReplyButton } from "@/lib/kirimin";
import { JENIS_GANGGUAN_LABELS, PRIORITAS_LABELS, STATUS_LABELS } from "@/lib/constants";
import { calculateSlaInfo } from "@/lib/sla";
import { callSharedAi, fixUnbalancedWhatsAppBold, getAiConfig, type AiMessage, type AiResult } from "@/lib/ai";
import {
  aduanNameMatches,
  buildPetugasPhotoTarget,
  extractAduanId,
  extractCustomerNameFromCaption,
  extractCustomerRefs,
  inferPetugasIntent,
  isCancelCommand,
  normalizeAduanIdHyphen,
  normalizeCaptionMatchText,
  normalizeInputStatusLabel,
  normalizePetugasStatusTypos,
  type JenisFotoLabel,
  type PetugasPhotoTarget,
  type StatusLabel,
} from "@/lib/wa-keywords";
import {
  buildTrackingReply,
  clearSessionState,
  getSessionState,
  sendWaReply,
  setSessionState,
  STATUS_LABEL_TO_ENUM,
  witaPeriodStart,
  type WaReply,
  type SessionData,
  type WaSession,
} from "@/lib/wa-shared";

/**
 * Alur WhatsApp Petugas, Admin Pusat, dan Direksi (termasuk Tanya Asisten Virtual).
 * Diporting dari 07_Petugas_Flow_Dokumentasi.gs, 08_Admin_Petugas_Notifikasi.gs,
 * dan menu monitoring 06_AsistenVirtual_Direksi_AI.gs (V12.13).
 */

export interface StaffInbound {
  phone: string;
  text: string;
  interactiveId: string;
  mediaUrl: string;
  mediaCaption: string;
}

export interface StaffPetugas {
  id: string;
  nama: string;
  noHp: string;
  role: string;
  cabangId: string;
  cabang: { id: string; kode: string; nama: string; wilayah: string };
}

interface Ctx {
  phone: string;
  petugas: StaffPetugas;
  isAdmin: boolean;
  /** Pesan asli (atau perintah hasil terjemahan tombol/list). */
  message: string;
  lower: string;
  mediaUrl: string;
  session: WaSession;
}

const ACTIVE_WHERE: Prisma.AduanWhereInput = {
  status: { notIn: [StatusAduan.SELESAI, StatusAduan.BATAL] },
};

const MENU_PETUGAS_BTN: ReplyButton[] = [{ id: "PETUGAS_MENU", title: "Menu Petugas" }];

const JENIS_FOTO_TO_TIPE: Record<JenisFotoLabel, TipeDokumentasi> = {
  "Foto Respons": TipeDokumentasi.FOTO_RESPONS,
  "Foto Sebelum": TipeDokumentasi.FOTO_SEBELUM,
  "Foto Proses": TipeDokumentasi.FOTO_PROSES,
  "Foto Selesai": TipeDokumentasi.FOTO_SELESAI,
  "Foto Lainnya": TipeDokumentasi.FOTO_PROSES,
};

const isMenuWord = (lower: string) => ["menu", "menu utama", "petugas menu"].includes(lower);
const isGreeting = (lower: string) => ["halo", "hallo", "hi", "start", "/start"].includes(lower);

/** Terjemahkan ID tombol/list menjadi perintah teks seperti di Apps Script. */
export function staffInteractiveToCommand(id: string): string {
  const raw = String(id || "").trim();
  if (!raw) return "";
  const u = raw.toUpperCase();
  const rest = (prefix: string) => raw.slice(prefix.length);

  if (u === "PETUGAS_MENU") return "petugas menu";
  if (u === "PETUGAS_DAFTAR") return "petugas daftar";
  if (u.startsWith("PETUGAS_DAFTAR_PAGE_")) return `petugas daftar page ${rest("PETUGAS_DAFTAR_PAGE_")}`;
  if (u === "PETUGAS_CARI") return "petugas cari";
  if (u === "PETUGAS_UPDATE") return "petugas update";
  if (u === "PETUGAS_FOTO") return "petugas foto";
  if (u.startsWith("PETUGAS_STATUS_")) return `petugas status ${rest("PETUGAS_STATUS_")}`;
  if (u.startsWith("PETUGAS_FOTO_TYPE_")) return `petugas foto jenis ${rest("PETUGAS_FOTO_TYPE_")}`;
  if (u.startsWith("PETUGAS_UPDATE_")) return `petugas update ${rest("PETUGAS_UPDATE_")}`;
  if (u.startsWith("PETUGAS_FOTO_")) return `petugas foto ${rest("PETUGAS_FOTO_")}`;

  if (u === "ADMIN_MENU") return "admin menu";
  if (u === "ADMIN_ALL") return "admin semua";
  if (u === "ADMIN_CABANG") return "admin cabang";
  if (u === "ADMIN_CARI") return "admin cari";
  if (u === "ADMIN_REKAP" || u === "ADMIN_REKAP_HARI_INI") return "admin rekap";
  if (u === "ADMIN_PENGUMUMAN") return "admin pengumuman";
  if (u === "ADMIN_PENGUMUMAN_LIHAT") return "admin pengumuman lihat";
  if (u === "ADMIN_PENGUMUMAN_BUAT") return "admin pengumuman buat";
  if (u === "ADMIN_PENGUMUMAN_EDIT") return "admin pengumuman edit";
  if (u === "ADMIN_PENGUMUMAN_NONAKTIF") return "admin pengumuman nonaktif";
  if (u.startsWith("ADMIN_PENGUMUMAN_EDIT_ID_")) return `admin pengumuman edit id ${rest("ADMIN_PENGUMUMAN_EDIT_ID_")}`;
  if (u.startsWith("ADMIN_ALL_PAGE_")) return `admin semua page ${rest("ADMIN_ALL_PAGE_")}`;
  if (u.startsWith("ADMIN_CABANG_PAGE_")) return `admin cabang page ${rest("ADMIN_CABANG_PAGE_").replace(/_/g, " ")}`;
  if (u.startsWith("ADMIN_CABANG_")) return `admin cabang ${rest("ADMIN_CABANG_")}`;

  if (u === "DIREKSI_MENU") return "direksi menu";
  if (u === "DIREKSI_RINGKASAN") return "1";
  if (u === "DIREKSI_PERHATIAN") return "2";
  if (u === "DIREKSI_SLA") return "3";
  if (u === "DIREKSI_ANALISIS") return "4";
  if (u === "DIREKSI_AI") return "5";
  if (u.startsWith("DIREKSI_CABANG_")) return rest("DIREKSI_CABANG_");
  return "";
}

// =====================================================================
// QUERY HELPERS
// =====================================================================

const STATUS_SORT: Partial<Record<StatusAduan, number>> = {
  BARU: 1,
  DIRESPONS: 2,
  PROSES: 2,
  DALAM_PENGERJAAN: 2,
  KENDALA: 2,
  DITUNDA: 3,
};

async function listActiveAduan(cabangId: string | null, limit: number, offset = 0) {
  const rows = await prisma.aduan.findMany({
    where: { ...ACTIVE_WHERE, ...(cabangId ? { cabangId } : {}) },
    include: { cabang: { select: { nama: true } } },
    orderBy: { waktuMasuk: "desc" },
  });
  rows.sort((a, b) => (STATUS_SORT[a.status] || 9) - (STATUS_SORT[b.status] || 9));
  return rows.slice(offset, offset + limit);
}

type ActiveAduan = Awaited<ReturnType<typeof listActiveAduan>>[number];

const scopeCabangId = (ctx: Ctx) => (ctx.isAdmin ? null : ctx.petugas.cabangId);

function canAccess(ctx: Ctx, aduan: { cabangId: string }) {
  return ctx.isAdmin || aduan.cabangId === ctx.petugas.cabangId;
}

async function detectCabangFromText(text: string, ctx: Ctx) {
  if (!ctx.isAdmin) return ctx.petugas.cabang;
  const clean = normalizeCaptionMatchText(text);
  const words = clean.split(" ");
  const all = await prisma.cabang.findMany({ where: { aktif: true } });
  all.sort((a, b) => b.nama.length - a.nama.length);
  for (const c of all) {
    const key = normalizeCaptionMatchText(c.nama.replace(/^cabang\s+/i, ""));
    if ((key && clean.includes(key)) || words.includes(c.kode.toLowerCase())) return c;
  }
  return null;
}

async function findActiveByRefs(ctx: Ctx, refs: ReturnType<typeof extractCustomerRefs>, cabangId: string | null) {
  const or: Prisma.AduanWhereInput[] = [];
  for (const phone of refs.phones) {
    const v = phoneLookupVariants(phone);
    or.push({ noHp: v.normalized }, { noHp: v.localZero }, { noHp: v.plus62 });
    if (v.last8.length >= 8) or.push({ noHp: { endsWith: v.last8 } });
  }
  for (const nopel of refs.noPelangganList) or.push({ noPelanggan: nopel });
  if (!or.length) return [];
  return prisma.aduan.findMany({
    where: {
      ...ACTIVE_WHERE,
      ...(cabangId ? { cabangId } : ctx.isAdmin ? {} : { cabangId: ctx.petugas.cabangId }),
      OR: or,
    },
    include: { cabang: { select: { nama: true } } },
    orderBy: { waktuMasuk: "desc" },
    take: 10,
  });
}

async function findActiveByName(queryName: string, cabangId: string) {
  const rows = await prisma.aduan.findMany({
    where: { ...ACTIVE_WHERE, cabangId },
    include: { cabang: { select: { nama: true } } },
    orderBy: { waktuMasuk: "desc" },
  });
  return rows.filter((a) => aduanNameMatches(a.namaPelanggan, queryName)).slice(0, 10);
}

// =====================================================================
// PETUGAS: BALASAN
// =====================================================================

function petugasMenuText(ctx: Ctx): string {
  return [
    "👷 *Menu Petugas SIAGA TIARA*",
    "",
    `Halo, *${ctx.petugas.nama || "Petugas"}*.`,
    `Cabang: *${ctx.isAdmin ? "Semua Cabang" : ctx.petugas.cabang.nama}*`,
    "",
    "Pilih menu:",
    "1. *Daftar Aduan*",
    "2. *Cari Aduan*",
    "",
    "Untuk ubah status aduan, kirim *FOTO dokumentasi*.",
    "Di pesan foto, tulis salah satu format berikut:",
    "*ID Aduan respon*",
    "*ID Aduan selesai*",
    "",
    "Contoh:",
    "*PRBKT3Q respon*",
    "*PRBKT3Q selesai*",
    "",
    "Bisa juga pakai No HP pelanggan atau No Pelanggan:",
    "*081907941188 respon*",
    "*081907941188 selesai*",
    "",
    "Catatan:",
    "Chat biasa tanpa foto tidak mengubah status aduan.",
  ].join("\n");
}

async function sendPetugasMenu(ctx: Ctx, action = "PETUGAS_MENU", prefix = ""): Promise<WaReply> {
  const body = (prefix ? `${prefix}\n\n` : "") + petugasMenuText(ctx);
  await sendKiriminInteractiveList(
    ctx.phone,
    body,
    "Pilih Menu",
    [
      {
        title: "Menu Petugas",
        rows: [
          { id: "PETUGAS_DAFTAR", title: "1. Daftar Aduan", description: "Aduan aktif cabang" },
          { id: "PETUGAS_CARI", title: "2. Cari Aduan", description: "Buka aduan dengan ID" },
        ],
      },
    ],
    body
  );
  return { reply: body, action };
}

function aduanListLines(d: ActiveAduan, no: number, withCabang: boolean): string[] {
  const lines = [`${no}. *${d.id}*`];
  if (withCabang) lines.push(`Cabang: ${d.cabang.nama}`);
  lines.push(`Status/Prioritas: ${STATUS_LABELS[d.status]} / ${PRIORITAS_LABELS[d.prioritas]}`);
  lines.push(`Pelanggan: ${d.namaPelanggan || "-"}${d.noPelanggan ? ` • NoPel: ${d.noPelanggan}` : ""}`);
  if (d.noHp && !/^(fb|ig):/i.test(d.noHp)) lines.push(`No HP: ${d.noHp}`);
  lines.push(`Jenis: ${JENIS_GANGGUAN_LABELS[d.jenisGangguan]}`);
  if (d.keterangan) lines.push(`Ket: ${d.keterangan.substring(0, 120)}`);
  if (d.lokasiDetail) lines.push(`Lokasi: ${d.lokasiDetail.substring(0, 100)}`);
  if (d.linkMaps) lines.push(`Maps: ${d.linkMaps}`);
  lines.push("");
  return lines;
}

function candidatesReply(
  label: string,
  cabangNama: string,
  list: ActiveAduan[],
  target: PetugasPhotoTarget | null
): string {
  const lines = [
    target ? "Ditemukan beberapa aduan aktif yang cocok." : "Ditemukan beberapa aduan aktif yang mirip.",
    "",
    `Data dicari: *${label || "-"}*`,
    `Cabang: *${cabangNama || "-"}*`,
  ];
  if (target) {
    lines.push(`Status tujuan: *${target.autoFinish ? "Selesai" : target.autoStatus || target.label}*`);
    lines.push("", "Balas nomor pilihan atau ID Aduan yang benar. Setelah itu bot akan minta foto dokumentasi.", "");
  } else {
    lines.push("", "Balas nomor aduan yang benar:", "");
  }
  list.forEach((d, idx) => {
    lines.push(
      `${idx + 1}. *${d.id}* - ${d.namaPelanggan || "-"} - ${JENIS_GANGGUAN_LABELS[d.jenisGangguan]} - ${STATUS_LABELS[d.status]}`
    );
    const refInfo = [];
    if (d.noPelanggan) refInfo.push(`No Pel: ${d.noPelanggan}`);
    if (d.noHp && !/^(fb|ig):/i.test(d.noHp)) refInfo.push(`No HP: ${d.noHp}`);
    if (refInfo.length) lines.push(`   ${refInfo.join(" | ")}`);
    if (d.lokasiDetail) lines.push(`   Lokasi: ${d.lokasiDetail.substring(0, 80)}`);
  });
  lines.push("");
  if (target) {
    lines.push("Kalau ingin batal, ketik *batal* atau *menu*.");
  } else {
    lines.push("Catatan: aduan yang sudah *Selesai/Batal* tidak ditampilkan.");
    lines.push("Kalau ragu, kirim ulang FOTO. Di pesan foto, tulis *ID Aduan*.");
  }
  return lines.join("\n");
}

// =====================================================================
// PETUGAS: AKSI
// =====================================================================

async function openAduan(ctx: Ctx, rawId: string, menuBtn: ReplyButton = MENU_PETUGAS_BTN[0]): Promise<WaReply> {
  const id = normalizeAduanIdHyphen(rawId);
  const d = await findAduanByFlexibleId(id);
  if (!d) {
    return sendWaReply(ctx.phone, `ID aduan tidak ditemukan: *${id || "-"}*`, "PETUGAS_ADUAN_NOT_FOUND", [menuBtn]);
  }
  if (!canAccess(ctx, d)) {
    return sendWaReply(ctx.phone, "Aduan ini bukan cabang Anda.", "PETUGAS_ADUAN_FORBIDDEN", [menuBtn]);
  }
  await setSessionState(ctx.phone, "PETUGAS_VIEW_ADUAN", { id: d.id });
  const reply =
    buildTrackingReply(d, d.dokumentasi.length) +
    `\n\nUntuk ubah status, kirim *FOTO dokumentasi*. Di pesan foto tulis: *${d.id} respon* atau *${d.id} selesai*.`;
  return sendWaReply(ctx.phone, reply, "PETUGAS_STATUS_BY_ID", [
    { id: `PETUGAS_UPDATE_${d.id}`, title: "Update Status" },
    { id: `PETUGAS_FOTO_${d.id}`, title: "Upload Foto" },
    menuBtn,
  ]);
}

async function loadAccessibleAduan(ctx: Ctx, rawId: string) {
  const d = await findAduanByFlexibleId(normalizeAduanIdHyphen(rawId));
  return d && canAccess(ctx, d) ? d : null;
}

async function selectAduanForUpdate(ctx: Ctx, rawId: string): Promise<WaReply> {
  const aduan = await loadAccessibleAduan(ctx, rawId);
  if (!aduan) {
    await clearSessionState(ctx.phone);
    return sendWaReply(ctx.phone, "Aduan tidak ditemukan atau bukan cabang Anda.", "PETUGAS_UPDATE_INVALID_ID", MENU_PETUGAS_BTN);
  }
  await setSessionState(ctx.phone, "PETUGAS_UPDATE_STATUS", { id: aduan.id });
  const body = [
    "🛠️ *Update Status Aduan*",
    "",
    `ID Aduan: *${aduan.id}*`,
    `Status saat ini: *${STATUS_LABELS[aduan.status]}*`,
    `Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`,
    "",
    "Pilih status baru. Status *Respons* dan *Selesai* wajib foto.",
  ].join("\n");
  const rows = [
    { id: "PETUGAS_STATUS_DIRESPONS", title: "Respons", description: "Wajib Foto Respons" },
    { id: "PETUGAS_STATUS_PROSES", title: "Pengerjaan", description: "Aduan mulai dikerjakan" },
    { id: "PETUGAS_STATUS_KENDALA", title: "Kendala", description: "Ada kendala alat/bahan/lokasi" },
    { id: "PETUGAS_STATUS_SELESAI", title: "Selesai", description: "Wajib Foto Selesai" },
    { id: "PETUGAS_STATUS_DITUNDA", title: "Ditunda", description: "Butuh pengecekan/koordinasi" },
    { id: "PETUGAS_STATUS_BATAL", title: "Batal", description: "Aduan dibatalkan/tidak valid" },
  ];
  const fallback = `${body}\n\nBalas salah satu: *respon*, *pengerjaan*, *kendala*, *selesai*, *ditunda*, *batal*.`;
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Status", [{ title: "Status Aduan", rows }], fallback);
  return { reply: fallback, action: "PETUGAS_STATUS_MENU" };
}

async function selectAduanForFoto(ctx: Ctx, rawId: string): Promise<WaReply> {
  const aduan = await loadAccessibleAduan(ctx, rawId);
  if (!aduan) {
    await clearSessionState(ctx.phone);
    return sendWaReply(ctx.phone, "Aduan tidak ditemukan atau bukan cabang Anda.", "PETUGAS_FOTO_INVALID_ID", MENU_PETUGAS_BTN);
  }
  await setSessionState(ctx.phone, "PETUGAS_FOTO_TYPE", { id: aduan.id });
  const body = [
    "📷 *Upload Foto Bukti*",
    "",
    `ID Aduan: *${aduan.id}*`,
    `Status: *${STATUS_LABELS[aduan.status]}*`,
    `Jenis: ${JENIS_GANGGUAN_LABELS[aduan.jenisGangguan]}`,
    "",
    "Pilih jenis foto.",
  ].join("\n");
  const rows = [
    { id: "PETUGAS_FOTO_TYPE_RESPONS", title: "Foto Respons", description: "Bukti cek awal/lokasi" },
    { id: "PETUGAS_FOTO_TYPE_SEBELUM", title: "Foto Sebelum", description: "Kondisi awal" },
    { id: "PETUGAS_FOTO_TYPE_PROSES", title: "Foto Proses", description: "Saat ditangani" },
    { id: "PETUGAS_FOTO_TYPE_SELESAI", title: "Foto Selesai", description: "Dokumentasi akhir penanganan" },
    { id: "PETUGAS_FOTO_TYPE_LAINNYA", title: "Foto Lainnya", description: "Dokumentasi tambahan" },
  ];
  const fallback = `${body}\n\nBalas: *foto respons*, *foto sebelum*, *foto proses*, *foto selesai*, atau *foto lainnya*.`;
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Jenis", [{ title: "Jenis Foto", rows }], fallback);
  return { reply: fallback, action: "PETUGAS_FOTO_TYPE_MENU" };
}

async function chooseFotoType(ctx: Ctx, jenisFoto: JenisFotoLabel): Promise<WaReply> {
  const id = String(ctx.session.data.id || "");
  const aduan = id ? await loadAccessibleAduan(ctx, id) : null;
  if (!aduan) {
    await clearSessionState(ctx.phone);
    return sendWaReply(
      ctx.phone,
      "ID aduan tidak ditemukan dari sesi. Silakan ulangi Upload Foto.",
      "PETUGAS_FOTO_NO_SESSION",
      MENU_PETUGAS_BTN
    );
  }
  const isRespons = jenisFoto === "Foto Respons";
  const isFinal = jenisFoto === "Foto Selesai";
  await setSessionState(ctx.phone, "PETUGAS_AWAIT_PHOTO", {
    id: aduan.id,
    jenisFoto,
    autoStatus: isRespons ? "Dalam Pengerjaan" : "",
    autoFinish: isFinal,
  });
  const reply = [
    "📷 Silakan kirim foto sekarang.",
    "",
    `ID Aduan: *${aduan.id}*`,
    `Jenis Foto: *${jenisFoto}*`,
    isRespons ? "Setelah foto diterima, status berubah menjadi *Dalam Pengerjaan*." : "",
    isFinal ? "Setelah foto diterima, aduan ditutup sebagai *Selesai*." : "",
    "",
    "Kirim 1 foto saja dulu. Kalau ingin batal, ketik *batal*.",
  ]
    .filter((x, i, arr) => x !== "" || arr[i - 1] !== "")
    .join("\n");
  return sendWaReply(ctx.phone, reply, "PETUGAS_AWAIT_PHOTO", MENU_PETUGAS_BTN);
}

function statusUpdatedReply(
  ctx: Ctx,
  aduan: { id: string; status: StatusAduan; waktuMasuk: Date; waktuRespons: Date | null; waktuSelesai: Date | null; slaJam: number },
  oldStatus: StatusAduan
): string {
  const lines = [
    "✅ Status aduan berhasil diupdate.",
    "",
    `ID Aduan: *${aduan.id}*`,
    `Status lama: *${STATUS_LABELS[oldStatus]}*`,
    `Status baru: *${STATUS_LABELS[aduan.status]}*`,
    "",
    `Diupdate oleh: ${ctx.petugas.nama || "-"}`,
  ];
  if (aduan.status === StatusAduan.SELESAI) {
    const sla = calculateSlaInfo(aduan);
    lines.push("", `SLA: *${sla.statusLabel}*`, `Durasi: ${sla.durasiText}`, sla.selisihText);
    lines.push("Terima kasih telah berkontribusi dalam menjaga kelancaran layanan air kepada pelanggan.");
  }
  return lines.join("\n");
}

async function sendStatusUpdated(ctx: Ctx, aduanId: string, oldStatus: StatusAduan): Promise<WaReply> {
  const fresh = await prisma.aduan.findUnique({ where: { id: aduanId } });
  if (!fresh) return sendWaReply(ctx.phone, `ID aduan tidak ditemukan: *${aduanId}*`, "PETUGAS_UPDATE_NOT_FOUND");
  await setSessionState(ctx.phone, "PETUGAS_VIEW_ADUAN", { id: fresh.id });
  return sendWaReply(ctx.phone, statusUpdatedReply(ctx, fresh, oldStatus), "PETUGAS_UPDATE_STATUS_OK", [
    { id: `PETUGAS_FOTO_${fresh.id}`, title: "Upload Foto" },
    { id: "PETUGAS_UPDATE", title: "Update Lagi" },
    MENU_PETUGAS_BTN[0],
  ]);
}

/** handlePetugasUpdateStatus_ : Respons dan Selesai wajib foto. */
async function updateStatusFromMenu(ctx: Ctx, rawId: string, status: "" | StatusLabel, catatan: string): Promise<WaReply> {
  const id = normalizeAduanIdHyphen(rawId);
  if (!id) {
    return sendWaReply(ctx.phone, "ID aduan tidak ditemukan dari sesi. Silakan ulangi Update Status.", "PETUGAS_UPDATE_NO_ID", MENU_PETUGAS_BTN);
  }
  if (!status) {
    return sendWaReply(ctx.phone, "Status tidak valid. Silakan ulangi Update Status.", "PETUGAS_UPDATE_NO_STATUS", MENU_PETUGAS_BTN);
  }
  const aduan = await findAduanByFlexibleId(id);
  if (!aduan) {
    return sendWaReply(ctx.phone, `ID aduan tidak ditemukan: *${id}*`, "PETUGAS_UPDATE_NOT_FOUND", MENU_PETUGAS_BTN);
  }
  if (!canAccess(ctx, aduan)) {
    return sendWaReply(ctx.phone, "Aduan ini bukan cabang Anda.", "PETUGAS_UPDATE_FORBIDDEN", MENU_PETUGAS_BTN);
  }

  if (status === "Direspons") {
    await setSessionState(ctx.phone, "PETUGAS_AWAIT_PHOTO", {
      id: aduan.id,
      jenisFoto: "Foto Respons",
      autoStatus: "Dalam Pengerjaan",
      catatan,
    });
    const reply = [
      "Silakan kirim *Foto Respons / Cek Awal* sebagai bukti petugas sudah menuju/cek lokasi.",
      "",
      `ID Aduan: *${aduan.id}*`,
      "",
      "Setelah foto diterima, status berubah menjadi *Dalam Pengerjaan*.",
      "Kalau ingin batal, ketik *batal*.",
    ].join("\n");
    return sendWaReply(ctx.phone, reply, "PETUGAS_RESPONS_NEED_PHOTO", MENU_PETUGAS_BTN);
  }
  if (status === "Selesai") {
    await setSessionState(ctx.phone, "PETUGAS_AWAIT_PHOTO", { id: aduan.id, jenisFoto: "Foto Selesai", autoFinish: true });
    const reply = [
      "Silakan kirim foto selesai untuk menutup aduan ini.",
      "",
      `ID Aduan: *${aduan.id}*`,
      "",
      "Setelah foto diterima, aduan ditutup sebagai *Selesai*.",
    ].join("\n");
    return sendWaReply(ctx.phone, reply, "PETUGAS_SELESAI_NEED_PHOTO", MENU_PETUGAS_BTN);
  }

  try {
    await updateAduanStatus({
      aduanId: aduan.id,
      status: STATUS_LABEL_TO_ENUM[status],
      catatan,
      actorNama: ctx.petugas.nama,
      source: "WA_PETUGAS",
      lockedCabangId: scopeCabangId(ctx),
    });
  } catch (err) {
    const msg = err instanceof AduanDomainError ? err.message : "Status belum berhasil diubah. Silakan coba lagi.";
    return sendWaReply(ctx.phone, `⚠️ ${msg}`, "PETUGAS_UPDATE_FAILED", MENU_PETUGAS_BTN);
  }
  return sendStatusUpdated(ctx, aduan.id, aduan.status);
}

interface PhotoPlan {
  id: string;
  jenisFoto: JenisFotoLabel;
  autoStatus: "" | StatusLabel;
  catatan: string;
}

/** handlePetugasReceivePhoto_ (PETUGAS_CONFIRM_AFTER_PHOTO tidak aktif: status langsung berubah). */
async function receivePhoto(ctx: Ctx, plan: PhotoPlan, mediaUrl: string): Promise<WaReply> {
  const aduan = await loadAccessibleAduan(ctx, plan.id);
  if (!aduan) {
    await clearSessionState(ctx.phone);
    return sendWaReply(ctx.phone, "Aduan tidak ditemukan atau bukan cabang Anda.", "PETUGAS_FOTO_INVALID_ID", MENU_PETUGAS_BTN);
  }

  let autoTransitionedTo: StatusAduan | null = null;
  try {
    const res = await uploadAduanDocumentation({
      aduanId: aduan.id,
      tipeFoto: JENIS_FOTO_TO_TIPE[plan.jenisFoto],
      remoteUrl: mediaUrl,
      caption: plan.catatan,
      actorNama: ctx.petugas.nama,
      source: "WA_PETUGAS",
      lockedCabangId: scopeCabangId(ctx),
    });
    autoTransitionedTo = res.autoTransitionedTo;
  } catch (err) {
    const cause = err instanceof Error ? err.message : "media tidak terbaca dari webhook.";
    const reply = ["Foto belum berhasil disimpan.", "", `Penyebab: ${cause}`, "", "Silakan kirim ulang fotonya."].join("\n");
    return sendWaReply(ctx.phone, reply, "PETUGAS_FOTO_SAVE_FAILED", MENU_PETUGAS_BTN);
  }
  await clearSessionState(ctx.phone);

  if (plan.jenisFoto === "Foto Selesai") {
    return sendStatusUpdated(ctx, aduan.id, aduan.status);
  }

  const desired: "" | StatusLabel = plan.autoStatus || (plan.jenisFoto === "Foto Respons" ? "Direspons" : "");
  if (desired) {
    const target = STATUS_LABEL_TO_ENUM[desired];
    const current = autoTransitionedTo || aduan.status;
    if (current !== target) {
      try {
        await updateAduanStatus({
          aduanId: aduan.id,
          status: target,
          catatan: `${plan.jenisFoto} diterima. ${plan.catatan}`.trim(),
          actorNama: ctx.petugas.nama,
          source: "WA_PETUGAS",
          lockedCabangId: scopeCabangId(ctx),
        });
      } catch (err) {
        const msg = err instanceof AduanDomainError ? err.message : "status belum berhasil diubah.";
        return sendWaReply(
          ctx.phone,
          `✅ Foto tersimpan untuk *${aduan.id}*, tetapi ${msg}`,
          "PETUGAS_FOTO_SAVED_STATUS_FAILED",
          MENU_PETUGAS_BTN
        );
      }
    }
    return sendStatusUpdated(ctx, aduan.id, aduan.status);
  }

  const reply = [
    "✅ Foto berhasil disimpan.",
    "",
    `ID Aduan: *${aduan.id}*`,
    `Jenis Foto: *${plan.jenisFoto}*`,
    "",
    "Status aduan tidak otomatis diubah.",
  ].join("\n");
  return sendWaReply(ctx.phone, reply, "PETUGAS_FOTO_SAVED", MENU_PETUGAS_BTN);
}

/** preparePetugasAwaitPhotoFromText_ : perintah teks tanpa foto tidak mengubah status. */
async function awaitPhotoFromText(
  ctx: Ctx,
  aduan: { id: string; namaPelanggan: string; noPelanggan: string },
  target: PetugasPhotoTarget,
  catatan: string
): Promise<WaReply> {
  await setSessionState(ctx.phone, "PETUGAS_AWAIT_PHOTO", {
    id: aduan.id,
    jenisFoto: target.jenisFoto,
    autoFinish: target.autoFinish,
    autoStatus: target.autoStatus,
    catatan,
  });
  const reply = [
    `Aduan ditemukan: *${aduan.id}*`,
    `Pelanggan: *${aduan.namaPelanggan || "-"}*`,
    aduan.noPelanggan ? `No Pelanggan: *${aduan.noPelanggan}*` : "",
    `Status tujuan: *${target.autoFinish ? "Selesai" : target.autoStatus || target.label}*`,
    "",
    "Status belum diubah karena belum ada foto dokumentasi.",
    "",
    "Silakan kirim *FOTO* sekarang.",
    "Di pesan foto boleh dikosongkan.",
    "",
    "Ketik *batal* jika tidak jadi.",
  ]
    .filter((x, i, arr) => x !== "" || arr[i - 1] !== "")
    .join("\n");
  return sendWaReply(ctx.phone, reply, "PETUGAS_TEXT_STATUS_NEED_PHOTO", MENU_PETUGAS_BTN);
}

function pickCandidateId(ctx: Ctx): string {
  const byId = extractAduanId(ctx.message);
  if (byId) return byId;
  const m = ctx.lower.match(/^0*([1-9]|10)$/);
  const candidates = (ctx.session.data.candidates as Array<{ id: string }> | undefined) || [];
  return m && candidates[Number(m[1]) - 1] ? candidates[Number(m[1]) - 1].id : "";
}

/** handlePetugasCaptionPhotoSelection_ dan handlePetugasTextNeedPhotoSelection_ */
async function handleCandidateSelection(ctx: Ctx, withStoredPhoto: boolean): Promise<WaReply> {
  if (isMenuWord(ctx.lower)) {
    await clearSessionState(ctx.phone);
    return sendPetugasMenu(ctx);
  }
  const selectedId = pickCandidateId(ctx);
  if (!selectedId) {
    return sendWaReply(
      ctx.phone,
      "Balas nomor pilihan yang benar, atau kirim ID aduan. Ketik *batal* untuk membatalkan.",
      "PETUGAS_WAIT_SELECTION",
      MENU_PETUGAS_BTN
    );
  }
  const data = ctx.session.data;
  const aduan = await loadAccessibleAduan(ctx, selectedId);
  await clearSessionState(ctx.phone);
  if (!aduan) {
    return sendWaReply(ctx.phone, "Aduan tidak ditemukan atau bukan cabang Anda.", "PETUGAS_SELECTION_INVALID", MENU_PETUGAS_BTN);
  }
  if (aduan.status === StatusAduan.SELESAI || aduan.status === StatusAduan.BATAL) {
    return sendWaReply(
      ctx.phone,
      `Aduan *${aduan.id}* sudah berstatus *${STATUS_LABELS[aduan.status]}*, jadi tidak bisa diproses sebagai aduan aktif.`,
      "PETUGAS_SELECTION_ALREADY_CLOSED",
      MENU_PETUGAS_BTN
    );
  }

  if (withStoredPhoto) {
    const mediaUrl = String(data.mediaUrl || ctx.mediaUrl || "");
    if (!mediaUrl) {
      return sendWaReply(
        ctx.phone,
        `Foto sebelumnya tidak terbaca. Kirim ulang FOTO dengan pesan foto: *${aduan.id} respon* atau *${aduan.id} selesai*.`,
        "PETUGAS_SELECTION_NO_MEDIA",
        MENU_PETUGAS_BTN
      );
    }
    return receivePhoto(
      ctx,
      {
        id: aduan.id,
        jenisFoto: (data.jenisFoto as JenisFotoLabel) || "Foto Selesai",
        autoStatus: (data.autoStatus as StatusLabel) || "",
        catatan: String(data.caption || ""),
      },
      mediaUrl
    );
  }
  return awaitPhotoFromText(ctx, aduan, data.target as PetugasPhotoTarget, String(data.catatan || ""));
}

/** handlePetugasSemiAiCommand_ : pesan berisi ID aduan + maksud status/foto. */
async function handleCommandWithId(ctx: Ctx): Promise<WaReply | null> {
  const id = extractAduanId(ctx.message);
  if (!id) return null;
  const hasMedia = Boolean(ctx.mediaUrl);
  const intent = inferPetugasIntent(ctx.message, hasMedia);
  if (!intent) return null;

  const aduan = await findAduanByFlexibleId(id);
  if (!aduan) {
    return sendWaReply(ctx.phone, `ID aduan tidak ditemukan: *${id}*`, "PETUGAS_SEMI_AI_NOT_FOUND", MENU_PETUGAS_BTN);
  }
  if (!canAccess(ctx, aduan)) {
    return sendWaReply(ctx.phone, "Aduan ini bukan cabang Anda.", "PETUGAS_SEMI_AI_FORBIDDEN", MENU_PETUGAS_BTN);
  }

  const target = intent.status ? buildPetugasPhotoTarget(intent.status) : null;
  if (hasMedia) {
    const jenisFoto: JenisFotoLabel =
      target?.jenisFoto ||
      intent.jenisFoto ||
      (intent.status === "Selesai" ? "Foto Selesai" : intent.status === "Direspons" ? "Foto Respons" : "Foto Lainnya");
    const autoStatus: "" | StatusLabel =
      target?.autoStatus || (jenisFoto === "Foto Respons" || intent.status === "Direspons" ? "Dalam Pengerjaan" : "");
    return receivePhoto(ctx, { id: aduan.id, jenisFoto, autoStatus, catatan: intent.catatan }, ctx.mediaUrl);
  }
  if (target) return awaitPhotoFromText(ctx, aduan, target, intent.catatan);

  if (intent.action === "foto") {
    const jenis = intent.jenisFoto || "Foto Lainnya";
    await setSessionState(ctx.phone, "PETUGAS_AWAIT_PHOTO", {
      id: aduan.id,
      jenisFoto: jenis,
      autoFinish: jenis === "Foto Selesai",
      autoStatus: jenis === "Foto Respons" ? "Dalam Pengerjaan" : "",
      catatan: intent.catatan,
    });
    const reply = [
      "Baik, kirim foto untuk aduan ini.",
      "",
      `ID Aduan: *${aduan.id}*`,
      `Jenis Foto: *${jenis}*`,
      "",
      "Kalau batal, ketik *batal*.",
    ].join("\n");
    return sendWaReply(ctx.phone, reply, "PETUGAS_SEMI_AI_AWAIT_PHOTO", MENU_PETUGAS_BTN);
  }
  return null;
}

const toCandidates = (list: ActiveAduan[]) => list.map((d) => ({ id: d.id }));

/** handlePetugasPhotoCaptionWithoutId_ dan handlePetugasNoIdTextStatusCommand_ */
async function handleCommandWithoutId(ctx: Ctx): Promise<WaReply | null> {
  if (extractAduanId(ctx.message)) return null;
  const hasMedia = Boolean(ctx.mediaUrl);
  const text = ctx.message.trim();
  if (!text || /^\[(FOTO|VIDEO)_WHATSAPP\]$/.test(text)) return null;

  const intent = inferPetugasIntent(text, hasMedia);
  if (!intent || !intent.status) return null;
  const target = buildPetugasPhotoTarget(intent.status);
  if (!target) return null;

  const refs = extractCustomerRefs(text);
  const hasRefs = refs.phones.length > 0 || refs.noPelangganList.length > 0;
  const cabang = await detectCabangFromText(text, ctx);
  const cabangNama = cabang ? cabang.nama : "Semua Cabang";
  const exampleLines = ["*PRY7K2A respon*", "*PRY7K2A selesai*"];

  if (hasMedia && !cabang && !hasRefs) {
    const reply = [
      "Foto diterima, tapi cabang belum terbaca.",
      "",
      "Di pesan foto tanpa ID, tulis salah satu data pelanggan: nama, No HP, atau No Pelanggan.",
      `Contoh: *${target.contoh}*`,
      "",
      "Lebih aman: di pesan foto tulis ID Aduan, contoh: *PRY7K2A respon*.",
    ].join("\n");
    return sendWaReply(ctx.phone, reply, "PETUGAS_CAPTION_PHOTO_NEED_CABANG", MENU_PETUGAS_BTN);
  }

  let label = "";
  let matches: ActiveAduan[] = [];
  if (hasRefs) {
    label = refs.labels.join(" / ");
    matches = await findActiveByRefs(ctx, refs, cabang ? cabang.id : null);
  } else {
    // Tanpa foto, pencarian nama hanya untuk format "cabang, nama status"
    if (!hasMedia && !text.includes(",")) return null;
    const nameCabang = cabang || ctx.petugas.cabang;
    const queryName = extractCustomerNameFromCaption(text, [
      nameCabang.nama,
      nameCabang.nama.replace(/^cabang\s+/i, ""),
      nameCabang.kode,
    ]);
    if (!queryName || queryName.length < 2) {
      if (!hasMedia) return null;
      const reply = [
        "Foto diterima, tapi data pelanggan belum terbaca jelas.",
        "",
        "Contoh pesan foto:",
        `*${target.contoh}*`,
        "",
        "Atau di pesan foto gunakan ID Aduan:",
        "*PRY7K2A respon*",
      ].join("\n");
      return sendWaReply(ctx.phone, reply, "PETUGAS_CAPTION_PHOTO_NEED_NAME", MENU_PETUGAS_BTN);
    }
    label = `Nama ${queryName}`;
    matches = await findActiveByName(queryName, nameCabang.id);
  }

  if (matches.length === 0) {
    const reply = hasMedia
      ? [
          `Aduan aktif dengan data *${label}* ${cabang ? `di *${cabang.nama}* ` : ""}tidak ditemukan.`,
          "",
          "Aduan yang sudah *Selesai/Batal* memang tidak dimunculkan.",
          "",
          "Mohon kirim ulang FOTO. Di pesan foto, tulis ID Aduan, contoh:",
          exampleLines[0],
        ]
      : [
          `Perintah terbaca, tapi aduan aktif dengan data *${label}* ${cabang ? `di *${cabang.nama}* ` : ""}tidak ditemukan.`,
          "",
          "Status belum diubah karena foto tetap wajib.",
          "",
          "Mohon kirim *FOTO*. Di pesan foto, tulis *ID Aduan*, contoh:",
          ...exampleLines,
        ];
    return sendWaReply(ctx.phone, reply.join("\n"), "PETUGAS_NO_ID_NO_ACTIVE_MATCH", MENU_PETUGAS_BTN);
  }

  if (matches.length === 1) {
    if (hasMedia) {
      return receivePhoto(
        ctx,
        { id: matches[0].id, jenisFoto: target.jenisFoto, autoStatus: target.autoStatus, catatan: text },
        ctx.mediaUrl
      );
    }
    return awaitPhotoFromText(ctx, matches[0], target, text);
  }

  if (hasMedia) {
    await setSessionState(ctx.phone, "PETUGAS_SELECT_PHOTO_ADUAN_BY_NAME", {
      jenisFoto: target.jenisFoto,
      autoFinish: target.autoFinish,
      autoStatus: target.autoStatus,
      caption: text,
      mediaUrl: ctx.mediaUrl,
      candidates: toCandidates(matches),
    });
    return sendWaReply(ctx.phone, candidatesReply(label, cabangNama, matches, null), "PETUGAS_CAPTION_PHOTO_MULTIPLE_MATCH", MENU_PETUGAS_BTN);
  }
  await setSessionState(ctx.phone, "PETUGAS_SELECT_TEXT_ADUAN_NEED_PHOTO", {
    target,
    catatan: text,
    candidates: toCandidates(matches),
  });
  return sendWaReply(ctx.phone, candidatesReply(label, cabangNama, matches, target), "PETUGAS_NO_ID_TEXT_MULTIPLE_MATCH", MENU_PETUGAS_BTN);
}

async function sendAduanPicker(ctx: Ctx, action: "update" | "foto"): Promise<WaReply> {
  const list = await listActiveAduan(scopeCabangId(ctx), 10);
  if (!list.length) {
    const reply =
      action === "update"
        ? "Tidak ada aduan aktif yang bisa diupdate untuk cabang ini."
        : "Tidak ada aduan aktif untuk upload foto bukti.";
    return sendWaReply(ctx.phone, reply, action === "update" ? "PETUGAS_UPDATE_EMPTY" : "PETUGAS_FOTO_EMPTY", MENU_PETUGAS_BTN);
  }
  await setSessionState(ctx.phone, "PETUGAS_SELECT_ADUAN", { action });
  const body =
    action === "update" ? "Pilih aduan yang ingin diupdate statusnya." : "Pilih aduan untuk upload foto bukti.";
  const prefix = action === "update" ? "PETUGAS_UPDATE_" : "PETUGAS_FOTO_";
  const rows = list.map((d) => ({
    id: `${prefix}${d.id}`,
    title: d.id,
    description: `${STATUS_LABELS[d.status]} • ${d.namaPelanggan}`.substring(0, 72),
  }));
  const fallback =
    `${body}\n\n` +
    list.map((d, i) => `${i + 1}. *${d.id}* - ${d.namaPelanggan} - ${STATUS_LABELS[d.status]}`).join("\n") +
    "\n\nBalas dengan *ID Aduan*.";
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Aduan", [{ title: "Aduan Aktif", rows }], fallback);
  return { reply: fallback, action: action === "update" ? "PETUGAS_UPDATE_LIST" : "PETUGAS_FOTO_LIST" };
}

const STATUS_CODE_MAP: Record<string, StatusLabel> = {
  DIRESPONS: "Direspons",
  DIRESPON: "Direspons",
  RESPONS: "Direspons",
  RESPON: "Direspons",
  CEK_AWAL: "Direspons",
  PROSES: "Dalam Pengerjaan",
  PENGERJAAN: "Dalam Pengerjaan",
  DALAM_PENGERJAAN: "Dalam Pengerjaan",
  KENDALA: "Kendala",
  SELESAI: "Selesai",
  DITUNDA: "Ditunda",
  BATAL: "Batal",
  BARU: "Baru",
};

const FOTO_CODE_MAP: Record<string, JenisFotoLabel> = {
  RESPONS: "Foto Respons",
  RESPON: "Foto Respons",
  CEK_AWAL: "Foto Respons",
  SEBELUM: "Foto Sebelum",
  PROSES: "Foto Proses",
  SESUDAH: "Foto Selesai",
  SELESAI: "Foto Selesai",
  LAINNYA: "Foto Lainnya",
};

const QUICK_STATUS_WORDS = [
  "baru", "respons", "respon", "direspons", "direspon", "cek awal", "proses", "pengerjaan",
  "dalam pengerjaan", "kendala", "selesai", "ditunda", "batal",
];

const PETUGAS_PAGE_SIZE = 8;

async function sendPetugasDaftarPage(ctx: Ctx, pageInput: number): Promise<WaReply> {
  const cabangId = ctx.petugas.cabangId;
  const total = await prisma.aduan.count({ where: { ...ACTIVE_WHERE, cabangId } });
  if (!total) {
    await clearSessionState(ctx.phone);
    const reply = `📋 *Daftar Aduan Cabang*\n\nTidak ada aduan aktif untuk ${ctx.petugas.cabang.nama}.`;
    return sendWaReply(ctx.phone, reply, "PETUGAS_DAFTAR", MENU_PETUGAS_BTN);
  }
  const lastPage = Math.ceil(total / PETUGAS_PAGE_SIZE);
  const page = Math.min(lastPage, Math.max(1, Math.floor(Number(pageInput) || 1)));
  const offset = (page - 1) * PETUGAS_PAGE_SIZE;
  const list = await listActiveAduan(cabangId, PETUGAS_PAGE_SIZE, offset);
  await setSessionState(ctx.phone, "PETUGAS_DAFTAR", { page });

  const lines = [
    "📋 *Daftar Aduan Cabang*",
    `Cabang: *${ctx.petugas.cabang.nama}*`,
    `Menampilkan ${offset + 1}–${offset + list.length} dari *${total}* aduan aktif.`,
    "",
  ];
  list.forEach((d, idx) => lines.push(...aduanListLines(d, offset + idx + 1, false)));
  lines.push("Balas *ID Aduan* untuk buka detail.");
  if (list.length) {
    lines.push(
      `Untuk ubah status, kirim FOTO dokumentasi. Di pesan foto tulis: *${list[0].id} respon* atau *${list[0].id} selesai*.`
    );
  }
  const hasNext = page < lastPage;
  if (hasNext || page > 1) {
    const nav = [
      hasNext ? `Ketik *berikutnya* untuk aduan ${offset + list.length + 1}–${Math.min(total, offset + list.length + PETUGAS_PAGE_SIZE)}.` : "",
      page > 1 ? "Ketik *sebelumnya* untuk kembali." : "",
    ].filter(Boolean);
    lines.push("", nav.join(" "));
  }
  const buttons: ReplyButton[] = [];
  if (page > 1) buttons.push({ id: `PETUGAS_DAFTAR_PAGE_${page - 1}`, title: "Sebelumnya" });
  if (hasNext) buttons.push({ id: `PETUGAS_DAFTAR_PAGE_${page + 1}`, title: "Berikutnya" });
  buttons.push(MENU_PETUGAS_BTN[0]);
  return sendWaReply(ctx.phone, lines.join("\n"), "PETUGAS_DAFTAR", buttons);
}

/** handlePetugasWhatsAppMessage_ */
async function handlePetugasMessage(ctx: Ctx): Promise<WaReply> {
  const { lower, session, phone } = ctx;
  const sid = String(session.data.id || "");
  const afterCommand = (prefix: string) => ctx.message.substring(prefix.length).trim();

  // "batal" sebagai pilihan status di menu Update Status tetap berarti status Batal
  if (isCancelCommand(lower) && !(lower === "batal" && session.state === "PETUGAS_UPDATE_STATUS")) {
    await clearSessionState(phone);
    return sendPetugasMenu(ctx, "PETUGAS_CANCEL", "Baik, proses petugas dibatalkan.");
  }

  if (session.state === "PETUGAS_AWAIT_PHOTO") {
    if (ctx.mediaUrl) {
      return receivePhoto(
        ctx,
        {
          id: sid,
          jenisFoto: (session.data.jenisFoto as JenisFotoLabel) || "Foto Lainnya",
          autoStatus: (session.data.autoStatus as StatusLabel) || "",
          catatan: String(session.data.catatan || "").trim(),
        },
        ctx.mediaUrl
      );
    }
    if (isMenuWord(lower)) {
      await clearSessionState(phone);
      return sendPetugasMenu(ctx);
    }
    const reply = [
      "📷 Silakan kirim *foto* untuk aduan:",
      `*${sid || "-"}*`,
      "",
      `Jenis foto: *${String(session.data.jenisFoto || "-")}*`,
      session.data.autoFinish ? "Setelah foto diterima, aduan ditutup sebagai *Selesai*." : "",
      session.data.autoStatus ? `Setelah foto diterima, status berubah menjadi *${String(session.data.autoStatus)}*.` : "",
      "",
      "Kalau ingin batal, ketik *batal*.",
    ]
      .filter((x, i, arr) => x !== "" || arr[i - 1] !== "")
      .join("\n");
    return sendWaReply(phone, reply, "PETUGAS_AWAIT_PHOTO", MENU_PETUGAS_BTN);
  }

  if (session.state === "PETUGAS_SELECT_PHOTO_ADUAN_BY_NAME") return handleCandidateSelection(ctx, true);
  if (session.state === "PETUGAS_SELECT_TEXT_ADUAN_NEED_PHOTO") return handleCandidateSelection(ctx, false);

  if (session.state === "PETUGAS_CARI_ADUAN") {
    if (isMenuWord(lower)) {
      await clearSessionState(phone);
      return sendPetugasMenu(ctx);
    }
    const cariId = extractAduanId(ctx.message);
    if (!cariId) {
      const reply = ["Kirim ID aduan yang ingin dicari.", "", "Contoh: *PRY7K2A*", "Atau ketik *menu* untuk kembali."].join("\n");
      return sendWaReply(phone, reply, "PETUGAS_CARI_WAIT_ID", MENU_PETUGAS_BTN);
    }
    await clearSessionState(phone);
    return openAduan(ctx, cariId);
  }

  const idInMessage = lower.startsWith("petugas ") ? "" : extractAduanId(ctx.message);
  if (session.state === "PETUGAS_SELECT_ADUAN" && idInMessage) {
    if (session.data.action === "foto") return selectAduanForFoto(ctx, idInMessage);
    if (session.data.action === "update") return selectAduanForUpdate(ctx, idInMessage);
  }

  const wantsFoto = lower.includes("upload foto") || lower.includes("foto bukti");
  if (session.state === "PETUGAS_VIEW_ADUAN" && sid) {
    if (wantsFoto) return selectAduanForFoto(ctx, sid);
    if (lower.includes("update status")) return selectAduanForUpdate(ctx, sid);
  }

  if (session.state === "PETUGAS_UPDATE_STATUS" && sid) {
    const fixed = normalizePetugasStatusTypos(lower);
    if (QUICK_STATUS_WORDS.includes(fixed)) {
      await clearSessionState(phone);
      const label = fixed === "proses" ? "Dalam Pengerjaan" : normalizeInputStatusLabel(fixed);
      return updateStatusFromMenu(ctx, sid, label, "Update status melalui Menu Petugas WhatsApp.");
    }
  }

  if (session.state === "PETUGAS_FOTO_TYPE" && sid) {
    if (lower.includes("foto respon") || lower.includes("foto cek awal")) return chooseFotoType(ctx, "Foto Respons");
    if (lower.includes("foto sebelum")) return chooseFotoType(ctx, "Foto Sebelum");
    if (lower.includes("foto proses")) return chooseFotoType(ctx, "Foto Proses");
    if (lower.includes("foto sesudah") || lower.includes("foto selesai")) return chooseFotoType(ctx, "Foto Selesai");
    if (lower.includes("lainnya")) return chooseFotoType(ctx, "Foto Lainnya");
  }

  // Perintah dari tombol/list (berlaku untuk petugas maupun admin)
  if (lower.startsWith("petugas update ")) return selectAduanForUpdate(ctx, afterCommand("petugas update "));
  if (lower.startsWith("petugas foto jenis ")) {
    const code = afterCommand("petugas foto jenis ").toUpperCase();
    return chooseFotoType(ctx, FOTO_CODE_MAP[code] || "Foto Lainnya");
  }
  if (lower.startsWith("petugas foto ")) return selectAduanForFoto(ctx, afterCommand("petugas foto "));
  if (lower.startsWith("petugas status ")) {
    const code = afterCommand("petugas status ").toUpperCase();
    await clearSessionState(phone);
    return updateStatusFromMenu(
      ctx,
      sid,
      STATUS_CODE_MAP[code] || normalizeInputStatusLabel(code),
      "Update status melalui Menu Petugas WhatsApp."
    );
  }
  if (lower === "petugas update" || (!ctx.isAdmin && lower.includes("update status"))) return sendAduanPicker(ctx, "update");
  if (lower === "petugas foto") return sendAduanPicker(ctx, "foto");
  if (lower === "petugas menu") {
    await clearSessionState(phone);
    return sendPetugasMenu(ctx);
  }

  if (ctx.isAdmin) {
    const adminRes = await handleAdminMessage(ctx);
    if (adminRes) return adminRes;
  } else {
    if (lower === "menu" || lower === "menu utama" || isGreeting(lower) || lower === "4") {
      await clearSessionState(phone);
      return sendPetugasMenu(ctx);
    }
    const daftarPage = Number(session.data.page || 1);
    if (session.state === "PETUGAS_DAFTAR" && (lower.includes("berikutnya") || lower === "next" || lower === "lanjut")) {
      return sendPetugasDaftarPage(ctx, daftarPage + 1);
    }
    if (session.state === "PETUGAS_DAFTAR" && (lower.includes("sebelumnya") || lower === "prev")) {
      return sendPetugasDaftarPage(ctx, daftarPage - 1);
    }
    if (lower.startsWith("petugas daftar page ")) {
      return sendPetugasDaftarPage(ctx, Number(lower.replace(/[^0-9]/g, "")) || 1);
    }
    if (lower === "1" || lower === "petugas daftar" || lower.includes("daftar aduan")) {
      return sendPetugasDaftarPage(ctx, 1);
    }
    if (lower === "2" || lower === "petugas cari" || lower.includes("cari aduan") || lower.includes("cari id")) {
      await setSessionState(phone, "PETUGAS_CARI_ADUAN", {});
      const reply = [
        "🔎 *Cari Aduan*",
        "",
        "Kirim ID aduan yang ingin dibuka.",
        "Contoh: *PRY7K2A*",
        "",
        "Bisa juga langsung kirim FOTO dengan pesan foto:",
        "*PRY7K2A respon*",
        "*PRY7K2A selesai*",
        "",
        "Bisa juga pakai No HP/No Pelanggan:",
        "*081907941188 respon*",
        "*081907941188 selesai*",
      ].join("\n");
      return sendWaReply(phone, reply, "PETUGAS_CARI_ADUAN", MENU_PETUGAS_BTN);
    }
    if (lower === "3" || wantsFoto) return sendAduanPicker(ctx, "foto");
  }

  const withId = await handleCommandWithId(ctx);
  if (withId) return withId;
  const withoutId = await handleCommandWithoutId(ctx);
  if (withoutId) return withoutId;

  if (idInMessage) {
    return openAduan(ctx, idInMessage, ctx.isAdmin ? { id: "ADMIN_MENU", title: "Menu Admin" } : MENU_PETUGAS_BTN[0]);
  }

  if (ctx.mediaUrl) {
    const reply = [
      "Foto sudah diterima, tapi sistem belum tahu foto ini untuk aduan mana.",
      "",
      "Di pesan foto, tulis ID Aduan, contoh: *PRY7K2A selesai*.",
      "Untuk respon bisa tulis: *PRY7K2A respon* atau *081907941188 respon*.",
      "Untuk selesai bisa tulis: *PRY7K2A selesai* atau *081907941188 selesai*.",
      "",
      "Catatan: pencarian nama+cabang hanya memakai aduan aktif. Aduan *Selesai/Batal* tidak dimunculkan.",
    ].join("\n");
    return sendWaReply(phone, reply, "PETUGAS_MEDIA_NO_SESSION", MENU_PETUGAS_BTN);
  }

  await clearSessionState(phone);
  return ctx.isAdmin ? sendAdminMenu(ctx) : sendPetugasMenu(ctx);
}

// =====================================================================
// ADMIN PUSAT
// =====================================================================

const ADMIN_PAGE_SIZE = 10;
const MENU_ADMIN_BTN: ReplyButton = { id: "ADMIN_MENU", title: "Menu Admin" };
const SKIP_WORDS = ["lewati", "skip", "-"];
const NO_LIMIT_WORDS = ["tanpa batas", "aktif terus", "tanpa", "nol", "0"];
const NO_LIMIT_YEARS = 10;

async function sendAdminMenu(ctx: Ctx): Promise<WaReply> {
  const body = [
    "👨‍💼 *Menu Admin SIAGA TIARA*",
    "",
    `Halo, *${ctx.petugas.nama || "Admin"}*.`,
    "Akses: *Semua Cabang*",
    "",
    "Silakan pilih menu:",
    "",
    "1. Semua Aduan Aktif",
    "2. Aduan per Cabang",
    "3. Cari Aduan by ID",
    "4. Rekap Hari Ini",
    "5. Kelola Pengumuman",
    "6. Menu Admin",
  ].join("\n");
  const rows = [
    { id: "ADMIN_ALL", title: "1. Semua Aduan Aktif" },
    { id: "ADMIN_CABANG", title: "2. Aduan per Cabang" },
    { id: "ADMIN_CARI", title: "3. Cari Aduan by ID" },
    { id: "ADMIN_REKAP", title: "4. Rekap Hari Ini" },
    { id: "ADMIN_PENGUMUMAN", title: "5. Kelola Pengumuman" },
    { id: "PETUGAS_MENU", title: "Menu Petugas", description: "Format update status via foto" },
  ];
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Menu", [{ title: "Menu Admin", rows }], body);
  return { reply: body, action: "ADMIN_MENU" };
}

async function sendAdminCabangMenu(ctx: Ctx, prefix = ""): Promise<WaReply> {
  const cabangs = await prisma.cabang.findMany({ where: { aktif: true }, orderBy: { createdAt: "asc" } });
  await setSessionState(ctx.phone, "ADMIN_SELECT_CABANG", {});
  const body = `${prefix ? `${prefix}\n\n` : ""}Pilih cabang yang ingin dilihat.`;
  const rows = cabangs.slice(0, 10).map((c) => ({ id: `ADMIN_CABANG_${c.kode}`, title: c.nama.substring(0, 24) }));
  const fallback =
    `${body}\n\n` + cabangs.map((c) => `• ${c.nama} (*${c.kode}*)`).join("\n") + "\n\nBalas dengan nama atau kode cabang.";
  if (cabangs.length > 10) {
    await sendWaReply(ctx.phone, fallback, "ADMIN_SELECT_CABANG", [MENU_ADMIN_BTN]);
  } else {
    await sendKiriminInteractiveList(ctx.phone, body, "Pilih Cabang", [{ title: "Cabang", rows }], fallback);
  }
  return { reply: fallback, action: "ADMIN_SELECT_CABANG" };
}

async function resolveAdminCabang(text: string) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const norm = normalizeCaptionMatchText(raw.replace(/^cabang\s+/i, ""));
  const all = await prisma.cabang.findMany({ where: { aktif: true } });
  const byCode = all.find((c) => c.kode.toUpperCase() === upper);
  if (byCode) return byCode;
  const keyOf = (nama: string) => normalizeCaptionMatchText(nama.replace(/^cabang\s+/i, ""));
  return (
    all.find((c) => keyOf(c.nama) === norm) ||
    (norm.length > 3 ? all.sort((a, b) => a.nama.length - b.nama.length).find((c) => keyOf(c.nama).includes(norm)) : null) ||
    null
  );
}

function adminPaginationButtons(mode: "ALL" | "CABANG", page: number, hasNext: boolean, kode: string): ReplyButton[] {
  const pageId = (p: number) => (mode === "CABANG" ? `ADMIN_CABANG_PAGE_${kode}_${p}` : `ADMIN_ALL_PAGE_${p}`);
  const buttons: ReplyButton[] = [];
  if (page > 1) buttons.push({ id: pageId(page - 1), title: "Sebelumnya" });
  if (hasNext) buttons.push({ id: pageId(page + 1), title: "Berikutnya" });
  if (buttons.length < 3 && page <= 1 && mode === "ALL") buttons.push({ id: "ADMIN_CABANG", title: "Per Cabang" });
  else if (buttons.length < 3 && mode === "CABANG") buttons.push({ id: "ADMIN_CABANG", title: "Pilih Cabang" });
  if (buttons.length < 3) buttons.push({ id: "ADMIN_CARI", title: "Cari ID" });
  if (buttons.length < 3) buttons.push(MENU_ADMIN_BTN);
  return buttons.slice(0, 3);
}

async function sendAdminListPage(
  ctx: Ctx,
  cabang: { id: string; kode: string; nama: string } | null,
  pageInput: number
): Promise<WaReply> {
  const page = Math.max(1, Math.floor(Number(pageInput) || 1));
  const offset = (page - 1) * ADMIN_PAGE_SIZE;
  const plusOne = await listActiveAduan(cabang ? cabang.id : null, ADMIN_PAGE_SIZE + 1, offset);
  const hasNext = plusOne.length > ADMIN_PAGE_SIZE;
  const visible = plusOne.slice(0, ADMIN_PAGE_SIZE);
  await setSessionState(
    ctx.phone,
    cabang ? "ADMIN_LIST_CABANG" : "ADMIN_LIST_ALL",
    cabang ? { page, cabang: cabang.kode } : { page }
  );

  const scope = cabang ? cabang.nama : "Semua Cabang";
  const lines = ["📋 *Aduan Aktif Admin*", `Lingkup: *${scope}*`];
  if (!visible.length) {
    lines.push(`Halaman: *${page}*`, "");
    lines.push(page > 1 ? "Tidak ada aduan lagi di halaman ini. Tekan *Sebelumnya* untuk kembali." : "Tidak ada aduan aktif.");
  } else {
    lines.push(`Halaman: *${page}* · Data ${offset + 1}–${offset + visible.length}`, "");
    visible.forEach((d, idx) => lines.push(...aduanListLines(d, offset + idx + 1, true)));
    if (hasNext) lines.push("Ketik *berikutnya* untuk melihat data selanjutnya.");
    else if (page > 1) lines.push("Ini halaman terakhir. Ketik *sebelumnya* untuk kembali.");
    else lines.push("Untuk update/upload foto, pilih menu *Cari ID* atau buka detail aduan.");
  }
  const reply = lines.join("\n");
  const buttons = adminPaginationButtons(cabang ? "CABANG" : "ALL", page, hasNext, cabang ? cabang.kode : "");
  if (reply.length > 1000) {
    // Daftar panjang dikirim sebagai teks, tombol navigasi menyusul di pesan pendek.
    await sendWaReply(ctx.phone, reply, cabang ? "ADMIN_CABANG_LIST_PAGE" : "ADMIN_ALL_ACTIVE_PAGE");
    await sendWaReply(ctx.phone, `Halaman *${page}* · ${scope}`, "ADMIN_LIST_NAV", buttons);
    return { reply, action: cabang ? "ADMIN_CABANG_LIST_PAGE" : "ADMIN_ALL_ACTIVE_PAGE" };
  }
  return sendWaReply(ctx.phone, reply, cabang ? "ADMIN_CABANG_LIST_PAGE" : "ADMIN_ALL_ACTIVE_PAGE", buttons);
}

async function sendAdminCabangPage(ctx: Ctx, cabangChoice: string, page: number): Promise<WaReply> {
  const cabang = await resolveAdminCabang(cabangChoice);
  if (!cabang) {
    return sendAdminCabangMenu(
      ctx,
      "Cabang belum dikenali. Silakan pilih dari menu cabang atau ketik kode cabang, contoh *PRY*."
    );
  }
  return sendAdminListPage(ctx, cabang, page);
}

async function buildAdminRekapHariIni(): Promise<string> {
  const rows = await prisma.aduan.findMany({
    where: { waktuMasuk: { gte: witaPeriodStart("today") } },
    select: { status: true, prioritas: true, cabang: { select: { nama: true } } },
  });
  const count = (s: StatusAduan) => rows.filter((r) => r.status === s).length;
  const cabangCount = new Map<string, number>();
  rows.forEach((r) => cabangCount.set(r.cabang.nama, (cabangCount.get(r.cabang.nama) || 0) + 1));
  const top = [...cabangCount.entries()].sort((a, b) => b[1] - a[1])[0];
  const tinggiDarurat = rows.filter((r) => r.prioritas === "TINGGI" || r.prioritas === "DARURAT").length;
  return [
    "📊 *Rekap Aduan Hari Ini*",
    "",
    `Tanggal: ${formatWitaDateTime(new Date()).split(" ")[0]}`,
    `Total aduan: *${rows.length}*`,
    "",
    `Baru: ${count(StatusAduan.BARU)}`,
    `Direspons: ${count(StatusAduan.DIRESPONS)}`,
    `Proses/Dalam Pengerjaan: ${count(StatusAduan.PROSES) + count(StatusAduan.DALAM_PENGERJAAN)}`,
    `Kendala: ${count(StatusAduan.KENDALA)}`,
    `Ditunda: ${count(StatusAduan.DITUNDA)}`,
    `Selesai: ${count(StatusAduan.SELESAI)}`,
    `Batal: ${count(StatusAduan.BATAL)}`,
    "",
    `Prioritas Tinggi/Darurat: *${tinggiDarurat}*`,
    `Cabang terbanyak: *${top ? top[0] : "-"}* (${top ? top[1] : 0})`,
  ].join("\n");
}

// ----- Pengumuman -----

function listActivePengumuman() {
  const now = new Date();
  return prisma.pengumumanLayanan.findMany({
    where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
    orderBy: { mulai: "desc" },
    take: 10,
  });
}

const isNoLimitDate = (d: Date) => d.getTime() - Date.now() > 5 * 365 * 24 * 3600 * 1000;
const noLimitDate = () => new Date(Date.now() + NO_LIMIT_YEARS * 365 * 24 * 3600 * 1000);
const aktifSampaiText = (d: Date) =>
  isNoLimitDate(d) ? "Aktif sampai: dinonaktifkan manual / tanpa batas" : `Aktif sampai: ${formatWitaDateTime(d)}`;

async function sendPengumumanMenu(ctx: Ctx, prefix = "", action = "ADMIN_PENGUMUMAN_MENU"): Promise<WaReply> {
  await setSessionState(ctx.phone, "ADMIN_MENU_PENGUMUMAN", {});
  const body = [
    ...(prefix ? [prefix, ""] : []),
    "📢 *Kelola Pengumuman*",
    "",
    "1. Lihat Pengumuman Aktif",
    "2. Buat Pengumuman Baru",
    "3. Edit Pengumuman",
    "4. Nonaktifkan Pengumuman",
    "5. Menu Admin",
    "",
    "Pengumuman dari WA langsung tersimpan di menu Pengumuman dashboard.",
  ].join("\n");
  if (body.length > 1000) {
    await sendWaReply(ctx.phone, body, action);
    return { reply: body, action };
  }
  const rows = [
    { id: "ADMIN_PENGUMUMAN_LIHAT", title: "1. Lihat Aktif" },
    { id: "ADMIN_PENGUMUMAN_BUAT", title: "2. Buat Baru" },
    { id: "ADMIN_PENGUMUMAN_EDIT", title: "3. Edit" },
    { id: "ADMIN_PENGUMUMAN_NONAKTIF", title: "4. Nonaktifkan" },
    { id: "ADMIN_MENU", title: "5. Menu Admin" },
  ];
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Menu", [{ title: "Pengumuman", rows }], body);
  return { reply: body, action };
}

async function pengumumanLihat(ctx: Ctx): Promise<WaReply> {
  const list = await listActivePengumuman();
  const lines = ["📢 *Pengumuman Aktif*", ""];
  list.forEach((p, idx) => {
    lines.push(`${idx + 1}. *${p.judul || "Tanpa Judul"}*`, p.isi.substring(0, 350), aktifSampaiText(p.selesai), "");
  });
  if (!list.length) lines.push("Tidak ada pengumuman aktif.");
  return sendPengumumanMenu(ctx, lines.join("\n").trim(), "ADMIN_PENGUMUMAN_AKTIF");
}

async function pengumumanAskTitle(ctx: Ctx): Promise<WaReply> {
  await setSessionState(ctx.phone, "ADMIN_PENGUMUMAN_TITLE", {});
  return sendWaReply(
    ctx.phone,
    "Ketik *judul pengumuman*.\n\nContoh: Perbaikan Jaringan Praya Tengah",
    "ADMIN_PENGUMUMAN_ASK_TITLE",
    [MENU_ADMIN_BTN]
  );
}

async function pengumumanEditList(ctx: Ctx): Promise<WaReply> {
  const list = await listActivePengumuman();
  if (!list.length) return sendPengumumanMenu(ctx, "Tidak ada pengumuman aktif yang bisa diedit.", "ADMIN_PENGUMUMAN_EDIT_EMPTY");
  await setSessionState(ctx.phone, "ADMIN_PENGUMUMAN_EDIT_SELECT", { choices: list.map((p) => p.id) });
  const reply =
    "Pilih pengumuman yang ingin diedit.\n\n" +
    list.map((p, i) => `${i + 1}. *${p.judul}*`).join("\n") +
    "\n\nBalas dengan nomor urutnya.";
  return sendWaReply(ctx.phone, reply, "ADMIN_PENGUMUMAN_EDIT_LIST", [MENU_ADMIN_BTN]);
}

async function pengumumanStartEdit(ctx: Ctx, id: string): Promise<WaReply> {
  const p = id ? await prisma.pengumumanLayanan.findUnique({ where: { id } }) : null;
  if (!p) return sendPengumumanMenu(ctx, "Pengumuman tidak ditemukan.", "ADMIN_PENGUMUMAN_EDIT_NOT_FOUND");
  await setSessionState(ctx.phone, "ADMIN_PENGUMUMAN_EDIT_TITLE", { id: p.id, currentJudul: p.judul, currentIsi: p.isi });
  const reply = [
    "✏️ *Edit Pengumuman*",
    "",
    `Judul saat ini: *${p.judul}*`,
    "",
    "Ketik *judul baru*, atau ketik *lewati* jika judul tetap.",
  ].join("\n");
  return sendWaReply(ctx.phone, reply, "ADMIN_PENGUMUMAN_EDIT_ASK_TITLE");
}

async function pengumumanNonaktif(ctx: Ctx): Promise<WaReply> {
  const now = new Date();
  const res = await prisma.pengumumanLayanan.updateMany({
    where: { status: "AKTIF", mulai: { lte: now }, selesai: { gte: now } },
    data: { status: "NONAKTIF" },
  });
  return sendPengumumanMenu(ctx, `✅ ${res.count} pengumuman aktif berhasil dinonaktifkan.`, "ADMIN_PENGUMUMAN_NONAKTIF");
}

/** State pembuatan/edit pengumuman. Mengembalikan null bila sesi bukan alur pengumuman. */
async function handlePengumumanState(ctx: Ctx): Promise<WaReply | null> {
  const { session, lower, phone } = ctx;
  const message = ctx.message.trim();
  const data = session.data;
  const hoursOf = (text: string) => Number(text.replace(/[^0-9]/g, ""));

  switch (session.state) {
    case "ADMIN_MENU_PENGUMUMAN":
      if (lower === "1") return pengumumanLihat(ctx);
      if (lower === "2") return pengumumanAskTitle(ctx);
      if (lower === "3") return pengumumanEditList(ctx);
      if (lower === "4") return pengumumanNonaktif(ctx);
      if (lower === "5") {
        await clearSessionState(phone);
        return sendAdminMenu(ctx);
      }
      return null;

    case "ADMIN_PENGUMUMAN_EDIT_SELECT": {
      const choices = (data.choices as string[] | undefined) || [];
      const m = lower.match(/^0*([1-9]|10)$/);
      const id = m ? choices[Number(m[1]) - 1] : "";
      if (!id) {
        return sendWaReply(
          phone,
          "Pilihan pengumuman belum dikenali. Balas dengan nomor urut dari daftar, atau ketik *menu*.",
          "ADMIN_PENGUMUMAN_EDIT_SELECT_INVALID"
        );
      }
      return pengumumanStartEdit(ctx, id);
    }

    case "ADMIN_PENGUMUMAN_EDIT_TITLE": {
      const newJudul = SKIP_WORDS.includes(lower) ? String(data.currentJudul || "") : message;
      await setSessionState(phone, "ADMIN_PENGUMUMAN_EDIT_ISI", { ...data, newJudul });
      const reply = [
        "Sekarang ketik *isi pengumuman baru*.",
        "Ketik *lewati* jika isi lama tetap dipakai.",
        "",
        "Isi saat ini:",
        String(data.currentIsi || "").substring(0, 500),
      ].join("\n");
      return sendWaReply(phone, reply, "ADMIN_PENGUMUMAN_EDIT_ASK_ISI");
    }

    case "ADMIN_PENGUMUMAN_EDIT_ISI": {
      const newIsi = SKIP_WORDS.includes(lower) ? String(data.currentIsi || "") : message;
      await setSessionState(phone, "ADMIN_PENGUMUMAN_EDIT_DURASI", { ...data, newIsi });
      const reply = [
        "Ketik *durasi aktif baru* dalam jam. Contoh: *24*",
        "",
        "Ketik *lewati* jika waktu aktif lama tetap dipakai.",
        "Ketik *tanpa batas* jika ingin aktif sampai dinonaktifkan manual.",
      ].join("\n");
      return sendWaReply(phone, reply, "ADMIN_PENGUMUMAN_EDIT_ASK_DURASI");
    }

    case "ADMIN_PENGUMUMAN_EDIT_DURASI": {
      let selesai: Date | undefined;
      if (NO_LIMIT_WORDS.includes(lower)) {
        selesai = noLimitDate();
      } else if (!SKIP_WORDS.includes(lower)) {
        const hours = hoursOf(lower);
        if (!(hours > 0)) {
          return sendWaReply(
            phone,
            "Durasi belum valid. Ketik angka jam, contoh *24*, atau ketik *lewati* / *tanpa batas*.",
            "ADMIN_PENGUMUMAN_EDIT_DURASI_INVALID"
          );
        }
        selesai = new Date(Date.now() + hours * 3600 * 1000);
      }
      const updated = await prisma.pengumumanLayanan
        .update({
          where: { id: String(data.id || "") },
          data: {
            judul: String(data.newJudul || data.currentJudul || ""),
            isi: String(data.newIsi || data.currentIsi || ""),
            ...(selesai ? { selesai } : {}),
          },
        })
        .catch(() => null);
      if (!updated) return sendPengumumanMenu(ctx, "Pengumuman tidak ditemukan.", "ADMIN_PENGUMUMAN_EDIT_NOT_FOUND");
      const info = ["✅ Pengumuman berhasil diperbarui.", "", `Judul: *${updated.judul}*`, aktifSampaiText(updated.selesai)];
      return sendPengumumanMenu(ctx, info.join("\n"), "ADMIN_PENGUMUMAN_EDIT_SAVED");
    }

    case "ADMIN_PENGUMUMAN_TITLE":
      if (message.length < 3) {
        return sendWaReply(phone, "Judul terlalu pendek. Ketik judul pengumuman minimal 3 karakter.", "ADMIN_PENGUMUMAN_TITLE_INVALID");
      }
      await setSessionState(phone, "ADMIN_PENGUMUMAN_ISI", { judul: message });
      return sendWaReply(
        phone,
        "Baik. Sekarang ketik *isi pengumuman* yang akan ditampilkan sebelum Menu Utama.",
        "ADMIN_PENGUMUMAN_ASK_ISI"
      );

    case "ADMIN_PENGUMUMAN_ISI": {
      if (message.length < 8) {
        return sendWaReply(
          phone,
          "Isi pengumuman terlalu pendek. Mohon ketik isi pengumuman lebih jelas.",
          "ADMIN_PENGUMUMAN_ISI_INVALID"
        );
      }
      await setSessionState(phone, "ADMIN_PENGUMUMAN_DURASI", { ...data, isi: message });
      const reply = [
        "Pengumuman siap dibuat.",
        "",
        "Ketik durasi aktif dalam jam.",
        "Contoh: *24* untuk aktif 24 jam.",
        "",
        "Ketik *lewati* jika ingin aktif terus sampai dinonaktifkan manual.",
      ].join("\n");
      return sendWaReply(phone, reply, "ADMIN_PENGUMUMAN_ASK_DURASI");
    }

    case "ADMIN_PENGUMUMAN_DURASI": {
      const hours = hoursOf(lower);
      const skip = [...SKIP_WORDS, "tanpa batas", "aktif terus"].includes(lower);
      if (!(hours > 0) && !skip) {
        return sendWaReply(phone, "Durasi belum valid. Ketik angka jam, contoh *24*, atau ketik *lewati*.", "ADMIN_PENGUMUMAN_DURASI_INVALID");
      }
      const created = await prisma.pengumumanLayanan.create({
        data: {
          judul: String(data.judul || ""),
          isi: String(data.isi || ""),
          status: "AKTIF",
          mulai: new Date(),
          selesai: hours > 0 ? new Date(Date.now() + hours * 3600 * 1000) : noLimitDate(),
        },
      });
      await clearSessionState(phone);
      const reply = [
        "✅ Pengumuman berhasil dibuat dan diaktifkan.",
        "",
        `Judul: *${created.judul}*`,
        aktifSampaiText(created.selesai),
        "",
        "Pengumuman akan tampil sebelum Menu Utama pelanggan.",
      ].join("\n");
      return sendWaReply(phone, reply, "ADMIN_PENGUMUMAN_CREATED", [
        { id: "ADMIN_PENGUMUMAN", title: "Kelola Pengumuman" },
        MENU_ADMIN_BTN,
      ]);
    }
  }
  return null;
}

/** handleAdminWhatsAppMessage_ : null berarti lanjut ke perintah petugas umum (ID + status, foto, dst.). */
async function handleAdminMessage(ctx: Ctx): Promise<WaReply | null> {
  const { lower, session, phone } = ctx;
  const after = (prefix: string) => ctx.message.substring(prefix.length).trim();
  const sessionPage = Number(session.data.page || 1);
  const isMenu = lower === "admin menu" || lower === "menu" || lower === "menu utama" || isGreeting(lower);

  if (lower.includes("berikutnya") || lower === "next" || lower === "lanjut") {
    if (session.state === "ADMIN_LIST_ALL") return sendAdminListPage(ctx, null, sessionPage + 1);
    if (session.state === "ADMIN_LIST_CABANG") return sendAdminCabangPage(ctx, String(session.data.cabang || ""), sessionPage + 1);
  }
  if (lower.includes("sebelumnya") || lower === "prev" || lower === "back page") {
    if (session.state === "ADMIN_LIST_ALL") return sendAdminListPage(ctx, null, sessionPage - 1);
    if (session.state === "ADMIN_LIST_CABANG") return sendAdminCabangPage(ctx, String(session.data.cabang || ""), sessionPage - 1);
  }
  if (lower.startsWith("admin semua page ")) {
    return sendAdminListPage(ctx, null, Number(lower.replace(/[^0-9]/g, "")) || 1);
  }
  if (lower.startsWith("admin cabang page ")) {
    const parts = after("admin cabang page ").split(/\s+/);
    const page = Number(parts.pop()) || 1;
    return sendAdminCabangPage(ctx, parts.join(" "), page);
  }

  if (!isMenu) {
    const pengumumanRes = await handlePengumumanState(ctx);
    if (pengumumanRes) return pengumumanRes;

    if (session.state === "ADMIN_AWAIT_ID") {
      const searchedId = extractAduanId(ctx.message);
      if (!searchedId) {
        return sendWaReply(phone, "Mohon ketik ID aduan yang benar.\n\nContoh: *PRY7K2A*", "ADMIN_CARI_ID_INVALID", [
          { id: "ADMIN_CARI", title: "Cari Lagi" },
          MENU_ADMIN_BTN,
        ]);
      }
      await clearSessionState(phone);
      return openAduan(ctx, searchedId, MENU_ADMIN_BTN);
    }
  }

  if (isMenu || lower === "6") {
    await clearSessionState(phone);
    return sendAdminMenu(ctx);
  }
  if (lower === "1" || lower === "admin semua" || lower.includes("semua aduan")) return sendAdminListPage(ctx, null, 1);
  if (lower === "2" || lower === "admin cabang" || lower.includes("aduan per cabang")) return sendAdminCabangMenu(ctx);
  if (lower.startsWith("admin cabang ")) return sendAdminCabangPage(ctx, after("admin cabang "), 1);
  if (session.state === "ADMIN_SELECT_CABANG") {
    const maybeCabang = await resolveAdminCabang(ctx.message);
    if (maybeCabang) return sendAdminListPage(ctx, maybeCabang, 1);
  }
  if (lower === "3" || lower === "admin cari" || lower.includes("cari aduan") || lower.includes("cari id")) {
    await setSessionState(phone, "ADMIN_AWAIT_ID", {});
    return sendWaReply(phone, "Ketik ID aduan yang ingin dicari.\n\nContoh: *PRY7K2A*", "ADMIN_ASK_ID", [MENU_ADMIN_BTN]);
  }
  if (lower === "4" || lower === "admin rekap" || lower.includes("rekap hari ini")) {
    return sendWaReply(phone, await buildAdminRekapHariIni(), "ADMIN_REKAP_HARI_INI", [
      { id: "ADMIN_ALL", title: "Semua Aduan" },
      { id: "ADMIN_CABANG", title: "Per Cabang" },
      MENU_ADMIN_BTN,
    ]);
  }
  if (lower === "5" || lower === "admin pengumuman" || lower.includes("kelola pengumuman")) return sendPengumumanMenu(ctx);
  if (lower === "admin pengumuman lihat" || lower.includes("lihat pengumuman aktif")) return pengumumanLihat(ctx);
  if (lower === "admin pengumuman buat" || lower.includes("buat pengumuman")) return pengumumanAskTitle(ctx);
  if (lower.startsWith("admin pengumuman edit id ")) return pengumumanStartEdit(ctx, after("admin pengumuman edit id "));
  if (lower === "admin pengumuman edit" || lower.includes("edit pengumuman")) return pengumumanEditList(ctx);
  if (lower === "admin pengumuman nonaktif" || lower.includes("nonaktifkan pengumuman")) return pengumumanNonaktif(ctx);

  return null;
}

// =====================================================================
// DIREKSI (EXECUTIVE INSIGHT + TANYA ASISTEN VIRTUAL)
// =====================================================================

interface CabangInsight {
  cabang: string;
  total: number;
  active: number;
  selesai: number;
  ditunda: number;
  tinggiDarurat: number;
  lewatSla: number;
  activeLewatSla: number;
  selesaiLewatSla: number;
  selesaiPercent: number;
  score: number;
  risk: "Tinggi" | "Sedang" | "Rendah";
  topGangguan: string;
  topWilayah: string;
  jamRawan: string;
}

interface LateItem {
  id: string;
  cabang: string;
  jenis: string;
  status: string;
  statusSla: string;
  lewatText: string;
  wilayah: string;
  lateHours: number;
  active: boolean;
}

const topOf = (map: Map<string, number>) => [...map.entries()].sort((a, b) => b[1] - a[1])[0] || null;
const topList = (map: Map<string, number>, limit: number) =>
  [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, count]) => ({ name, count }));
const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) || 0) + 1);

function jamBucket(date: Date): string {
  const h = (date.getUTCHours() + 8) % 24;
  if (h >= 6 && h < 10) return "06.00-10.00";
  if (h >= 10 && h < 14) return "10.00-14.00";
  if (h >= 14 && h < 18) return "14.00-18.00";
  if (h >= 18) return "18.00-24.00";
  return "00.00-06.00";
}

/** getDireksiAduanInsightData_ : SLA mengikuti aturan respons dashboard web. */
async function getInsight(period: "today" | "month") {
  const rows = await prisma.aduan.findMany({
    where: { waktuMasuk: { gte: witaPeriodStart(period) } },
    include: { cabang: { select: { nama: true } } },
  });

  const perCabang = new Map<string, { c: CabangInsight; g: Map<string, number>; w: Map<string, number>; j: Map<string, number> }>();
  const byGangguan = new Map<string, number>();
  const byCabang = new Map<string, number>();
  const byWilayah = new Map<string, number>();
  const lateList: LateItem[] = [];
  let active = 0;
  let selesai = 0;
  let activeLewatSla = 0;
  let selesaiLewatSla = 0;

  for (const a of rows) {
    if (a.status === StatusAduan.BATAL) continue;
    const nama = a.cabang.nama;
    const jenis = JENIS_GANGGUAN_LABELS[a.jenisGangguan];
    const isActive = a.status !== StatusAduan.SELESAI;
    const sla = calculateSlaInfo(a);
    const activeLate = sla.statusCode === "ACTIVE_LATE";
    const doneLate = sla.statusCode === "RESPONDED_LATE";

    let entry = perCabang.get(nama);
    if (!entry) {
      entry = {
        c: {
          cabang: nama, total: 0, active: 0, selesai: 0, ditunda: 0, tinggiDarurat: 0, lewatSla: 0,
          activeLewatSla: 0, selesaiLewatSla: 0, selesaiPercent: 0, score: 0, risk: "Rendah",
          topGangguan: "-", topWilayah: "-", jamRawan: "-",
        },
        g: new Map(),
        w: new Map(),
        j: new Map(),
      };
      perCabang.set(nama, entry);
    }
    const c = entry.c;
    c.total++;
    if (isActive) {
      c.active++;
      active++;
    } else {
      c.selesai++;
      selesai++;
    }
    if (a.status === StatusAduan.DITUNDA) c.ditunda++;
    if (a.prioritas === "TINGGI" || a.prioritas === "DARURAT") c.tinggiDarurat++;
    if (activeLate) {
      c.activeLewatSla++;
      activeLewatSla++;
    }
    if (doneLate) {
      c.selesaiLewatSla++;
      selesaiLewatSla++;
    }
    if (activeLate || doneLate) {
      c.lewatSla++;
      lateList.push({
        id: a.id,
        cabang: nama,
        jenis,
        status: STATUS_LABELS[a.status],
        statusSla: sla.statusLabel,
        lewatText: sla.selisihText,
        wilayah: a.wilayah || "",
        lateHours: sla.lateHours,
        active: activeLate,
      });
    }
    bump(entry.g, jenis);
    if (a.wilayah) bump(entry.w, a.wilayah);
    bump(entry.j, jamBucket(a.waktuMasuk));
    bump(byGangguan, jenis);
    bump(byCabang, nama);
    if (a.wilayah) bump(byWilayah, a.wilayah);
  }

  const cabangList = [...perCabang.values()].map(({ c, g, w, j }) => {
    c.topGangguan = topOf(g)?.[0] || "-";
    c.topWilayah = topOf(w)?.[0] || "-";
    c.jamRawan = topOf(j)?.[0] || "-";
    c.selesaiPercent = c.total ? Math.round((c.selesai / c.total) * 100) : 0;
    c.score = c.total + c.active * 2 + c.lewatSla * 4 + c.ditunda * 2 + c.tinggiDarurat * 2;
    c.risk = c.activeLewatSla >= 3 || c.score >= 35 ? "Tinggi" : c.score >= 15 ? "Sedang" : "Rendah";
    return c;
  });
  cabangList.sort((a, b) => b.score - a.score || b.total - a.total);
  lateList.sort((a, b) => Number(b.active) - Number(a.active) || b.lateHours - a.lateHours);

  const total = active + selesai;
  const bulan = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Makassar" }).format(new Date());
  return {
    total,
    active,
    selesai,
    activeLewatSla,
    selesaiLewatSla,
    lewatSla: activeLewatSla + selesaiLewatSla,
    selesaiPercent: total ? Math.round((selesai / total) * 100) : 0,
    topCabang: topOf(byCabang),
    topGangguan: topOf(byGangguan),
    topCabangList: topList(byCabang, 12),
    topGangguanList: topList(byGangguan, 8),
    topWilayahList: topList(byWilayah, 8),
    cabangList,
    lateList,
    periodeLabel: period === "today" ? "Hari ini" : bulan,
  };
}

type Insight = Awaited<ReturnType<typeof getInsight>>;

function shortInsight(data: Insight): string {
  if (!data.total) return "Catatan: belum ada data cukup untuk membaca pola layanan.";
  if (data.activeLewatSla > 0) {
    return "Catatan: perlu perhatian pada aduan aktif yang sedang melewati SLA, terutama cabang dengan volume laporan tertinggi.";
  }
  if (data.selesaiLewatSla > 0) {
    return "Catatan: tidak ada kasus aktif yang lewat SLA, tetapi ada aduan yang direspons terlambat dan tetap perlu dievaluasi.";
  }
  if (data.active > data.selesai) {
    return "Catatan: aduan aktif masih lebih dominan, perlu percepatan update status dan tindak lanjut cabang.";
  }
  return `Catatan: pola bulan ini didominasi ${data.topGangguan?.[0] || "-"} dengan kontribusi tertinggi dari ${data.topCabang?.[0] || "-"}.`;
}

function diagnosisLine(c: CabangInsight): string {
  const top = c.topGangguan.toLowerCase();
  if (c.activeLewatSla > 0) {
    return "Masalah utama bukan hanya jumlah aduan, tetapi kecepatan penanganan karena masih ada laporan aktif yang melewati SLA.";
  }
  if (c.selesaiLewatSla > 0) {
    return "Tidak ada masalah aktif yang dominan, tetapi ada riwayat respons terlambat. Ini perlu menjadi bahan evaluasi kecepatan respon cabang.";
  }
  if (top.includes("air mati") || top.includes("tekanan")) {
    return "Pola gangguan mengarah ke distribusi/tekanan jaringan, sehingga perlu pengecekan zona layanan dan jam rawan.";
  }
  if (top.includes("pipa")) {
    return "Pola gangguan mengarah ke gangguan fisik jaringan, sehingga perlu pengecekan titik berulang dan prioritas perbaikan pipa.";
  }
  return "Cabang perlu dipantau dari kombinasi volume aduan, aduan aktif, dan pola gangguan dominan.";
}

const slaBreakdown = (c: { lewatSla: number; activeLewatSla: number; selesaiLewatSla: number }) =>
  `${c.lewatSla} (Aktif ${c.activeLewatSla}, respons telat ${c.selesaiLewatSla})`;

const MENU_DIREKSI_BTN: ReplyButton[] = [{ id: "DIREKSI_MENU", title: "Menu Direksi" }];

async function sendDireksiMenu(ctx: Ctx, prefix = ""): Promise<WaReply> {
  const nama = ctx.petugas.nama && ctx.petugas.nama !== "Direksi" ? ctx.petugas.nama : "Bapak/Ibu";
  const body = [
    ...(prefix ? [prefix, ""] : []),
    "🏢 *EXECUTIVE INSIGHT SIAGA TIARA*",
    "",
    `Halo ${nama}.`,
    "Silakan pilih informasi monitoring layanan:",
    "",
    "1. 📊 Ringkasan Layanan",
    "2. ⚠️ Cabang Perlu Perhatian",
    "3. ⏱️ Aduan Lewat SLA",
    "4. 🏢 Analisis Cabang",
    "5. 🤖 Tanya Asisten Virtual",
    "",
    "Ketik angka menu.",
    "",
    "_Khusus internal direksi/manajemen._",
  ].join("\n");
  const rows = [
    { id: "DIREKSI_RINGKASAN", title: "1. Ringkasan Layanan" },
    { id: "DIREKSI_PERHATIAN", title: "2. Cabang Perhatian" },
    { id: "DIREKSI_SLA", title: "3. Aduan Lewat SLA" },
    { id: "DIREKSI_ANALISIS", title: "4. Analisis Cabang" },
    { id: "DIREKSI_AI", title: "5. Tanya Asisten" },
  ];
  await sendKiriminInteractiveList(ctx.phone, body, "Pilih Menu", [{ title: "Monitoring", rows }], body);
  return { reply: body, action: "DIREKSI_MENU" };
}

async function direksiAskCabang(ctx: Ctx): Promise<WaReply> {
  const cabangs = await prisma.cabang.findMany({ where: { aktif: true }, orderBy: { createdAt: "asc" } });
  await setSessionState(ctx.phone, "DIREKSI_SELECT_CABANG_ANALYSIS", {});
  const reply = [
    "🏢 *Analisis Cabang*",
    "",
    "Ketik nama atau kode cabang yang ingin dianalisis:",
    "",
    ...cabangs.map((c) => `• ${c.nama} (*${c.kode}*)`),
    "",
    "Ketik *menu* untuk kembali.",
  ].join("\n");
  return sendWaReply(ctx.phone, reply, "DIREKSI_SELECT_CABANG", MENU_DIREKSI_BTN);
}

async function direksiAnalisisCabang(ctx: Ctx, cabangNama: string): Promise<WaReply> {
  const data = await getInsight("month");
  const c = data.cabangList.find((x) => x.cabang === cabangNama);
  if (!c || c.total === 0) {
    const reply = [
      "🏢 *Analisis Cabang*",
      "",
      `Cabang: *${cabangNama}*`,
      `Periode: ${data.periodeLabel}`,
      "",
      "Belum ada data aduan pada periode ini.",
      "",
      "Ketik *menu* untuk kembali.",
    ].join("\n");
    return sendWaReply(ctx.phone, reply, "DIREKSI_ANALISIS_CABANG_EMPTY", MENU_DIREKSI_BTN);
  }
  const reply = [
    `🏢 *Analisis ${c.cabang}*`,
    "",
    `Periode: ${data.periodeLabel}`,
    `Status risiko: *${c.risk}*`,
    "",
    "Ringkasan:",
    `- Total aduan: ${c.total}`,
    `- Aktif: ${c.active}`,
    `- Selesai: ${c.selesai} (${c.selesaiPercent}%)`,
    `- Lewat/Telat SLA: ${slaBreakdown(c)}`,
    `- Gangguan dominan: ${c.topGangguan}`,
    `- Wilayah dominan: ${c.topWilayah}`,
    `- Jam rawan: ${c.jamRawan}`,
    "",
    "Diagnosis:",
    diagnosisLine(c),
    "",
    "Rekomendasi:",
    "1. Fokuskan monitoring pada wilayah dominan.",
    "2. Prioritaskan aduan aktif yang sedang lewat SLA dan evaluasi riwayat respons terlambat.",
    "3. Wajibkan catatan penyebab lapangan saat status selesai.",
    "4. Evaluasi progres cabang selama 7 hari.",
    "",
    "Ketik *menu* untuk kembali.",
  ].join("\n");
  return sendWaReply(ctx.phone, reply, "DIREKSI_ANALISIS_CABANG", MENU_DIREKSI_BTN);
}


// --- Tanya Asisten Virtual (handleDireksiAiQuestion_ dkk.) ---

const DIREKSI_AI_START = [
  "🤖 *Tanya Asisten Virtual*",
  "",
  "Silakan tanya terkait data aduan SIAGA TIARA.",
  "Sesi ini tidak langsung selesai setelah 1 pertanyaan, jadi Bapak/Ibu bisa tanya lanjutan.",
  "",
  "Contoh:",
  "- Cabang bermasalah dimana?",
  "- Saran mengatasi masalah Cabang Praya?",
  "- Apakah Kepala Cabang Praya perlu dipindahkan ke Kopang?",
  "- Kenapa aduan bulan ini naik?",
  "",
  "Ketik *selesai* untuk menutup sesi AI.",
  "Ketik *menu* untuk kembali ke Executive Insight.",
].join("\n");

function looksLikeDireksiQuestion(lower: string): boolean {
  if (!lower) return false;
  if (lower.includes("?")) return true;
  return [
    "apakah", "apa ", "kenapa", "mengapa", "bagaimana", "gimana", "dimana", "di mana", "cabang", "saran", "rekomendasi",
    "masalah", "bermasalah", "perlu", "atasi", "mengatasi", "kinerja", "mutasi", "pindahkan", "ganti", "diganti",
    "terburuk", "terbaik", "naik", "turun", "evaluasi",
  ].some((w) => lower.includes(w));
}

interface DireksiHistory {
  q: string;
  a: string;
}

/** makeDireksiDataForAi_: ringkasan angka saja, tanpa nama/nomor HP pelanggan. */
function direksiDataForAi(data: Insight, target: CabangInsight | null) {
  const late = (active: boolean) =>
    data.lateList
      .filter((x) => x.active === active)
      .slice(0, 5)
      .map(({ id, cabang, jenis, status, statusSla, lewatText, wilayah }) => ({ id, cabang, jenis, status, statusSla, telat: lewatText, wilayah }));
  return {
    periode: data.periodeLabel,
    total_aduan: data.total,
    aktif: data.active,
    selesai: data.selesai,
    selesai_persen: data.selesaiPercent,
    lewat_sla_total: data.lewatSla,
    lewat_sla_aktif: data.activeLewatSla,
    selesai_terlambat_sla: data.selesaiLewatSla,
    ditunda: data.cabangList.reduce((n, c) => n + c.ditunda, 0),
    top_cabang: data.topCabangList.slice(0, 5),
    cabang_perlu_perhatian: data.cabangList.slice(0, 5),
    top_gangguan: data.topGangguanList.slice(0, 5),
    top_wilayah: data.topWilayahList.slice(0, 5),
    aduan_aktif_lewat_sla: late(true),
    riwayat_selesai_terlambat_sla: late(false),
    target_cabang: target,
  };
}

function direksiAiPrompt(question: string, ctx: Ctx, history: DireksiHistory[], data: Insight, target: CabangInsight | null): string {
  return [
    "Kamu adalah TIARA Asisten Virtual PERUMDA Tirta Ardhia Rinjani, asisten Executive Insight untuk SIAGA TIARA.",
    "",
    "Peran utama:",
    "- Menjawab pertanyaan direksi/manajemen dengan natural, nyambung, dan berbasis DATA SIAGA TIARA.",
    "- Jangan mengarang angka, nama cabang, wilayah, kejadian, penyebab, atau keputusan yang tidak ada di data.",
    "- Kalau data belum cukup atau sampelnya kecil, sebutkan keterbatasan data secara jelas.",
    "- Jangan terlalu percaya diri hanya dari 1-2 data. Hindari kata mutlak seperti pasti, sangat baik, wajib, harus, jika datanya belum kuat.",
    "- Gunakan bahasa Indonesia profesional, sederhana, dan cocok dibaca di WhatsApp.",
    "- Jawaban ideal 5-10 baris pendek. Boleh lebih panjang hanya kalau pertanyaannya meminta analisis mendalam.",
    "- Jangan mengulang salam seperti Selamat pagi/siang/malam pada jawaban lanjutan.",
    "- Jangan gunakan Markdown **double star**. Jika perlu penekanan, gunakan format WhatsApp satu bintang: *teks*.",
    "",
    "Cara memilih format jawaban:",
    "- Jangan memaksa semua jawaban memakai Kesimpulan/Alasan/Saran.",
    "- Untuk pertanyaan sederhana seperti jumlah aduan, cabang terbanyak, status hari ini: jawab langsung dan ringkas.",
    "- Untuk pertanyaan keputusan manajemen seperti mutasi, rotasi, kenaikan gaji, insentif, teguran, evaluasi kepala cabang: gunakan format Jawaban singkat, Dasar data, Catatan, Rekomendasi.",
    "- Untuk pertanyaan analisis kinerja cabang: gunakan Ringkasan, Temuan utama, Risiko, Tindak lanjut.",
    "- Untuk pertanyaan perbandingan cabang: tampilkan ranking/perbandingan singkat dan jelaskan indikatornya.",
    "- Untuk pertanyaan yang tidak bisa dijawab dari data SIAGA, katakan data SIAGA belum cukup dan sebutkan data tambahan yang dibutuhkan.",
    "",
    "Aturan keputusan besar:",
    "- Jangan memutuskan mutasi, pergantian jabatan, hukuman, kenaikan gaji, atau penilaian personal final.",
    "- Untuk SDM, berikan rekomendasi manajemen yang aman: evaluasi, pembinaan, pendampingan, monitoring 7-30 hari, atau rotasi sebagai opsi jika indikator tidak membaik.",
    "- Kenaikan gaji/insentif tidak boleh disimpulkan hanya dari data aduan. Sebutkan perlu data tambahan seperti kebijakan perusahaan, anggaran, masa kerja, beban kerja, penilaian kinerja, dan kehadiran.",
    "- Mutasi/rotasi tidak boleh disimpulkan hanya dari volume aduan. Lihat SLA, aduan aktif, selesai terlambat, tren, kendala lapangan, jumlah petugas, dan stok/material.",
    "",
    "Aturan data rendah:",
    "- Jika target cabang hanya punya total aduan kurang dari 5 atau selesai kurang dari 3, wajib tulis: Data masih rendah, jadi belum cukup kuat untuk keputusan akhir.",
    "- Jika persentase 100% muncul dari data sangat sedikit, jelaskan bahwa itu indikator awal, bukan bukti kinerja final.",
    "",
    "Larangan output:",
    "- Jangan menyebut token, API key, nomor HP pelanggan, atau data sensitif yang tidak perlu.",
    "- Jangan menampilkan nama field JSON mentah seperti lewat_sla_total atau selesai_terlambat_sla. Ubah menjadi bahasa manusia: aktif lewat SLA, selesai terlambat, telat sekian jam.",
    "- Jangan menutup jawaban dengan kalimat generik yang tidak perlu.",
    "",
    "Profil penanya:",
    JSON.stringify({ nama: ctx.petugas.nama || "Direksi", jabatan: ctx.petugas.role || "Direksi/Manajemen" }),
    "",
    "Riwayat percakapan singkat:",
    JSON.stringify(history.slice(-4)),
    "",
    "Data ringkas SIAGA TIARA:",
    JSON.stringify(direksiDataForAi(data, target)),
    "",
    "Pertanyaan terbaru:",
    question,
    "",
    "Instruksi akhir:",
    "- Jawab pertanyaan terbaru secara langsung dulu, baru beri penjelasan seperlunya.",
    "- Fokus pada cabang/topik yang ditanya. Jangan melebar ke cabang lain kecuali perlu perbandingan.",
    "- Jika memakai angka, pastikan angka berasal dari data ringkas.",
    "- Pastikan jawaban selesai utuh, tidak menggantung di tengah kata/kalimat.",
  ].join("\n");
}

function direksiFallbackNote(error: string): string {
  if (/503|high demand|overload|unavailable/i.test(error)) return "AI sedang sibuk sementara, jadi saya tampilkan analisis dari hitungan data SIAGA dulu.";
  if (/429|rate limit|quota/i.test(error)) return "Kuota/rate limit AI sedang terbatas, jadi saya tampilkan analisis dari hitungan data SIAGA dulu.";
  if (/api key|belum disimpan|nonaktif|permission|403|401/i.test(error)) return "API AI belum aktif/izin belum sesuai, jadi saya tampilkan analisis dari hitungan data SIAGA dulu.";
  return "Jawaban sementara dibuat dari hitungan data SIAGA.";
}

const cabangIndicatorLines = (c: CabangInsight) => [
  `- Total aduan: ${c.total}`,
  `- Aduan aktif: ${c.active}`,
  `- Lewat/Telat SLA: ${c.lewatSla} (Aktif ${c.activeLewatSla}, selesai telat ${c.selesaiLewatSla})`,
  `- Gangguan dominan: ${c.topGangguan}`,
  `- Wilayah dominan: ${c.topWilayah}`,
];

/** buildDireksiAIWithoutGeminiReply_: jawaban dari hitungan data bila AI mati/gagal. */
function direksiRuleBasedReply(question: string, data: Insight, target: CabangInsight | null, error: string): string {
  const q = question.toLowerCase();
  const top = data.cabangList[0] || null;
  const isHr = /kepala|kacab|pegawai|petugas/.test(q) && /pecat|copot|ganti|mutasi|pindah|rotasi/.test(q);
  const lines = ["🤖 *TIARA Asisten Virtual - Mode Data Sistem*", "", direksiFallbackNote(error), ""];
  const c = target || top;

  if (isHr) {
    lines.push(
      "Untuk pertanyaan yang menyangkut pegawai/jabatan, SIAGA TIARA tidak memberikan keputusan personal seperti pecat, copot, atau mutasi langsung.",
      "",
      "Yang bisa dibaca dari sistem adalah indikator layanan cabang sebagai bahan evaluasi manajemen."
    );
    if (c) lines.push("", "Indikator cabang yang perlu dilihat saat ini:", `- Cabang perhatian: *${c.cabang}*`, ...cabangIndicatorLines(c));
    lines.push(
      "",
      "Rekomendasi aman:",
      "1. Lakukan evaluasi kinerja cabang 30 hari.",
      "2. Tetapkan target penurunan aduan aktif dan keterlambatan SLA.",
      "3. Minta rencana tindak lanjut dari kepala cabang terkait.",
      "4. Jika tidak ada perbaikan, direksi dapat mempertimbangkan pembinaan, pendampingan, atau rotasi sesuai kebijakan perusahaan.",
      "",
      "Kesimpulan: data SIAGA dapat menjadi dasar evaluasi, bukan dasar keputusan pecat/copot secara langsung."
    );
    return lines.join("\n");
  }
  if (target) {
    lines.push(`*${target.cabang}* (${data.periodeLabel}) - risiko *${target.risk}*`, ...cabangIndicatorLines(target), `- Jam rawan: ${target.jamRawan}`, "", diagnosisLine(target));
    return lines.join("\n");
  }
  if (top) {
    lines.push(
      `Cabang yang paling perlu perhatian saat ini adalah *${top.cabang}*.`,
      "",
      "Alasannya:",
      ...cabangIndicatorLines(top),
      "",
      "Saran awal: lakukan monitoring 7 hari, fokus pada wilayah dominan, selesaikan aduan aktif yang lewat SLA, dan evaluasi riwayat selesai terlambat."
    );
  } else {
    lines.push("Belum ada data cukup untuk membuat analisis cabang.");
  }
  return lines.join("\n");
}

function normalizeDireksiAiReply(text: string): string {
  const empty = "Belum ada jawaban yang bisa dibuat dari data saat ini.";
  let t = String(text || "").trim();
  if (!t) return empty;
  t = t
    .replace(/\r/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*([^*\n][\s\S]*?[^*\n])\*\*/g, "*$1*")
    .replace(/__([^_\n][\s\S]*?[^_\n])__/g, "*$1*")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\blewat_sla_total\b/gi, "total lewat/telat SLA")
    .replace(/\blewat_sla_aktif\b/gi, "aktif lewat SLA")
    .replace(/\bselesai_terlambat_sla\b/gi, "selesai terlambat SLA")
    .replace(/\baduan_lewat_sla\b/gi, "aduan lewat SLA")
    .replace(/^(Selamat\s+(pagi|siang|sore|malam),?\s+[^.\n]+\.?\s*)\n+/i, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return fixUnbalancedWhatsAppBold(t) || empty;
}

/** Potong jawaban panjang di batas paragraf/kalimat (maks 5 bagian). */
function splitForWhatsApp(text: string, maxLen = 1850): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > maxLen && parts.length < 4) {
    const slice = rest.slice(0, maxLen);
    const best = Math.max(...["\n\n", "\n• ", "\n", ". ", "? ", "! "].map((sep) => slice.lastIndexOf(sep)));
    let cut = maxLen;
    if (best > Math.floor(maxLen * 0.55)) cut = /[.?!]/.test(rest.charAt(best)) ? best + 1 : best;
    else {
      const space = slice.lastIndexOf(" ");
      if (space > Math.floor(maxLen * 0.7)) cut = space;
    }
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts.filter(Boolean);
}

async function direksiAiQuestion(ctx: Ctx, rawQuestion: string, sessionData: SessionData): Promise<WaReply> {
  const question = rawQuestion.trim().slice(0, 1500);
  let history = (Array.isArray(sessionData.history) ? sessionData.history : []) as DireksiHistory[];
  const [data, cfg] = await Promise.all([getInsight("month"), getAiConfig()]);
  // Cabang yang disebut di pertanyaan (nama terpanjang dulu: "Praya Barat Daya" sebelum "Praya").
  const qKey = normalizeCaptionMatchText(question);
  const target =
    [...data.cabangList]
      .sort((a, b) => b.cabang.length - a.cabang.length)
      .find((c) => qKey.includes(normalizeCaptionMatchText(c.cabang.replace(/^cabang\s+/i, "")))) || null;

  let ai: AiResult;
  if (!cfg.direksiEnabled) ai = { success: false, error: "AI Direksi nonaktif." };
  else {
    const messages: AiMessage[] = [];
    for (const h of history.slice(-4)) {
      if (h?.q) messages.push({ role: "user", content: String(h.q) });
      if (h?.a) messages.push({ role: "assistant", content: String(h.a).slice(0, 1200) });
    }
    messages.push({ role: "user", content: direksiAiPrompt(question, ctx, history, data, target) });
    ai = await callSharedAi(messages, {
      system:
        "Kamu adalah TIARA Asisten Virtual PERUMDA Tirta Ardhia Rinjani untuk Executive Insight SIAGA TIARA. Jawab berdasarkan data yang diberikan. Jangan mengarang data.",
      maxTokens: 1400,
      temperature: 0.35,
      timeoutSeconds: Math.max(cfg.timeoutSeconds, 25),
    });
  }

  const ok = ai.success && Boolean(ai.text);
  const reply = normalizeDireksiAiReply(ok ? ai.text || "" : direksiRuleBasedReply(question, data, target, ai.error || ""));
  history = [...history, { q: question, a: reply.slice(0, 700) }].slice(-4);
  const parts = splitForWhatsApp(reply);
  const first = parts.shift() || reply;
  await setSessionState(ctx.phone, "DIREKSI_AI_CHAT", { history, pendingReplyParts: parts });

  const footer = parts.length
    ? "_Jawaban masih ada lanjutannya. Ketik *lanjut* untuk sambungan._"
    : "_Anda bisa tanya lanjutan. Ketik *selesai* untuk menutup sesi AI._";
  return sendWaReply(ctx.phone, `${first}\n\n${footer}`, ok ? "DIREKSI_AI_REPLY" : "DIREKSI_AI_FALLBACK");
}

async function direksiAiContinuation(ctx: Ctx): Promise<WaReply> {
  const data = ctx.session.data;
  const pending = (Array.isArray(data.pendingReplyParts) ? [...data.pendingReplyParts] : []) as string[];
  if (!pending.length) {
    return sendWaReply(
      ctx.phone,
      "Tidak ada lanjutan jawaban yang tertunda.\n\nSilakan tulis pertanyaan berikutnya, atau ketik *selesai* untuk menutup sesi AI.",
      "DIREKSI_AI_NO_CONTINUATION"
    );
  }
  const next = String(pending.shift() || "").trim();
  await setSessionState(ctx.phone, "DIREKSI_AI_CHAT", { ...data, pendingReplyParts: pending });
  const footer = pending.length
    ? "_Masih ada sambungan. Ketik *lanjut* lagi._"
    : "_Sambungan selesai. Anda bisa tanya lanjutan atau ketik *selesai* untuk menutup sesi AI._";
  return sendWaReply(ctx.phone, `${next}\n\n${footer}`, "DIREKSI_AI_CONTINUATION");
}

/** handleDireksiWhatsAppMessage_ */
async function handleDireksiMessage(ctx: Ctx): Promise<WaReply> {
  const { phone, session } = ctx;
  const lower = ctx.lower.replace(/[*_`~]/g, "").replace(/^[.!?,;:\s]+|[.!?,;:\s]+$/g, "");
  const isMenu = lower === "menu" || lower === "menu utama" || lower === "direksi menu" || isGreeting(lower);

  if (isCancelCommand(lower)) {
    await clearSessionState(phone);
    return sendDireksiMenu(ctx, "Baik, percakapan direksi dibatalkan.");
  }
  if (isMenu) {
    await clearSessionState(phone);
    return sendDireksiMenu(ctx);
  }

  if (session.state === "DIREKSI_AI_CHAT") {
    if (["selesai", "keluar", "stop", "akhiri", "tutup"].includes(lower)) {
      await clearSessionState(phone);
      return sendDireksiMenu(ctx, "Baik, sesi *Tanya Asisten Virtual* ditutup.");
    }
    if (["lanjut", "lanjutkan", "sambung", "next"].includes(lower)) return direksiAiContinuation(ctx);
    return direksiAiQuestion(ctx, ctx.message, session.data);
  }

  if (session.state === "DIREKSI_SELECT_CABANG_ANALYSIS") {
    const selected = await resolveAdminCabang(ctx.message);
    if (!selected) return direksiAskCabang(ctx);
    await clearSessionState(phone);
    return direksiAnalisisCabang(ctx, selected.nama);
  }

  if (lower === "1" || lower.includes("ringkasan")) {
    const [today, month] = await Promise.all([getInsight("today"), getInsight("month")]);
    const reply = [
      "📊 *Ringkasan Layanan SIAGA TIARA*",
      "",
      "*Hari ini*",
      `Total aduan: *${today.total}*`,
      `Aktif: ${today.active} | Selesai: ${today.selesai} | Lewat/Telat SLA: ${today.lewatSla}`,
      "",
      "*Bulan ini*",
      `Total aduan: *${month.total}*`,
      `Aktif: ${month.active} | Selesai: ${month.selesai} | Lewat/Telat SLA: ${slaBreakdown(month)}`,
      `Tingkat selesai: *${month.selesaiPercent}%*`,
      "",
      `Cabang tertinggi: *${month.topCabang?.[0] || "-"}* (${month.topCabang?.[1] || 0})`,
      `Gangguan dominan: *${month.topGangguan?.[0] || "-"}* (${month.topGangguan?.[1] || 0})`,
      "",
      shortInsight(month),
      "",
      "Ketik *menu* untuk kembali.",
    ].join("\n");
    return sendWaReply(phone, reply, "DIREKSI_RINGKASAN", MENU_DIREKSI_BTN);
  }

  if (lower === "2" || lower.includes("perhatian") || lower.includes("bermasalah") || lower.includes("rawan")) {
    const data = await getInsight("month");
    const list = data.cabangList.slice(0, 3);
    if (!list.length) {
      return sendWaReply(phone, "⚠️ *Cabang Perlu Perhatian*\n\nBelum ada data aduan bulan ini.", "DIREKSI_CABANG_PERHATIAN_EMPTY", MENU_DIREKSI_BTN);
    }
    const lines = [
      "⚠️ *Cabang Perlu Perhatian*",
      "",
      `Periode: ${data.periodeLabel}`,
      "",
      "Penilaian memakai kombinasi total aduan, aduan aktif, lewat SLA, ditunda, prioritas tinggi/darurat, dan pola gangguan.",
    ];
    list.forEach((c, i) => {
      lines.push("", `${i + 1}. *${c.cabang}*`);
      lines.push(`Skor perhatian: ${c.score} | Risiko: *${c.risk}*`);
      lines.push(`Total: ${c.total} | Aktif: ${c.active} | Lewat/Telat SLA: ${slaBreakdown(c)}`);
      lines.push(`Dominan: ${c.topGangguan} | Wilayah: ${c.topWilayah}`);
    });
    lines.push("", "Catatan: ini indikator layanan, bukan penilaian personal pegawai.");
    return sendWaReply(phone, lines.join("\n"), "DIREKSI_CABANG_PERHATIAN", MENU_DIREKSI_BTN);
  }

  if (lower === "3" || lower.includes("sla") || lower.includes("lewat")) {
    const data = await getInsight("month");
    const list = data.lateList.slice(0, 10);
    if (!list.length) {
      const reply = [
        "⏱️ *Aduan Lewat / Terlambat SLA*",
        "",
        `Untuk periode ${data.periodeLabel}, belum ada aduan aktif yang melewati SLA dan belum ada aduan yang direspons terlambat.`,
        "",
        "Kondisi ini baik untuk dipertahankan.",
      ].join("\n");
      return sendWaReply(phone, reply, "DIREKSI_SLA_EMPTY", MENU_DIREKSI_BTN);
    }
    const lines = [
      "⏱️ *Aduan Lewat / Terlambat SLA*",
      "",
      `Periode: ${data.periodeLabel}`,
      `Aktif lewat SLA: *${data.activeLewatSla}*`,
      `Respons terlambat: *${data.selesaiLewatSla}*`,
      "",
      "Daftar prioritas/riwayat:",
    ];
    list.forEach((a, i) => {
      lines.push("", `${i + 1}. *${a.id}*`, `${a.cabang} | ${a.jenis} | ${a.status}`);
      lines.push(`SLA: *${a.statusSla}*`, `Telat: *${a.lewatText}*`);
      if (a.wilayah) lines.push(`Wilayah: ${a.wilayah}`);
    });
    lines.push("", "Catatan: SLA dihitung dari waktu masuk sampai aduan direspons petugas.");
    return sendWaReply(phone, lines.join("\n"), "DIREKSI_SLA", MENU_DIREKSI_BTN);
  }

  if (lower === "4" || lower.includes("analisis cabang")) {
    const fromText = lower === "4" ? null : await resolveAdminCabang(ctx.message.replace(/analisis\s+cabang/i, ""));
    if (fromText) return direksiAnalisisCabang(ctx, fromText.nama);
    return direksiAskCabang(ctx);
  }

  const directId = extractAduanId(ctx.message);
  if (directId) {
    const d = await findAduanByFlexibleId(directId);
    if (d) return sendWaReply(phone, buildTrackingReply(d, d.dokumentasi.length), "DIREKSI_ADUAN_DETAIL", MENU_DIREKSI_BTN);
  }

  if (lower === "5" || lower.includes("asisten virtual") || lower.includes("tanya ai") || lower.startsWith("ai")) {
    await setSessionState(phone, "DIREKSI_AI_CHAT", { history: [] });
    return sendWaReply(phone, DIREKSI_AI_START, "DIREKSI_AI_START");
  }
  // Direksi langsung bertanya tanpa membuka menu 5: masuk mode tanya.
  if (looksLikeDireksiQuestion(lower)) return direksiAiQuestion(ctx, ctx.message, { history: [] });
  return sendDireksiMenu(ctx);
}

// =====================================================================
// ENTRY POINT
// =====================================================================

export async function handleStaffWhatsAppMessage(inbound: StaffInbound, petugas: StaffPetugas): Promise<WaReply> {
  const roleText = `${petugas.role} ${petugas.cabang.nama} ${petugas.nama}`;
  const isDireksi = /direksi|direktur|dirut|manajemen|executive/i.test(roleText);
  const isAdmin = isDireksi || /admin|pusat/i.test(`${petugas.role} ${petugas.cabang.nama}`);

  const command = staffInteractiveToCommand(inbound.interactiveId);
  const rawText = String(inbound.text || "").trim();
  const message = command || (/^\[(FOTO|VIDEO)_WHATSAPP\]$/.test(rawText) ? inbound.mediaCaption || "" : rawText);
  const session = await getSessionState(inbound.phone);

  const ctx: Ctx = {
    phone: inbound.phone,
    petugas,
    isAdmin,
    message,
    lower: message.toLowerCase().trim(),
    mediaUrl: inbound.mediaUrl || "",
    session,
  };

  // Direksi memakai menu monitoring; perintah petugas/admin tetap bisa dipakai lewat awalan atau foto.
  const usesStaffCommand =
    Boolean(ctx.mediaUrl) || /^(petugas|admin) /.test(ctx.lower) || session.state.startsWith("PETUGAS_") || session.state.startsWith("ADMIN_");
  if (isDireksi && !usesStaffCommand) return handleDireksiMessage(ctx);
  return handlePetugasMessage(ctx);
}
