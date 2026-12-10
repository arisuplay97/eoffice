import { prisma } from "@/lib/prisma";
import { callSharedAi, getAiConfig } from "@/lib/ai";
import { getMetaConfig } from "@/lib/meta-omnichannel";
import { getAllRuntimeSettings, upsertRuntimeSetting } from "@/lib/settings";

const GRAPH = "https://graph.facebook.com/v21.0";

export type MedsosSumber = "BERITA" | "IG_KOMENTAR" | "FB_KOMENTAR" | "IG_TAG" | "FB_TAG";
export type MedsosSentimen = "POSITIF" | "NETRAL" | "NEGATIF";

export interface MedsosSyncResult {
  sumber: string;
  ok: boolean;
  baru: number;
  error?: string;
}

interface RawMention {
  sumber: MedsosSumber;
  externalId: string;
  penulis?: string | null;
  judul?: string | null;
  isi: string;
  url?: string | null;
  konteks?: string | null;
  gambar?: string | null;
  tentangDireksi?: boolean;
  publishedAt: Date;
}

const on = (v: string | undefined) => String(v || "YA").trim().toUpperCase() !== "TIDAK";

export async function getMedsosSettings() {
  const rt = await getAllRuntimeSettings();
  const ai = await getAiConfig();
  let lastSync: { at: string; hasil: MedsosSyncResult[] } | null = null;
  try {
    lastSync = rt.MEDSOS_LAST_SYNC ? JSON.parse(rt.MEDSOS_LAST_SYNC) : null;
  } catch {
    lastSync = null;
  }
  return {
    kataKunci: String(rt.MEDSOS_KATA_KUNCI || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 8),
    namaDireksi: String(rt.MEDSOS_NAMA_DIREKSI || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 5),
    beritaEnabled: on(rt.MEDSOS_BERITA_ENABLED),
    igKomentarEnabled: on(rt.MEDSOS_IG_KOMENTAR_ENABLED || rt.MEDSOS_KOMENTAR_ENABLED),
    fbKomentarEnabled: on(rt.MEDSOS_FB_KOMENTAR_ENABLED || rt.MEDSOS_KOMENTAR_ENABLED),
    igTagEnabled: on(rt.MEDSOS_IG_TAG_ENABLED || rt.MEDSOS_TAG_ENABLED),
    fbTagEnabled: on(rt.MEDSOS_FB_TAG_ENABLED || rt.MEDSOS_TAG_ENABLED),
    aiEnabled: on(rt.MEDSOS_AI_ENABLED),
    aiSiap: Boolean(ai.apiKey && ai.baseUrl && ai.model),
    lastSync,
  };
}

// ---------- Penilaian tanpa AI (kata kunci) ----------

const NEGATIF = [
  "mati", "macet", "keruh", "kotor", "bau", "bocor", "kecewa", "parah", "lambat", "lelet", "mahal", "protes",
  "keluhan", "mengeluh", "dikeluhkan", "krisis", "kesulitan", "tidak mengalir", "tak mengalir", "gak ngalir",
  "tidak ngalir", "belum mengalir", "rusak", "buruk", "payah", "tunggakan", "demo", "sorot", "disorot", "gangguan",
  "kekeringan", "merugi", "korupsi", "dugaan", "diduga", "siluman", "kehilangan air", "aph", "mangkrak", "dikritik", "kritik", "berhari-hari", "kapan", "mana airnya",
];
const POSITIF = [
  "terima kasih", "terimakasih", "makasih", "mantap", "bagus", "cepat tanggap", "apresiasi", "lancar", "sukses",
  "penghargaan", "prestasi", "meraih", "alhamdulillah", "puas", "top", "keren", "semangat", "terbaik", "hebat",
  "bantuan", "berbagi", "peduli", "normal kembali", "sudah mengalir",
];
const MENDESAK = ["darurat", "viral", "berhari-hari", "seminggu", "banjir", "pecah", "lapor polisi", "ombudsman", "demo"];
const TOPIK: Array<[string, string[]]> = [
  ["Air mati", ["mati", "tidak mengalir", "tak mengalir", "gak ngalir", "tidak ngalir", "macet", "belum mengalir"]],
  ["Air keruh", ["keruh", "kotor", "bau", "kuning"]],
  ["Kebocoran", ["bocor", "pecah"]],
  ["Tagihan", ["tagihan", "tarif", "bayar", "rekening", "tunggakan", "mahal"]],
  ["Pelayanan", ["petugas", "pelayanan", "layanan", "respon", "tanggap"]],
  ["Pembangunan", ["spam", "pembangunan", "proyek", "groundbreaking", "jaringan baru", "investasi"]],
  ["Kegiatan", ["hari jadi", "hut", "kegiatan", "bakti", "csr", "penghargaan"]],
];

