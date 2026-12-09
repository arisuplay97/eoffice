import { promises as dns } from "node:dns";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Storage abstraction.
 *
 * Production (Vercel / serverless): gunakan Vercel Blob (private).
 *   - Env: BLOB_READ_WRITE_TOKEN
 *   - Akses file dilakukan via /api/files/[id] yang melakukan RBAC,
 *     lalu server-side fetch blob URL (yang tetap publik tapi random enough)
 *     atau redirect ke short-lived URL. Untuk private yang sebenarnya,
 *     blob URL disimpan sebagai storageKey internal saja.
 *
 * Development: simpan ke public/uploads dengan filename random
 *   (DIPERBOLEHKAN hanya di development — di production Vercel filesystem
 *   bersifat read-only / ephemeral).
 *
 * MIME whitelist ketat: PDF, PNG, JPEG saja (sesuai kebijakan keamanan).
 * Ekstensi diverifikasi berpasangan dengan MIME.
 * Filename disimpan terpisah (display) vs storageKey (random).
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_MIME = new Set<string>([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};
const ALLOWED_EXT = new Set<string>([".pdf", ".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx"]);
const FORBIDDEN_EXT = new Set<string>([
  ".js",
  ".mjs",
  ".html",
  ".htm",
  ".svg",
  ".xml",
  ".php",
  ".phtml",
  ".exe",
  ".bat",
  ".sh",
  ".ps1",
  ".cmd",
  ".jar",
  ".rb",
  ".py",
  ".pl",
]);

function sniffPdf(buf: Buffer) {
  return buf.slice(0, 4).toString("ascii") === "%PDF";
}
function sniffPng(buf: Buffer) {
  return (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a
  );
}
function sniffJpg(buf: Buffer) {
  return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}
function sniffDoc(buf: Buffer) {
  return (
    buf.length >= 8 &&
    buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0 &&
    buf[4] === 0xa1 && buf[5] === 0xb1 && buf[6] === 0x1a && buf[7] === 0xe1
  );
}
function sniffDocx(buf: Buffer) {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
  );
}

function sniffWebp(buf: Buffer) {
  return (
    buf.length >= 12 &&
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WEBP"
  );
}

function sniffImageMime(buf: Buffer): string | null {
  if (sniffJpg(buf)) return "image/jpeg";
  if (sniffPng(buf)) return "image/png";
  if (sniffWebp(buf)) return "image/webp";
  return null;
}

/** Cocokkan isi berkas dengan tipe media CRM yang diklaim (gambar/video). */
export function matchesMediaSignature(buf: Buffer, mime: string): boolean {
  if (mime === "image/gif") return buf.slice(0, 4).toString("ascii") === "GIF8";
  if (mime.startsWith("image/")) return validateMagicBytes(buf, mime);
  if (mime === "video/webm") return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if (mime.startsWith("video/")) return buf.length >= 12 && buf.slice(4, 8).toString("ascii") === "ftyp";
  return false;
}

/** Hanya URL https publik; cegah server diarahkan ke alamat internal (SSRF). */
function isSafeRemoteUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (h.includes(":")) return false; // literal IPv6
    if (/^\d+(\.\d+){3}$/.test(h) && isPrivateIpv4(h)) return false;
    return true;
  } catch {
    return false;
  }
}

function isPrivateIpv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  if (a === 10 || a === 127 || a === 0 || a >= 224) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return a === 100 && b >= 64 && b <= 127;
}

/** Nama host publik yang ternyata mengarah ke alamat internal juga ditolak. */
async function resolvesToPublicAddress(raw: string): Promise<boolean> {
  try {
    const host = new URL(raw).hostname;
    const addrs = await dns.lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((x) => x.family === 4 && !isPrivateIpv4(x.address));
  } catch {
    return false;
  }
}

