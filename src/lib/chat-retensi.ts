import path from "node:path";
import { StatusAduan } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRuntimeSettingNumber } from "@/lib/settings";
import { deleteStored } from "@/lib/storage";

export const CHAT_HAPUS_HARI_KEY = "CHAT_HAPUS_OTOMATIS_HARI";
export const CHAT_HAPUS_HARI_MIN = 30;
export const FOTO_HAPUS_HARI_KEY = "FOTO_TIKET_HAPUS_OTOMATIS_HARI";
export const FOTO_HAPUS_HARI_MIN = 90;
const TERAKHIR_KEY = "CHAT_HAPUS_OTOMATIS_TERAKHIR";
const FOTO_TERAKHIR_KEY = "FOTO_TIKET_HAPUS_OTOMATIS_TERAKHIR";
const JEDA_MS = 24 * 3600_000;
const JEDA_LANJUT_MS = 10 * 60_000;
const UKURAN_BATCH = 500;
const MAKS_BATCH = 10;
const STATUS_TIKET_TUNTAS: StatusAduan[] = [StatusAduan.SELESAI, StatusAduan.BATAL];

let cekBerikutnya = 0;

export interface HasilHapusChat {
  jalan: boolean;
  pesan: number;
  chat: number;
  berkas: number;
}

// Jadwal berikutnya dicatat bersama batas umurnya, jadi mengubah pengaturan langsung berlaku.
async function sudahWaktunya(key: string, hari: number, kini: Date): Promise<boolean> {
  const terakhir = await prisma.systemSetting.findUnique({ where: { key } });
  const [berikutnya, hariLama] = String(terakhir?.value || "").split(":");
  return !(Number(hariLama) === hari && kini.getTime() < Number(berikutnya));
}

function tandai(key: string, hari: number, berikutnya: number, kini: Date, jumlah: number) {
  const value = `${berikutnya}:${hari}:${kini.getTime()}:${jumlah}`;
  return prisma.systemSetting.upsert({
    where: { key },
    create: { key, value, description: "Jadwal pembersihan data lama berikutnya" },
    update: { value },
  });
}