function nilaiKataKunci(text: string) {
  const t = text.toLowerCase();
  const neg = NEGATIF.filter((k) => t.includes(k)).length;
  const pos = POSITIF.filter((k) => t.includes(k)).length;
  const sentimen: MedsosSentimen = neg > pos ? "NEGATIF" : pos > neg ? "POSITIF" : "NETRAL";
  const topik = TOPIK.find(([, keys]) => keys.some((k) => t.includes(k)))?.[0] || null;
  const mendesak = sentimen === "NEGATIF" && MENDESAK.some((k) => t.includes(k));
  return { sentimen, topik, mendesak };
}

function cariWilayah(text: string, cabang: { nama: string }[]): string | null {
  const t = text.toLowerCase();
  for (const c of cabang) {
    const nama = c.nama.replace(/^cabang\s+/i, "").trim();
    if (nama.length >= 4 && new RegExp(`\\b${nama.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)) {
      return nama;
    }
  }
  return null;
}

// ---------- Pengambil sumber ----------

const decodeXml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
const tag = (xml: string, name: string) =>
  decodeXml(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] || "").trim();

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Berita menyebut Direksi bila judulnya memuat nama Direksi atau jabatan Dirut/Direktur PDAM. */
function sebutDireksi(judul: string, nama: string[]): boolean {
  const t = judul.toLowerCase();
  if (/\b(dirut|direktur|direksi)\b/.test(t)) return true;
  return nama.some((n) => {
    const bagian = n.toLowerCase().split(/\s+/).filter((b) => b.length >= 4);
    return bagian.some((b) => new RegExp(`\\b${escRe(b)}\\b`).test(t));
  });
}

async function ambilBerita(kataKunci: string[], namaDireksi: string[]): Promise<RawMention[]> {
  // Satu permintaan untuk kata kunci dan nama Direksi sekaligus, supaya tidak dibatasi Google.
  const q = [...kataKunci, ...namaDireksi].map((k) => `"${k}"`).join(" OR ");
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:30d`)}&hl=id&gl=ID&ceid=ID:id`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SiagaTiara/1.0)" },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google Berita menolak permintaan (HTTP ${res.status}).`);
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.slice(0, 60).map((it) => {
    const media = tag(it, "source");
    const judulPenuh = tag(it, "title");
    const judul = media && judulPenuh.endsWith(` - ${media}`) ? judulPenuh.slice(0, -(media.length + 3)) : judulPenuh;
    const tgl = new Date(tag(it, "pubDate"));
    return {
      sumber: "BERITA" as const,
      externalId: tag(it, "guid") || tag(it, "link"),
      penulis: media || "Media daring",
      judul,
      isi: judul,
      url: tag(it, "link"),
      tentangDireksi: sebutDireksi(judul, namaDireksi),
      publishedAt: Number.isNaN(tgl.getTime()) ? new Date() : tgl,
    };
  });
}

// Google Berita hanya memberi link perantara. Untuk foto sampul dan cuplikan, link aslinya
// dicari dulu, lalu meta og:image dan og:description dibaca dari halaman beritanya.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

async function ambilTeks(url: string, init: RequestInit = {}, maxBytes = 900_000): Promise<string> {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, ...(init.headers || {}) },
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).slice(0, maxBytes);
}

const metaTag = (html: string, prop: string) => {
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i")) ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i"));
  return m ? decodeXml(m[1]).trim() : "";
};

/** Penanda bahwa berita memang tentang PDAM Lombok Tengah, bukan PDAM daerah lain. */
const KATA_IDENTITAS = ["loteng", "lombok tengah", "tirta ardhia", "perumdam tiara", "praya"];
const KATA_AIR = ["pdam", "perumda", "perumdam", "air minum", "air bersih", "air baku"];

