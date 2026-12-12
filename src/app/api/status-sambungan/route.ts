import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getSession, isSuperRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAiConfig } from "@/lib/ai";
import { isKiriminConfigured } from "@/lib/kirimin";
import { cekStatusTokenMeta, getMetaConfig, type StatusTokenMeta } from "@/lib/meta-omnichannel";
import { statusPembersihan } from "@/lib/chat-retensi";
import { CHAT_GAGAL_MARKER } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Tingkat = "baik" | "perhatian" | "putus" | "mati";
interface Baris {
  nama: string;
  tingkat: Tingkat;
  ringkas: string;
  rincian: { label: string; nilai: string; waktu?: string | null }[];
}

const SEHARI = 24 * 3600_000;
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

async function aman<T>(tugas: () => Promise<T>, cadangan: T): Promise<T> {
  try {
    return await tugas();
  } catch {
    return cadangan;
  }
}

async function database(): Promise<Baris> {
  const mulai = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const ms = Date.now() - mulai;
    return {
      nama: "Database",
      tingkat: ms > 1500 ? "perhatian" : "baik",
      ringkas: ms > 1500 ? "Tersambung, tetapi lambat menjawab" : "Tersambung",
      rincian: [{ label: "Lama jawab", nilai: `${ms} ms` }],
    };
  } catch {
    return { nama: "Database", tingkat: "putus", ringkas: "Tidak bisa dihubungi", rincian: [] };
  }
}