/** Berkas milik sistem ini (Vercel Blob atau /api/files); URL pihak lain tidak disentuh. */
function kunciBerkas(url: string): string | null {
  if (url.startsWith("/api/files/")) return path.basename(url.split("?")[0]);
  if (/^https:\/\/[^/]+\.blob\.vercel-storage\.com\//i.test(url)) return url;
  return null;
}

/**
 * Hapus isi Chat Pelanggan yang lebih tua dari batas di pengaturan (0 = mati).
 * Hanya database dan berkas sistem ini; percakapan di WhatsApp/Instagram/Facebook tidak tersentuh.
 * Chat yang tiketnya masih terbuka dilewati; tiket dan fotonya tidak pernah dihapus.
 */
export async function hapusChatLama(paksa = false, kini = new Date()): Promise<HasilHapusChat> {
  const kosong: HasilHapusChat = { jalan: false, pesan: 0, chat: 0, berkas: 0 };
  const hari = Math.floor(await getRuntimeSettingNumber(CHAT_HAPUS_HARI_KEY, 0));
  if (hari < CHAT_HAPUS_HARI_MIN) return kosong;

  if (!paksa && !(await sudahWaktunya(TERAKHIR_KEY, hari, kini))) return kosong;

  const batas = new Date(kini.getTime() - hari * 86400_000);

  const bertiket = await prisma.chatAdminQueue.findMany({
    where: { aduanId: { not: null } },
    select: { id: true, aduanId: true },
  });
  const tiketTerbuka = new Set(
    (
      await prisma.aduan.findMany({
        where: {
          id: { in: bertiket.map((q) => q.aduanId as string) },
          status: { notIn: STATUS_TIKET_TUNTAS },
        },
        select: { id: true },
      })
    ).map((a) => a.id)
  );
  const dilewati = bertiket.filter((q) => tiketTerbuka.has(q.aduanId as string)).map((q) => q.id);

  let pesan = 0;
  let berkas = 0;
  let penuh = false;
  for (let i = 0; i < MAKS_BATCH; i++) {
    const lama = await prisma.crmMessage.findMany({
      where: { createdAt: { lt: batas }, queueId: { notIn: dilewati } },
      select: { id: true, mediaUrl: true },
      orderBy: { createdAt: "asc" },
      take: UKURAN_BATCH,
    });
    if (lama.length === 0) break;
    const hapus = await prisma.crmMessage.deleteMany({ where: { id: { in: lama.map((m) => m.id) } } });
    pesan += hapus.count;

    const urls = Array.from(new Set(lama.map((m) => m.mediaUrl).filter((u): u is string => Boolean(u))));
    if (urls.length > 0) {
      const [dipakaiTiket, dipakaiChat] = await Promise.all([
        prisma.dokumentasiAduan.findMany({ where: { fotoUrl: { in: urls }, isValid: true }, select: { fotoUrl: true } }),
        prisma.crmMessage.findMany({ where: { mediaUrl: { in: urls } }, select: { mediaUrl: true } }),
      ]);
      const dipakai = new Set([...dipakaiTiket.map((d) => d.fotoUrl), ...dipakaiChat.map((m) => m.mediaUrl)]);
      for (const url of urls) {
        const kunci = kunciBerkas(url);
        if (!kunci || dipakai.has(url)) continue;
        await deleteStored(url, kunci);
        berkas++;
      }
    }
    if (lama.length < UKURAN_BATCH) break;
    penuh = i === MAKS_BATCH - 1;
  }

  const chat = await prisma.chatAdminQueue.deleteMany({
    where: {
      id: { notIn: dilewati },
      status: "RESOLVED",
      updatedAt: { lt: batas },
      messages: { none: {} },
    },
  });

  // Dicatat setelah selesai: kalau proses terputus di tengah, kunjungan berikutnya melanjutkan.
  await tandai(TERAKHIR_KEY, hari, kini.getTime() + (penuh ? JEDA_LANJUT_MS : JEDA_MS), kini, pesan);
  if (pesan > 0 || chat.count > 0) {
    console.log(`[chat-retensi] terhapus ${pesan} pesan, ${chat.count} chat, ${berkas} berkas (> ${hari} hari)`);
  }
  return { jalan: true, pesan, chat: chat.count, berkas };
}

export interface HasilHapusFoto {
  jalan: boolean;
  foto: number;
  berkas: number;
}

/**
 * Hapus foto tiket yang sudah Selesai/Batal lebih lama dari batas di pengaturan (0 = mati).
 * Data tiket, riwayat status, dan penilaian tetap; tiket yang masih terbuka tidak disentuh.
 */
export async function hapusFotoTiketLama(paksa = false, kini = new Date()): Promise<HasilHapusFoto> {
  const kosong: HasilHapusFoto = { jalan: false, foto: 0, berkas: 0 };
  const hari = Math.floor(await getRuntimeSettingNumber(FOTO_HAPUS_HARI_KEY, 0));
  if (hari < FOTO_HAPUS_HARI_MIN) return kosong;
  if (!paksa && !(await sudahWaktunya(FOTO_TERAKHIR_KEY, hari, kini))) return kosong;

  const batas = new Date(kini.getTime() - hari * 86400_000);
  let foto = 0;
  let berkas = 0;
  let penuh = false;
  for (let i = 0; i < MAKS_BATCH; i++) {
    const lama = await prisma.dokumentasiAduan.findMany({
      where: {
        isValid: true,
        aduan: {
          status: { in: STATUS_TIKET_TUNTAS },
          OR: [{ waktuSelesai: { lt: batas } }, { waktuSelesai: null, updatedAt: { lt: batas } }],
        },
      },
      select: { id: true, fotoUrl: true },
      take: UKURAN_BATCH,
    });
    if (lama.length === 0) break;
    const ubah = await prisma.dokumentasiAduan.updateMany({
      where: { id: { in: lama.map((d) => d.id) } },
      data: { isValid: false },
    });
    foto += ubah.count;

    const urls = Array.from(new Set(lama.map((d) => d.fotoUrl).filter(Boolean)));
    const [dipakaiTiket, dipakaiChat] = await Promise.all([
      prisma.dokumentasiAduan.findMany({ where: { fotoUrl: { in: urls }, isValid: true }, select: { fotoUrl: true } }),
      prisma.crmMessage.findMany({ where: { mediaUrl: { in: urls } }, select: { mediaUrl: true } }),
    ]);
    const dipakai = new Set([...dipakaiTiket.map((d) => d.fotoUrl), ...dipakaiChat.map((m) => m.mediaUrl)]);
    for (const url of urls) {
      const kunci = kunciBerkas(url);
      if (!kunci || dipakai.has(url)) continue;
      await deleteStored(url, kunci);
      berkas++;
    }
    if (lama.length < UKURAN_BATCH) break;
    penuh = i === MAKS_BATCH - 1;
  }

  await tandai(FOTO_TERAKHIR_KEY, hari, kini.getTime() + (penuh ? JEDA_LANJUT_MS : JEDA_MS), kini, foto);
  if (foto > 0) console.log(`[chat-retensi] terhapus ${foto} foto tiket, ${berkas} berkas (> ${hari} hari)`);
  return { jalan: true, foto, berkas };
}

/** Dipanggil di latar saat Chat Pelanggan dibuka; paling sering sekali per 10 menit per server. */
export async function bersihkanDataLama(kini = new Date()): Promise<void> {
  if (kini.getTime() < cekBerikutnya) return;
  cekBerikutnya = kini.getTime() + JEDA_LANJUT_MS;
  // Foto dulu: berkas yang masih tampil di chat lama dilepas oleh pembersihan chat sesudahnya.
  await hapusFotoTiketLama(false, kini);
  await hapusChatLama(false, kini);
}

/** Ringkasan pembersihan terakhir untuk tab Status Sambungan. */
export async function statusPembersihan(): Promise<
  { nama: string; hari: number; terakhir: string | null; jumlah: number }[]
> {
  const [hariChat, hariFoto, rows] = await Promise.all([
    getRuntimeSettingNumber(CHAT_HAPUS_HARI_KEY, 0),
    getRuntimeSettingNumber(FOTO_HAPUS_HARI_KEY, 0),
    prisma.systemSetting.findMany({ where: { key: { in: [TERAKHIR_KEY, FOTO_TERAKHIR_KEY] } } }),
  ]);
  const baca = (key: string) => {
    const [, , kapan, jumlah] = String(rows.find((r) => r.key === key)?.value || "").split(":");
    return { terakhir: Number(kapan) > 0 ? new Date(Number(kapan)).toISOString() : null, jumlah: Number(jumlah) || 0 };
  };
  return [
    { nama: "Chat Pelanggan", hari: hariChat >= CHAT_HAPUS_HARI_MIN ? Math.floor(hariChat) : 0, ...baca(TERAKHIR_KEY) },
    { nama: "Foto tiket", hari: hariFoto >= FOTO_HAPUS_HARI_MIN ? Math.floor(hariFoto) : 0, ...baca(FOTO_TERAKHIR_KEY) },
  ];
}