async function lengkapiSatuBerita(
  row: { id: string; externalId: string; judul: string | null; sentimenOleh: string; tentangDireksi: boolean },
  kataKunci: string[],
  namaDireksi: string[]
): Promise<"ok" | "dibatasi"> {
  const data: Record<string, unknown> = { diperkaya: true };
  let cuplikan = "";
  try {
    const perantara = await ambilTeks(`https://news.google.com/rss/articles/${row.externalId}`);
    const ts = perantara.match(/data-n-a-ts="([^"]+)"/)?.[1];
    const sg = perantara.match(/data-n-a-sg="([^"]+)"/)?.[1];
    if (!ts || !sg) throw new Error("tanda tangan tidak ditemukan");
    const inner = JSON.stringify([
      "garturlreq",
      [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
      row.externalId,
      Number(ts),
      sg,
    ]);
    const jawab = await ambilTeks("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: `f.req=${encodeURIComponent(JSON.stringify([[["Fbv4je", inner]]]))}`,
    });
    const asli = jawab.match(/\[\\"garturlres\\",\\"(https?:[^"\\]+)\\"/)?.[1];
    if (!asli) throw new Error("link asli tidak ditemukan");
    data.url = asli;
    const html = await ambilTeks(asli, {}, 400_000);
    const gambar = metaTag(html, "og:image");
    if (/^https:\/\//i.test(gambar)) data.gambar = gambar.slice(0, 500);
    cuplikan = (metaTag(html, "og:description") || metaTag(html, "description")).replace(/\s+/g, " ");
    if (cuplikan.length > 30) data.isi = cuplikan.slice(0, 400);
  } catch (err) {
    const pesan = err instanceof Error ? err.message : String(err);
    // Dibatasi Google: jangan tandai selesai, dicoba lagi pada pengambilan berikutnya.
    if (/HTTP 429/.test(pesan)) return "dibatasi";
    console.warn("[medsos] berita tanpa foto:", row.judul?.slice(0, 50), pesan);
  }

  const teks = `${row.judul || ""} ${cuplikan}`.toLowerCase();
  const ada = (daftar: string[]) => daftar.some((k) => teks.includes(k.toLowerCase()));
  const namaDepan = namaDireksi.flatMap((n) => n.split(/\s+/).filter((b) => b.length >= 4));
  const relevan = ada([...KATA_IDENTITAS, ...kataKunci, ...namaDireksi]) || (ada(namaDepan) && ada(KATA_AIR));
  // Berita PDAM daerah lain (judul dan cuplikannya tidak menyebut Lombok Tengah) disisihkan ke "Diabaikan".
  if (!relevan) data.status = "DIABAIKAN";
  if (!row.tentangDireksi && namaDireksi.some((n) => teks.includes(n.toLowerCase()))) data.tentangDireksi = true;
  if (cuplikan && row.sentimenOleh === "KATA_KUNCI") {
    const k = nilaiKataKunci(teks);
    data.sentimen = k.sentimen;
    data.mendesak = k.mendesak;
    if (k.topik) data.topik = k.topik;
  }
  await prisma.medsosMention.update({ where: { id: row.id }, data });
  return "ok";
}

/** Melengkapi paling banyak 12 berita per pengambilan supaya tidak melewati batas waktu server. */
async function lengkapiBerita(kataKunci: string[], namaDireksi: string[]): Promise<void> {
  const rows = await prisma.medsosMention.findMany({
    where: { sumber: "BERITA", diperkaya: false },
    orderBy: { publishedAt: "desc" },
    take: 12,
    select: { id: true, externalId: true, judul: true, sentimenOleh: true, tentangDireksi: true },
  });
  for (let i = 0; i < rows.length; i += 3) {
    const hasil = await Promise.all(rows.slice(i, i + 3).map((r) => lengkapiSatuBerita(r, kataKunci, namaDireksi)));
    if (hasil.includes("dibatasi")) break;
  }
}