async function whatsapp(): Promise<Baris> {
  if (!isKiriminConfigured()) {
    return { nama: "WhatsApp", tingkat: "mati", ringkas: "Token WhatsApp belum dipasang", rincian: [] };
  }
  const sejak = new Date(Date.now() - SEHARI);
  const [masuk, terkirim, gagal, gagal24] = await Promise.all([
    prisma.whatsAppLog.findFirst({ where: { direction: "INBOUND" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.whatsAppLog.findFirst({ where: { direction: "OUTBOUND", status: "SENT" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.whatsAppLog.findFirst({ where: { direction: "OUTBOUND", status: "FAILED" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.whatsAppLog.count({ where: { direction: "OUTBOUND", status: "FAILED", createdAt: { gte: sejak } } }),
  ]);
  const gagalTerbaru = !!gagal && (!terkirim || gagal.createdAt > terkirim.createdAt);
  return {
    nama: "WhatsApp",
    tingkat: gagalTerbaru ? "putus" : gagal24 > 0 ? "perhatian" : "baik",
    ringkas: gagalTerbaru
      ? "Kiriman terakhir gagal"
      : gagal24 > 0
        ? `${gagal24} kiriman gagal dalam 24 jam terakhir`
        : terkirim
          ? "Kiriman terakhir berhasil"
          : "Terpasang, belum ada kiriman tercatat",
    rincian: [
      { label: "Pesan masuk terakhir", nilai: masuk ? "" : "Belum ada", waktu: iso(masuk?.createdAt) },
      { label: "Kiriman berhasil terakhir", nilai: terkirim ? "" : "Belum ada", waktu: iso(terkirim?.createdAt) },
      { label: "Kiriman gagal terakhir", nilai: gagal ? "" : "Tidak ada", waktu: iso(gagal?.createdAt) },
    ],
  };
}

async function meta(kanal: "Facebook" | "Instagram", terpasang: boolean, token: StatusTokenMeta | undefined): Promise<Baris> {
  if (!terpasang) return { nama: kanal, tingkat: "mati", ringkas: "Belum disambungkan", rincian: [] };
  const channel = kanal.toUpperCase();
  const [masuk, gagal] = await Promise.all([
    prisma.chatAdminQueue.findFirst({
      where: { channel, lastCustomerAt: { not: null } },
      orderBy: { lastCustomerAt: "desc" },
      select: { lastCustomerAt: true },
    }),
    prisma.crmMessage.findFirst({
      where: { sender: "ADMIN", message: { contains: CHAT_GAGAL_MARKER.trim() }, queue: { channel } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const sisaHari = token?.kedaluwarsa ? Math.ceil((new Date(token.kedaluwarsa).getTime() - Date.now()) / SEHARI) : null;
  let tingkat: Tingkat = "baik";
  let ringkas = "Token sah";
  if (!token || token.sah === null) {
    tingkat = "perhatian";
    ringkas = "Meta tidak bisa dihubungi; status token belum diketahui";
  } else if (!token.sah || (sisaHari !== null && sisaHari <= 0)) {
    tingkat = "putus";
    ringkas = "Token tidak sah atau kedaluwarsa; perlu disambungkan ulang";
  } else if (sisaHari !== null && sisaHari <= 7) {
    tingkat = "perhatian";
    ringkas = `Token kedaluwarsa dalam ${sisaHari} hari`;
  } else if (gagal && Date.now() - gagal.createdAt.getTime() < SEHARI) {
    tingkat = "perhatian";
    ringkas = "Ada balasan admin yang gagal terkirim dalam 24 jam terakhir";
  }
  return {
    nama: kanal,
    tingkat,
    ringkas,
    rincian: [
      { label: "Token berlaku sampai", nilai: token?.kedaluwarsa ? "" : "Tanpa batas waktu / tidak diketahui", waktu: token?.kedaluwarsa || null },
      { label: "DM masuk terakhir", nilai: masuk ? "" : "Belum ada", waktu: iso(masuk?.lastCustomerAt) },
      { label: "Balasan gagal terakhir", nilai: gagal ? "" : "Tidak ada", waktu: iso(gagal?.createdAt) },
    ],
  };
}

async function asistenAi(): Promise<Baris> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) return { nama: "Asisten AI", tingkat: "mati", ringkas: "Kunci API belum dipasang", rincian: [] };
  const lengkap = !!cfg.baseUrl && !!cfg.model;
  return {
    nama: "Asisten AI",
    tingkat: lengkap ? "baik" : "perhatian",
    ringkas: lengkap ? "Kunci API terpasang" : "Kunci terpasang, tetapi alamat atau model belum diisi",
    rincian: [
      { label: "Model", nilai: cfg.model || "-" },
      { label: "Untuk pelanggan", nilai: cfg.customerEnabled ? "Aktif" : "Mati" },
      { label: "Untuk direksi", nilai: cfg.direksiEnabled ? "Aktif" : "Mati" },
    ],
  };
}

async function penyimpanan(): Promise<Baris> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return {
      nama: "Penyimpanan foto",
      tingkat: "baik",
      ringkas: "Token penyimpanan terpasang",
      rincian: [{ label: "Tempat", nilai: "Vercel Blob" }],
    };
  }
  const dir = path.join(process.cwd(), "public", "uploads");
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.access(dir, fs.constants.W_OK);
    return {
      nama: "Penyimpanan foto",
      tingkat: "baik",
      ringkas: "Folder penyimpanan bisa ditulisi",
      rincian: [{ label: "Tempat", nilai: "Folder server (public/uploads)" }],
    };
  } catch {
    return {
      nama: "Penyimpanan foto",
      tingkat: "putus",
      ringkas: "Folder penyimpanan tidak bisa ditulisi",
      rincian: [{ label: "Tempat", nilai: "Folder server (public/uploads)" }],
    };
  }
}

async function pembersihan(): Promise<Baris> {
  const daftar = await statusPembersihan();
  const aktif = daftar.filter((d) => d.hari > 0);
  return {
    nama: "Pembersihan otomatis",
    tingkat: aktif.length ? "baik" : "mati",
    ringkas: aktif.length ? `Aktif: ${aktif.map((d) => `${d.nama} > ${d.hari} hari`).join(", ")}` : "Mati (tidak ada yang dihapus otomatis)",
    rincian: daftar.map((d) => ({
      label: `${d.nama}, terakhir jalan`,
      nilai: d.hari === 0 ? "Mati" : d.terakhir ? `(${d.jumlah} dihapus)` : "Belum pernah",
      waktu: d.hari > 0 ? d.terakhir : null,
    })),
  };
}

export async function GET() {
  const user = await getSession();
  if (!user || !isSuperRole(user.role)) {
    return NextResponse.json({ ok: false, error: "Khusus Administrator Pusat." }, { status: 403 });
  }
  const gagalBaca = (nama: string): Baris => ({ nama, tingkat: "perhatian", ringkas: "Status tidak bisa dibaca", rincian: [] });
  const [cfg, token] = await Promise.all([
    aman(() => getMetaConfig(), null),
    aman(() => cekStatusTokenMeta(), { diperiksa: "", token: [] as StatusTokenMeta[], peringatan: [] }),
  ]);
  const cari = (k: string) => token.token.find((t) => t.kanal === k);
  const baris = await Promise.all([
    database(),
    aman(whatsapp, gagalBaca("WhatsApp")),
    aman(() => meta("Instagram", !!cfg?.instagramConfigured, cari("Instagram")), gagalBaca("Instagram")),
    aman(() => meta("Facebook", !!cfg?.facebookConfigured, cari("Facebook")), gagalBaca("Facebook")),
    aman(asistenAi, gagalBaca("Asisten AI")),
    aman(penyimpanan, gagalBaca("Penyimpanan foto")),
    aman(pembersihan, gagalBaca("Pembersihan otomatis")),
  ]);
  return NextResponse.json({ ok: true, diperiksa: new Date().toISOString(), tokenDiperiksa: token.diperiksa || null, baris });
}
