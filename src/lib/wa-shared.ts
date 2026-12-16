import { StatusAduan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatWitaDateTime } from "@/lib/phone";
import { JENIS_GANGGUAN_LABELS, STATUS_LABELS } from "@/lib/constants";
import { sendKiriminReplyButtons, sendKiriminText, type ReplyButton } from "@/lib/kirimin";
import type { StatusLabel } from "@/lib/wa-keywords";

/** Sesi percakapan WhatsApp (tabel WhatsAppSession) dan balasan yang dipakai bersama pelanggan & petugas. */

export interface SessionData {
  [key: string]: unknown;
}

export interface WaSession {
  state: string;
  data: SessionData;
  updatedAt: Date | null;
}

export async function getSessionState(phone: string): Promise<WaSession> {
  const row = await prisma.whatsAppSession.findUnique({ where: { phone } });
  if (!row) return { state: "MAIN", data: {}, updatedAt: null };

  // ADMIN_HANDOFF bertahan 24 jam, sesi lain 15 menit
  const ttlMs = row.state === "ADMIN_HANDOFF" ? 24 * 3600 * 1000 : 15 * 60 * 1000;
  if (Date.now() - row.updatedAt.getTime() > ttlMs) {
    await prisma.whatsAppSession.deleteMany({ where: { phone } });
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

export async function setSessionState(phone: string, state: string, data: SessionData = {}) {
  await prisma.whatsAppSession.upsert({
    where: { phone },
    update: { state, dataJson: JSON.stringify(data) },
    create: { phone, state, dataJson: JSON.stringify(data) },
  });
}

export async function clearSessionState(phone: string) {
  await prisma.whatsAppSession.deleteMany({ where: { phone } });
}

export interface WaReply {
  reply: string;
  action: string;
}

/** Kirim balasan teks; tombol hanya dipakai bila isi pesan muat di batas tombol WhatsApp. */
export async function sendWaReply(
  phone: string,
  reply: string,
  action: string,
  buttons?: ReplyButton[]
): Promise<WaReply> {
  if (buttons && buttons.length && reply.length <= 1000) {
    await sendKiriminReplyButtons(phone, reply, buttons.slice(0, 3), action);
  } else {
    await sendKiriminText(phone, reply, { messageType: action });
  }
  return { reply, action };
}

export const STATUS_LABEL_TO_ENUM: Record<StatusLabel, StatusAduan> = {
  Baru: StatusAduan.BARU,
  Direspons: StatusAduan.DIRESPONS,
  Proses: StatusAduan.PROSES,
  "Dalam Pengerjaan": StatusAduan.DALAM_PENGERJAAN,
  Kendala: StatusAduan.KENDALA,
  Selesai: StatusAduan.SELESAI,
  Ditunda: StatusAduan.DITUNDA,
  Batal: StatusAduan.BATAL,
};

const STATUS_ICON: Record<StatusAduan, string> = {
  BARU: "🆕",
  DIRESPONS: "👀",
  PROSES: "🔧",
  DALAM_PENGERJAAN: "🔧",
  KENDALA: "⚠️",
  SELESAI: "✅",
  DITUNDA: "⏸️",
  BATAL: "❌",
};

const STATUS_PROGRESS: Record<StatusAduan, string> = {
  BARU: "Aduan sudah masuk dan menunggu tindak lanjut.",
  DIRESPONS: "Aduan sudah direspons petugas.",
  PROSES: "Aduan sedang dalam proses penanganan.",
  DALAM_PENGERJAAN: "Aduan sedang dalam pengerjaan petugas.",
  KENDALA: "Penanganan aduan sedang terkendala.",
  SELESAI: "Aduan telah selesai ditangani.",
  DITUNDA: "Aduan sementara ditunda.",
  BATAL: "Aduan dibatalkan.",
};

export const ALASAN_LABEL: Record<
  typeof StatusAduan.KENDALA | typeof StatusAduan.DITUNDA,
  string
> = {
  KENDALA: "Alasan kendala",
  DITUNDA: "Alasan penundaan",
};

export function alasanStatus(
  status: StatusAduan,
  logs?: { statusBaru: StatusAduan; keterangan: string | null; waktu: Date | string }[] | null
): string | null {
  if (status !== StatusAduan.KENDALA && status !== StatusAduan.DITUNDA) return null;

  let newest: { waktu: number; keterangan: string } | null = null;
  for (const log of logs || []) {
    if (log.statusBaru !== status) continue;
    const keterangan = log.keterangan?.trim() || "";
    if (!keterangan || keterangan.startsWith("Status diperbarui dari")) continue;
    const waktu = log.waktu instanceof Date ? log.waktu.getTime() : new Date(log.waktu).getTime();
    const order = Number.isFinite(waktu) ? waktu : Number.NEGATIVE_INFINITY;
    if (!newest || order > newest.waktu) newest = { waktu: order, keterangan };
  }

  return newest?.keterangan.slice(0, 300) || null;
}

export interface TrackingAduan {
  id: string;
  status: StatusAduan;
  namaPelanggan: string;
  noPelanggan: string;
  jenisGangguan: keyof typeof JENIS_GANGGUAN_LABELS;
  waktuMasuk: Date;
  waktuSelesai: Date | null;
  linkMaps: string | null;
  cabang: { nama: string };
  statusLogs?: { statusBaru: StatusAduan; keterangan: string | null; waktu: Date | string }[] | null;
}

/** buildWhatsAppTrackingReply_ : tanpa data internal (prioritas, unit, catatan). */
export function buildTrackingReply(d: TrackingAduan, docCount = 0, trackingUrl = ""): string {
  const alasan = alasanStatus(d.status, d.statusLogs);
  const lines = [
    "🔎 *Status Aduan SIAGA TIARA*",
    "",
    `ID Aduan: *${d.id}*`,
    `Status: ${STATUS_ICON[d.status]} *${STATUS_LABELS[d.status]}*`,
    `Tahap: ${STATUS_PROGRESS[d.status]}`,
    ...(
      alasan
        ? [
            `${ALASAN_LABEL[d.status as typeof StatusAduan.KENDALA | typeof StatusAduan.DITUNDA]}: ${alasan}`,
          ]
        : []
    ),
    "",
    `Nama: ${d.namaPelanggan || "-"}`,
    `Cabang: ${d.cabang.nama}`,
    `No Pelanggan: ${d.noPelanggan || "-"}`,
    `Jenis: ${JENIS_GANGGUAN_LABELS[d.jenisGangguan]}`,
    "",
    `Waktu masuk: ${formatWitaDateTime(d.waktuMasuk)}`,
  ];
  if (d.status === StatusAduan.SELESAI && d.waktuSelesai) {
    lines.push(`Waktu selesai: ${formatWitaDateTime(d.waktuSelesai)}`);
  }
  if (d.linkMaps) lines.push(`Maps: ${d.linkMaps}`);
  if (docCount > 0) {
    lines.push("", `📷 Dokumentasi foto tersedia: *${docCount} file*${trackingUrl ? " (lihat di link pantau)" : ""}.`);
  }
  if (trackingUrl) lines.push("", "Pantau progres aduan:", trackingUrl);
  lines.push("", "Ketik *menu* untuk kembali ke layanan utama.");
  return lines.join("\n");
}

export function buildNotFoundReply(id: string): string {
  return [
    "⚠️ *ID Aduan Tidak Ditemukan*",
    "",
    "ID yang dikirim:",
    `*${id || "-"}*`,
    "",
    "Pastikan format ID benar.",
    "Contoh: *PRY7K2A*",
    "",
    "Atau pilih *Cek Status Aduan* untuk menampilkan aduan terbaru dari nomor WhatsApp ini.",
    "Ketik *menu* untuk kembali ke layanan utama.",
  ].join("\n");
}

/** Awal hari ini dan awal bulan ini menurut WITA (UTC+8). */
export function witaPeriodStart(period: "today" | "month", now = new Date()): Date {
  const shifted = new Date(now.getTime() + 8 * 3600 * 1000);
  shifted.setUTCHours(0, 0, 0, 0);
  if (period === "month") shifted.setUTCDate(1);
  return new Date(shifted.getTime() - 8 * 3600 * 1000);
}