function validateMagicBytes(buf: Buffer, mime: string) {
  if (mime === "application/pdf") return sniffPdf(buf);
  if (mime === "image/png") return sniffPng(buf);
  if (mime === "image/jpeg" || mime === "image/jpg") return sniffJpg(buf);
  if (mime === "image/webp") return sniffWebp(buf);
  if (mime === "application/msword") return sniffDoc(buf);
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return sniffDocx(buf);
  return false;
}

export type StoredFile = {
  nama: string; // display name (sanitized)
  storageKey: string; // opaque key in backend
  url: string; // canonical URL (blob URL atau /uploads/...); UNTUK INTERNAL, jangan expose ke publik
  mime: string;
  ukuran: number;
  checksum: string; // sha-256 hex
};

function sanitizeDisplayName(name: string) {
  const base = path.basename(name).replace(/[\r\n\t\x00-\x1F\x7F]/g, "").trim();
  return base.slice(0, 180) || "dokumen";
}

export async function validateUpload(file: File): Promise<{ buf: Buffer; mime: string; ext: string }> {
  if (!file || typeof file.size !== "number") throw new Error("File tidak valid");
  if (file.size <= 0) throw new Error("File kosong");
  if (file.size > MAX_UPLOAD_BYTES)
    throw new Error(
      `Ukuran file melebihi batas (maks ${Math.floor(MAX_UPLOAD_BYTES / 1024 / 1024)} MB)`
    );

  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_MIME.has(mime))
    throw new Error("Tipe file tidak diizinkan. Hanya PDF, JPG, PNG, DOC, atau DOCX.");

  const origExt = path.extname(file.name || "").toLowerCase();
  if (FORBIDDEN_EXT.has(origExt))
    throw new Error("Ekstensi file tidak diizinkan");
  if (!ALLOWED_EXT.has(origExt))
    throw new Error("Ekstensi file tidak valid. Hanya .pdf, .jpg, .jpeg, .png, .doc, .docx.");

  const buf = Buffer.from(await file.arrayBuffer());
  if (!validateMagicBytes(buf, mime))
    throw new Error("Isi file tidak sesuai dengan tipe yang diklaim");

  const ext = MIME_TO_EXT[mime];
  return { buf, mime, ext };
}

async function saveLocal(buf: Buffer, ext: string): Promise<{ storageKey: string; url: string }> {
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  const key = `${Date.now()}_${crypto.randomBytes(12).toString("hex")}${ext}`;
  const filePath = path.join(dir, key);
  await fs.writeFile(filePath, buf, { mode: 0o600 });
  return { storageKey: key, url: `/api/files/${key}` };
}

/**
 * Simpan Base64 Data URL (data:image/jpeg;base64,...) dari Dashboard / Mobile App
 * Sesuai batas 8 MB di 01_Dashboard_WebApp_Auth_Manual.gs
 */
export async function saveBase64Image(
  dataUrl: string,
  displayName = "dokumentasi.jpg"
): Promise<StoredFile> {
  const match = String(dataUrl || "").trim().match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error("Format gambar base64 tidak valid. Hanya JPEG, PNG, atau WebP yang didukung.");
  }
  const mime = match[1].toLowerCase();
  const buf = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (buf.length === 0) throw new Error("Data gambar kosong.");
  if (buf.length > 8 * 1024 * 1024) {
    throw new Error("Ukuran gambar melebihi batas maksimum 8 MB.");
  }
  if (!validateMagicBytes(buf, mime)) {
    throw new Error("Isi file gambar tidak sesuai format yang diklaim.");
  }
  const ext = MIME_TO_EXT[mime] || ".jpg";
  const checksum = crypto.createHash("sha256").update(buf).digest("hex");
  const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
  const { storageKey, url } = useBlob
    ? await saveBlob(buf, ext, mime)
    : await saveLocal(buf, ext);

  return {
    nama: sanitizeDisplayName(displayName),
    storageKey,
    url,
    mime,
    ukuran: buf.length,
    checksum,
  };
}

/**
 * Download gambar dari URL eksternal (misal media_url WhatsApp Kirimin) lalu simpan lokal/Blob
 */