async function graphGet(path: string, token: string): Promise<any> {
  const res = await fetch(`${GRAPH}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const e = data?.error || {};
    const izin = e.code === 10 || e.code === 200 || /permission/i.test(String(e.message || ""));
    throw new Error(
      izin
        ? `Meta menolak: izin belum diberikan (${String(e.message || "").slice(0, 140)})`
        : `Meta: ${String(e.message || `HTTP ${res.status}`).slice(0, 160)}`
    );
  }
  return data;
}

async function ambilKomentarInstagram(igId: string, token: string): Promise<RawMention[]> {
  const me = await graphGet(`${igId}?fields=username`, token).catch(() => ({}));
  const data = await graphGet(
    `${igId}/media?fields=id,caption,permalink,media_type,media_url,thumbnail_url,comments.limit(50){id,text,username,from,timestamp}&limit=15`,
    token
  );
  const out: RawMention[] = [];
  for (const m of data.data || []) {
    for (const c of m.comments?.data || []) {
      if (!c?.id || !c.text) continue;
      const username = c.username || c.from?.username;
      if (me.username && username === me.username) continue;
      out.push({
        sumber: "IG_KOMENTAR",
        externalId: String(c.id),
        penulis: username ? `@${username}` : "Pengguna Instagram",
        isi: String(c.text),
        url: m.permalink || null,
        konteks: String(m.caption || "").slice(0, 200) || null,
        gambar: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) || null,
        publishedAt: new Date(c.timestamp || Date.now()),
      });
    }
  }
  return out;
}

async function ambilKomentarFacebook(pageId: string, token: string): Promise<RawMention[]> {
  const data = await graphGet(
    `${pageId}/feed?fields=id,message,permalink_url,full_picture,comments.limit(50){id,message,from,created_time,permalink_url}&limit=15`,
    token
  );
  const out: RawMention[] = [];
  for (const p of data.data || []) {
    for (const c of p.comments?.data || []) {
      if (!c?.id || !c.message || String(c.from?.id || "") === pageId) continue;
      out.push({
        sumber: "FB_KOMENTAR",
        externalId: String(c.id),
        penulis: c.from?.name || "Pengguna Facebook",
        isi: String(c.message),
        url: c.permalink_url || p.permalink_url || null,
        konteks: String(p.message || "").slice(0, 200) || null,
        gambar: p.full_picture || null,
        publishedAt: new Date(c.created_time || Date.now()),
      });
    }
  }
  return out;
}

async function ambilTagInstagram(igId: string, token: string): Promise<RawMention[]> {
  const data = await graphGet(`${igId}/tags?fields=id,caption,permalink,timestamp,username,media_type,media_url,thumbnail_url&limit=25`, token);
  return (data.data || [])
    .filter((m: any) => m?.id)
    .map((m: any) => ({
      sumber: "IG_TAG" as const,
      externalId: String(m.id),
      penulis: m.username ? `@${m.username}` : "Pengguna Instagram",
      isi: String(m.caption || "Men-tag akun PDAM di postingannya"),
      url: m.permalink || null,
      gambar: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) || null,
      publishedAt: new Date(m.timestamp || Date.now()),
    }));
}

async function ambilTagFacebook(pageId: string, token: string): Promise<RawMention[]> {
  const data = await graphGet(`${pageId}/tagged?fields=id,message,permalink_url,created_time,from,full_picture&limit=25`, token);
  return (data.data || [])
    .filter((p: any) => p?.id)
    .map((p: any) => ({
      sumber: "FB_TAG" as const,
      externalId: String(p.id),
      penulis: p.from?.name || "Pengguna Facebook",
      isi: String(p.message || "Men-tag Halaman PDAM di postingannya"),
      url: p.permalink_url || null,
      gambar: p.full_picture || null,
      publishedAt: new Date(p.created_time || Date.now()),
    }));
}

async function simpan(items: RawMention[]): Promise<string[]> {
  const unik = new Map<string, RawMention>();
  for (const it of items) {
    if (it.externalId && it.isi.trim()) unik.set(`${it.sumber}:${it.externalId}`, it);
  }
  const daftar = [...unik.values()];
  if (daftar.length === 0) return [];

  // Satu kueri untuk semua sebutan yang sudah tersimpan, supaya tidak memanggil database per sebutan.
  const [lama, cabang] = await Promise.all([
    prisma.medsosMention.findMany({
      where: {
        sumber: { in: [...new Set(daftar.map((d) => d.sumber))] },
        externalId: { in: daftar.map((d) => d.externalId) },
      },
      select: { id: true, sumber: true, externalId: true, tentangDireksi: true, penulis: true },
    }),
    prisma.cabang.findMany({ select: { nama: true } }),
  ]);
  const ada = new Map(lama.map((l) => [`${l.sumber}:${l.externalId}`, l]));

  const baru: string[] = [];
  const kerja: (() => Promise<void>)[] = [];
  for (const it of daftar) {
    const a = ada.get(`${it.sumber}:${it.externalId}`);
    if (a) {
      // Nama akun baru tersedia setelah izin Meta ditambahkan: lengkapi sebutan lama
      const namaBaru = Boolean(it.penulis && !/^Pengguna /.test(it.penulis) && /^Pengguna /.test(a.penulis || ""));
      const direksiBaru = Boolean(it.tentangDireksi && !a.tentangDireksi);
      if (namaBaru || direksiBaru) {
        kerja.push(async () => {
          await prisma.medsosMention.update({
            where: { id: a.id },
            data: { ...(namaBaru ? { penulis: it.penulis } : {}), ...(direksiBaru ? { tentangDireksi: true } : {}) },
          });
        });
      }
      continue;
    }
    const teks = `${it.judul || ""} ${it.isi}`;
    const k = nilaiKataKunci(teks);
    kerja.push(async () => {
      const row = await prisma.medsosMention.create({
        data: {
          ...it,
          isi: it.isi.slice(0, 2000),
          sentimen: k.sentimen,
          topik: k.topik,
          mendesak: k.mendesak,
          wilayah: cariWilayah(teks, cabang),
        },
        select: { id: true },
      });
      baru.push(row.id);
    });
  }
  for (let i = 0; i < kerja.length; i += 8) {
    await Promise.all(kerja.slice(i, i + 8).map((f) => f()));
  }
  return baru;
}

// ---------- AI ----------

function ambilJson(text: string): any {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

/** Menilai ulang sebutan dengan AI, 20 sebutan per panggilan supaya hemat. */
async function nilaiDenganAi(ids: string[], batasWaktu = Infinity): Promise<number> {
  let dinilai = 0;
  for (let i = 0; i < ids.length && i < 60; i += 20) {
    if (Date.now() > batasWaktu) break;
    const rows = await prisma.medsosMention.findMany({
      where: { id: { in: ids.slice(i, i + 20) }, sentimenOleh: { not: "ADMIN" } },
      select: { id: true, sumber: true, judul: true, isi: true },
    });
    if (rows.length === 0) continue;
    const daftar = rows.map((r, n) => `${n + 1}. [${r.sumber}] ${(r.judul && r.judul !== r.isi ? `${r.judul}. ${r.isi}` : r.isi).replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
    const res = await callSharedAi([{ role: "user", content: daftar }], {
      system:
        "Anda menilai sebutan publik tentang PDAM (PERUMDAM Tirta Ardhia Rinjani, Lombok Tengah) dari sudut pandang PDAM. " +
        "Untuk tiap nomor, balas HANYA array JSON tanpa penjelasan: " +
        '[{"n":1,"sentimen":"POSITIF|NETRAL|NEGATIF","topik":"maks 3 kata","wilayah":"nama desa/kecamatan atau kosong","mendesak":true|false}]. ' +
        "NEGATIF = keluhan, kritik, atau berita buruk bagi PDAM. mendesak = keluhan marah, darurat, atau berpotensi viral.",
      maxTokens: 1200,
      temperature: 0,
      timeoutSeconds: 25,
    });
    const arr = res.success ? ambilJson(res.text || "") : null;
    if (!Array.isArray(arr)) continue;
    for (const a of arr) {
      const row = rows[Number(a?.n) - 1];
      const s = String(a?.sentimen || "").toUpperCase();
      if (!row || !["POSITIF", "NETRAL", "NEGATIF"].includes(s)) continue;
      await prisma.medsosMention.update({
        where: { id: row.id },
        data: {
          sentimen: s,
          sentimenOleh: "AI",
          topik: String(a.topik || "").slice(0, 40) || undefined,
          wilayah: String(a.wilayah || "").slice(0, 60) || undefined,
          mendesak: Boolean(a.mendesak) && s === "NEGATIF",
        },
      });
      dinilai++;
    }
  }
  return dinilai;
}

/** Menilai ulang sebutan lama yang labelnya masih dari kata kunci; 40 sebutan per panggilan supaya tidak melewati batas waktu server. */
export async function nilaiUlangDenganAi(): Promise<{ dinilai: number; sisa: number }> {
  const where = { sentimenOleh: "KATA_KUNCI", status: { not: "DIABAIKAN" } };
  const rows = await prisma.medsosMention.findMany({ where, orderBy: { publishedAt: "desc" }, take: 40, select: { id: true } });
  const dinilai = rows.length > 0 ? await nilaiDenganAi(rows.map((r) => r.id)) : 0;
  return { dinilai, sisa: await prisma.medsosMention.count({ where }) };
}

export async function buatDrafBalasan(id: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  const row = await prisma.medsosMention.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Sebutan tidak ditemukan." };
  const res = await callSharedAi(
    [{ role: "user", content: `Postingan PDAM: ${row.konteks || "-"}\nKomentar dari ${row.penulis || "warga"}: ${row.isi}` }],
    {
      system:
        "Anda admin media sosial PERUMDAM Tirta Ardhia Rinjani (PDAM Lombok Tengah). Tulis SATU balasan komentar publik: " +
        "sopan, hangat, maksimal 2 kalimat, bahasa Indonesia. Untuk keluhan: minta maaf singkat dan ajak kirim detail lewat DM " +
        "(nama, alamat, nomor pelanggan). Jangan menjanjikan waktu perbaikan, jangan mengarang fakta. Balas hanya teks balasannya.",
      maxTokens: 200,
      temperature: 0.4,
      timeoutSeconds: 20,
    }
  );
  if (!res.success || !res.text) return { ok: false, error: res.error || "AI tidak menjawab." };
  return { ok: true, text: res.text.trim().replace(/^["“]|["”]$/g, "") };
}

export async function buatRingkasanMingguan(): Promise<{ ok: boolean; text?: string; error?: string }> {
  const sejak = new Date(Date.now() - 30 * 86400000);
  const rows = await prisma.medsosMention.findMany({
    where: { publishedAt: { gte: sejak }, status: { not: "DIABAIKAN" } },
    orderBy: { publishedAt: "desc" },
    take: 80,
    select: { sumber: true, sentimen: true, judul: true, isi: true, wilayah: true },
  });
  if (rows.length === 0) return { ok: false, error: "Belum ada sebutan dalam 30 hari terakhir." };
  const daftar = rows
    .map((r) => `- [${r.sumber}/${r.sentimen}${r.wilayah ? `/${r.wilayah}` : ""}] ${(r.judul || r.isi).replace(/\s+/g, " ").slice(0, 220)}`)
    .join("\n");
  const res = await callSharedAi([{ role: "user", content: daftar }], {
    system:
      "Ringkas apa kata publik tentang PDAM Lombok Tengah dalam 30 hari terakhir untuk Direksi. Format: satu paragraf singkat (maks 4 kalimat), " +
      "lalu baris 'Perlu ditindaklanjuti:' berisi maksimal 3 butir bernomor. Hanya berdasarkan daftar; jangan mengarang. Teks polos tanpa markdown.",
    maxTokens: 500,
    temperature: 0.2,
    timeoutSeconds: 30,
  });
  if (!res.success || !res.text) return { ok: false, error: res.error || "AI tidak menjawab." };
  const text = res.text.trim();
  await upsertRuntimeSetting("MEDSOS_RINGKASAN", JSON.stringify({ at: new Date().toISOString(), text }));
  return { ok: true, text };
}

// ---------- Sinkronisasi ----------

export async function sinkronMedsos(): Promise<{ hasil: MedsosSyncResult[]; dinilaiAi: number }> {
  const st = await getMedsosSettings();
  const meta = await getMetaConfig();
  const hasil: MedsosSyncResult[] = [];
  const semuaBaru: string[] = [];

  // Vercel memutus permintaan setelah 60 detik; pekerjaan tambahan dilewati bila waktunya sudah menipis.
  const mulai = Date.now();
  const igSiap = Boolean(meta.instagramAccountId && meta.instagramAccessToken);
  const fbSiap = Boolean(meta.facebookPageId && meta.facebookPageToken);
  const igBelum = "Instagram belum tersambung di Integrasi API.";
  const fbBelum = "Halaman Facebook belum tersambung di Integrasi API.";

  const sumberAktif: { sumber: string; aktif: boolean; siap: boolean; belumSiap: string; fn: () => Promise<RawMention[]> }[] = [
    {
      sumber: "BERITA",
      aktif: st.beritaEnabled,
      siap: st.kataKunci.length + st.namaDireksi.length > 0,
      belumSiap: "Kata kunci berita masih kosong.",
      fn: () => ambilBerita(st.kataKunci, st.namaDireksi),
    },
    { sumber: "IG_KOMENTAR", aktif: st.igKomentarEnabled, siap: igSiap, belumSiap: igBelum, fn: () => ambilKomentarInstagram(meta.instagramAccountId, meta.instagramAccessToken) },
    { sumber: "FB_KOMENTAR", aktif: st.fbKomentarEnabled, siap: fbSiap, belumSiap: fbBelum, fn: () => ambilKomentarFacebook(meta.facebookPageId, meta.facebookPageToken) },
    { sumber: "IG_TAG", aktif: st.igTagEnabled, siap: igSiap, belumSiap: igBelum, fn: () => ambilTagInstagram(meta.instagramAccountId, meta.instagramAccessToken) },
    { sumber: "FB_TAG", aktif: st.fbTagEnabled, siap: fbSiap, belumSiap: fbBelum, fn: () => ambilTagFacebook(meta.facebookPageId, meta.facebookPageToken) },
  ].filter((s) => s.aktif);

  // Semua sumber diambil bersamaan; penyimpanannya tetap berurutan.
  const ambil = await Promise.allSettled(sumberAktif.map((s) => (s.siap ? s.fn() : Promise.resolve([] as RawMention[]))));
  for (let i = 0; i < sumberAktif.length; i++) {
    const s = sumberAktif[i];
    const r = ambil[i];
    if (!s.siap) {
      hasil.push({ sumber: s.sumber, ok: false, baru: 0, error: s.belumSiap });
      continue;
    }
    try {
      if (r.status === "rejected") throw r.reason;
      const baru = await simpan(r.value);
      semuaBaru.push(...baru);
      hasil.push({ sumber: s.sumber, ok: true, baru: baru.length });
    } catch (err) {
      hasil.push({ sumber: s.sumber, ok: false, baru: 0, error: err instanceof Error ? err.message : "Gagal mengambil data." });
    }
  }

  if (st.beritaEnabled && Date.now() - mulai < 25_000) {
    try {
      await lengkapiBerita(st.kataKunci, st.namaDireksi);
    } catch (err) {
      console.warn("[medsos] melengkapi berita gagal:", err);
    }
  }

  let dinilaiAi = 0;
  if (st.aiEnabled && st.aiSiap && semuaBaru.length > 0) {
    try {
      // Sisanya tetap berlabel kata kunci dan bisa dinilai lewat tombol Nilai Ulang dengan AI.
      dinilaiAi = await nilaiDenganAi(semuaBaru, mulai + 28_000);
    } catch (err) {
      console.warn("[medsos] penilaian AI gagal:", err);
    }
  }
  await upsertRuntimeSetting("MEDSOS_LAST_SYNC", JSON.stringify({ at: new Date().toISOString(), hasil }));
  return { hasil, dinilaiAi };
}

/** Balas komentar di postingan PDAM sendiri. */
export async function balasKomentar(id: string, pesan: string): Promise<{ ok: boolean; error?: string }> {
  const row = await prisma.medsosMention.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Sebutan tidak ditemukan." };
  const meta = await getMetaConfig();
  const ig = row.sumber === "IG_KOMENTAR";
  if (!ig && row.sumber !== "FB_KOMENTAR") return { ok: false, error: "Hanya komentar di postingan PDAM yang bisa dibalas." };
  const token = ig ? meta.instagramAccessToken : meta.facebookPageToken;
  if (!token) return { ok: false, error: "Sambungan Meta belum lengkap." };
  try {
    const res = await fetch(`${GRAPH}/${encodeURIComponent(row.externalId)}/${ig ? "replies" : "comments"}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: pesan }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      return { ok: false, error: `Meta menolak balasan: ${String(data?.error?.message || `HTTP ${res.status}`).slice(0, 160)}` };
    }
  } catch {
    return { ok: false, error: "Tidak bisa menghubungi Meta." };
  }
  await prisma.medsosMention.update({
    where: { id },
    data: { balasan: pesan, dibalasAt: new Date(), status: "SELESAI" },
  });
  return { ok: true };
}
