import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { canAccessCrmInbox, getSession } from "@/lib/auth";
import { matchesMediaSignature } from "@/lib/storage";

export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const ALLOWED_VIDEO_MIME: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/x-m4v": ".m4v",
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 35 * 1024 * 1024; // 35 MB

export async function POST(req: NextRequest) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessCrmInbox(user.role)) {
      return NextResponse.json(
        { ok: false, error: "Akses unggah media CRM khusus Administrator Pusat." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
      return NextResponse.json(
        { ok: false, error: "Berkas media tidak ditemukan." },
        { status: 400 }
      );
    }

    const mime = (file.type || "").toLowerCase().trim();
    const isImage = mime in ALLOWED_IMAGE_MIME;
    const isVideo = mime in ALLOWED_VIDEO_MIME;

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          ok: false,
          error: "Format berkas tidak didukung. Gunakan foto (JPG/PNG/WebP/GIF) atau video (MP4/WebM/MOV).",
        },
        { status: 400 }
      );
    }

    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          ok: false,
          error: isVideo
            ? "Ukuran video maksimal 35 MB."
            : "Ukuran foto maksimal 10 MB.",
        },
        { status: 413 }
      );
    }

    const ext = isImage ? ALLOWED_IMAGE_MIME[mime] : ALLOWED_VIDEO_MIME[mime];
    const filename = `crm_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMediaSignature(buffer, mime === "image/jpg" ? "image/jpeg" : mime)) {
      return NextResponse.json({ ok: false, error: "Isi berkas tidak sesuai dengan tipe yang diklaim." }, { status: 400 });
    }

    // Optional Vercel Blob support if configured in production
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { put } = await import("@vercel/blob");
        const uploaded = await put(`crm/${filename}`, buffer, {
          access: "public",
          contentType: mime,
        });
        return NextResponse.json({
          ok: true,
          mediaUrl: uploaded.url,
          mediaType: isVideo ? "video" : "image",
          filename,
          size: file.size,
        });
      } catch (blobErr) {
        console.warn("[crm/upload] Vercel Blob fallback to local storage:", blobErr);
      }
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), buffer);

    return NextResponse.json({
      ok: true,
      mediaUrl: `/api/files/${filename}`,
      mediaType: isVideo ? "video" : "image",
      filename,
      size: file.size,
    });
  } catch (err: unknown) {
    console.error("[api/crm/upload] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal mengunggah media." },
      { status: 500 }
    );
  }
}