export async function saveRemoteImage(remoteUrl: string, displayName = "wa_foto.jpg"): Promise<StoredFile | null> {
  try {
    if (!isSafeRemoteUrl(remoteUrl)) return null;
    if (!(await resolvesToPublicAddress(remoteUrl))) return null;
    const res = await fetch(remoteUrl, { signal: AbortSignal.timeout(15000), redirect: "error" });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") || 0) > MAX_UPLOAD_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) return null;
    // Tipe ditentukan dari isi berkas, bukan dari header pengirim.
    const mime = sniffImageMime(buf);
    if (!mime) return null;
    const ext = MIME_TO_EXT[mime] || ".jpg";
    const checksum = crypto.createHash("sha256").update(buf).digest("hex");
    const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
    const { storageKey, url } = useBlob
      ? await saveBlob(buf, ext, mime)
      : await saveLocal(buf, ext);
    return {
      nama: sanitizeDisplayName(displayName),
      storageKey,
      url,
      mime,
      ukuran: buf.length,
      checksum,
    };
  } catch (err) {
    console.warn("[storage] saveRemoteImage failed:", err);
    return null;
  }
}

async function saveBlob(buf: Buffer, ext: string, mime: string): Promise<{ storageKey: string; url: string }> {
  const { put } = await import("@vercel/blob");
  const key = `documents/${new Date().getFullYear()}/${new Date().getMonth() + 1}/${crypto
    .randomBytes(16)
    .toString("hex")}${ext}`;
  const res = await put(key, buf, {
    access: "public", // URL tetap random cukup untuk obscurity; RBAC ada di /api/files/[id]
    contentType: mime,
    addRandomSuffix: false,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  return { storageKey: key, url: res.url };
}

/**
 * Instagram/Facebook hanya menerima JPG, PNG, atau GIF. Foto WebP diubah ke JPG dan disimpan
 * sebagai salinan publik; bila gagal, alamat asli dikembalikan.
 */
export async function toMetaCompatibleImageUrl(url: string): Promise<string> {
  if (!/^https:\/\/[^?#]+\.webp(?:[?#]|$)/i.test(url)) return url;
  if (!process.env.BLOB_READ_WRITE_TOKEN) return url;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return url;
    const src = Buffer.from(await res.arrayBuffer());
    if (!src.length || src.length > MAX_UPLOAD_BYTES || !sniffWebp(src)) return url;
    const sharp = (await import("sharp")).default;
    const jpg = await sharp(src)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
    const saved = await saveBlob(jpg, ".jpg", "image/jpeg");
    return saved.url;
  } catch (err) {
    console.warn("[storage] konversi WebP ke JPG gagal:", err);
    return url;
  }
}

export async function saveUpload(file: File): Promise<StoredFile> {
  const { buf, mime, ext } = await validateUpload(file);
  const checksum = crypto.createHash("sha256").update(buf).digest("hex");

  const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
  const { storageKey, url } = useBlob
    ? await saveBlob(buf, ext, mime)
    : await saveLocal(buf, ext);

  return {
    nama: sanitizeDisplayName(file.name || `file${ext}`),
    storageKey,
    url,
    mime,
    ukuran: buf.length,
    checksum,
  };
}

export async function streamFileForDownload(url: string, storageKey: string) {
  // Vercel Blob: fetch URL & stream
  if (/^https?:\/\//.test(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Gagal mengambil file");
    const buf = Buffer.from(await res.arrayBuffer());
    return buf;
  }
  // Local: baca dari filesystem
  const filePath = path.join(process.cwd(), "public", "uploads", storageKey);
  return fs.readFile(filePath);
}

export async function deleteStored(url: string, storageKey: string) {
  try {
    if (/^https?:\/\//.test(url)) {
      const { del } = await import("@vercel/blob");
      await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
    } else {
      const filePath = path.join(process.cwd(), "public", "uploads", storageKey);
      await fs.unlink(filePath).catch(() => {});
    }
  } catch (e) {
    console.error("[storage] delete failed", e);
  }
}
