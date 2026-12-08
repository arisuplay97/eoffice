import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildMobileCorsHeaders, isMobileApiAction, routeMobileApiRequest } from "@/lib/mobile-api";
import { AduanDomainError, createAduan } from "@/lib/aduan-service";
import { normalizePhone, phoneLookupVariants } from "@/lib/phone";
import { saveUpload } from "@/lib/storage";
import { verifyHashedToken } from "@/lib/crypto";

export const dynamic = "force-dynamic";

function requireWebhookApiKey(req: NextRequest, headers: Record<string, string>) {
  const configuredApiKey = (process.env.WEBHOOK_API_KEY || "").trim();
  const providedKey =
    req.headers.get("x-api-key") ||
    req.headers.get("x-webhook-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  // Fail-closed: tanpa WEBHOOK_API_KEY di server, endpoint ini tertutup.
  if (!configuredApiKey || !verifyHashedToken(providedKey, configuredApiKey)) {
    return NextResponse.json({ ok: false, error: "Unauthorized: X-API-Key tidak valid." }, { status: 401, headers });
  }
  return null;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMobileCorsHeaders(req.headers.get("origin")) });
}

/**
 * GET /api/webhook/aduan
 * - ?phone=... / ?checkRole=1&noHp=... -> Cek role WhatsApp (PETUGAS vs PELANGGAN)
 * - ?id=... / ?noHp=... / ?noPelanggan=... -> Tracking status aduan (kompatibel V2.1.0)
 * - default -> Healthcheck & dokumentasi
 */
export async function GET(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const { searchParams } = new URL(req.url);
    // Pencarian berisi data pribadi (petugas/pelanggan) hanya untuk integrasi yang membawa API key.
    if (Array.from(searchParams.keys()).length > 0) {
      const denied = requireWebhookApiKey(req, headers);
      if (denied) return denied;
    }
    const id = searchParams.get("id");
    const noHp = searchParams.get("noHp");
    const noPelanggan = searchParams.get("noPelanggan");
    const phoneToCheck = searchParams.get("phone") || (searchParams.get("checkRole") ? noHp : null);

    // 1. WhatsApp Bot Role Check
    if (phoneToCheck) {
      const v = phoneLookupVariants(phoneToCheck);
      const petugas = await prisma.petugas.findFirst({
        where: {
          aktif: true,
          OR: [
            { noHp: v.normalized },
            { noHp: v.localZero },
            { noHp: v.plus62 },
            ...(v.last8.length >= 8 ? [{ noHp: { endsWith: v.last8 } }] : []),
          ],
        },
        include: {
          cabang: { select: { id: true, kode: true, nama: true, kontak: true } },
        },
      });

      if (petugas) {
        return NextResponse.json(
          {
            ok: true,
            isPetugas: true,
            role: "PETUGAS",
            petugas: {
              id: petugas.id,
              nama: petugas.nama,
              noHp: petugas.noHp,
              jabatan: petugas.role,
              cabangId: petugas.cabangId,
              cabangKode: petugas.cabang.kode,
              cabangNama: petugas.cabang.nama,
              notifAduanBaru: petugas.notifAduanBaru,
              notifDarurat: petugas.notifDarurat,
            },
          },
          { headers }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          isPetugas: false,
          role: "PELANGGAN",
          phone: v.normalized,
          message: "Nomor tidak terdaftar sebagai Petugas aktif. Perlakukan sebagai Pelanggan.",
        },
        { headers }
      );
    }

    // 2. Tracking Lookup
    if (id || noHp || noPelanggan) {
      const where: Record<string, unknown> = {};
      if (id) {
        where.id = { equals: id.trim().toUpperCase(), mode: "insensitive" };
      } else if (noHp) {
        const v = phoneLookupVariants(noHp);
        where.OR = [
          { noHp: { contains: v.last8 || v.normalized } },
          { noHp: v.normalized },
          { noHp: v.localZero },
        ];
      } else if (noPelanggan) {
        where.noPelanggan = { contains: noPelanggan.trim(), mode: "insensitive" };
      }

      const list = await prisma.aduan.findMany({
        where,
        include: {
          cabang: { select: { id: true, kode: true, nama: true, kontak: true } },
          penugasan: { include: { petugas: { select: { nama: true, role: true } } } },
          statusLogs: {
            orderBy: { waktu: "desc" },
            take: 10,
            select: { statusBaru: true, waktu: true, actorNama: true, keterangan: true },
          },
          dokumentasi: {
            where: { isValid: true },
            select: { id: true, tipeFoto: true, fotoUrl: true, caption: true, createdAt: true },
          },
        },
        orderBy: { waktuMasuk: "desc" },
        take: 10,
      });

      return NextResponse.json({ ok: true, count: list.length, items: list }, { headers });
    }

    // 3. Healthcheck & Docs
    return NextResponse.json(
      {
        ok: true,
        service: "SIAGA TIARA Webhook & Mobile Gateway",
        status: "active",
        version: "12.13",
        endpoints: {
          restWebhook: "POST /api/webhook/aduan",
          whatsappBot: "POST /api/webhook/whatsapp",
          mobileRpc: "POST /api/mobile (actions: getCabangList, submitAduan, trackAduan, registerDevice)",
        },
      },
      { headers }
    );
  } catch (err: unknown) {
    console.error("[webhook/aduan] GET error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memeriksa data." },
      { status: 500, headers }
    );
  }
}

/**
 * POST /api/webhook/aduan
 * Mendukung:
 * 1. GAS Mobile API V12.13 action envelope ({ action: "submitAduan"|"getCabangList"|... })
 * 2. REST JSON / Form / Multipart (termasuk file foto upload langsung & Base64)
 */
export async function POST(req: NextRequest) {
  const headers = buildMobileCorsHeaders(req.headers.get("origin"));
  try {
    const contentType = req.headers.get("content-type") || "";
    // Aksi Tiara Mobile (JSON ber-"action") punya pengaman dan batas sendiri di mobile-api;
    // selain itu pembuatan aduan lewat webhook wajib membawa API key.
    let preParsed: Record<string, unknown> | null = null;
    if (!contentType.includes("multipart/form-data") && !contentType.includes("application/x-www-form-urlencoded")) {
      const rawText = await req.text();
      try {
        preParsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        preParsed = { keterangan: rawText };
      }
    }
    if (!preParsed || !isMobileApiAction(preParsed.action)) {
      const denied = requireWebhookApiKey(req, headers);
      if (denied) return denied;
    }

    let body: Record<string, unknown> = {};
    const uploadedFileUrls: string[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      for (const [key, val] of formData.entries()) {
        if (val instanceof File && val.size > 0) {
          const saved = await saveUpload(val);
          uploadedFileUrls.push(saved.url);
        } else if (typeof val === "string") {
          body[key] = val;
        }
      }
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      formData.forEach((val, key) => {
        if (typeof val === "string") body[key] = val;
      });
    } else {
      body = preParsed || {};
    }

    // Auto-route GAS Mobile API V12.13 actions if sent here
    if (isMobileApiAction(body.action)) {
      const res = await routeMobileApiRequest(body);
      return NextResponse.json(res, { status: 200, headers });
    }

    const namaPelanggan = String(
      body.namaPelanggan || body.nama || body.name || body.senderName || body.pushName || body.sender || "Pelanggan Mobile"
    ).trim();

    const noHp = String(
      body.noHp || body.telepon || body.phone || body.sender || body.nomor_hp || body.from || "-"
    ).trim();

    const noPelanggan = String(
      body.noPelanggan || body.nomor_pelanggan || body.no_meter || body.idPelanggan || "-"
    ).trim();

    const keterangan = String(
      body.keterangan || body.keluhan || body.pesan || body.message || body.deskripsi || body.text || ""
    ).trim();

    const cabangInput = String(body.cabangId || body.cabang || body.unit || "").trim();
    const wilayahInput = String(body.wilayah || body.lokasi || body.alamat || "").trim();
    const lokasiDetail = String(body.lokasiDetail || body.alamat || "").trim();
    const sumberRaw = String(body.sumber || body.sumberAduan || body.source || "WHATSAPP").toUpperCase().trim();

    if (!keterangan && !body.jenisGangguan) {
      return NextResponse.json(
        { ok: false, error: "Payload tidak valid: field keterangan/keluhan atau jenisGangguan wajib diisi." },
        { status: 400, headers }
      );
    }

    // Collect photo URLs
    const photoUrls: string[] = [...uploadedFileUrls];
    const singlePhoto = body.fotoUrl || body.foto || body.gambar || body.image || body.fotoBase64;
    if (typeof singlePhoto === "string" && singlePhoto.trim()) {
      photoUrls.push(singlePhoto.trim());
    }
    if (Array.isArray(body.dokumentasi)) {
      for (const item of body.dokumentasi) {
        if (typeof item === "string" && item.trim()) photoUrls.push(item.trim());
        else if (item && typeof item === "object") {
          const u = (item as Record<string, unknown>).fotoUrl || (item as Record<string, unknown>).url;
          if (typeof u === "string" && u.trim()) photoUrls.push(u.trim());
        }
      }
    }

    const isMobile = sumberRaw.includes("APLIKASI") || sumberRaw.includes("MOBILE") || sumberRaw === "APP";

    const result = await createAduan({
      cabang: cabangInput || undefined,
      wilayah: wilayahInput || undefined,
      namaPelanggan,
      noPelanggan,
      noHp: normalizePhone(noHp) || noHp,
      jenisGangguan: String(body.jenisGangguan || keterangan),
      prioritas: body.prioritas ? String(body.prioritas) : undefined,
      sumberAduan: isMobile ? "APLIKASI" : sumberRaw,
      keterangan: keterangan || `Laporan ${body.jenisGangguan || "gangguan"} via ${sumberRaw}`,
      lokasiDetail: lokasiDetail || undefined,
      latitude: (body.latitude ?? body.lat) as number | string | undefined,
      longitude: (body.longitude ?? body.lng ?? body.long) as number | string | undefined,
      linkMaps: body.linkMaps ? String(body.linkMaps) : undefined,
      photoUrls,
      source: isMobile ? "APP_PELANGGAN" : "WEBHOOK_ADUAN",
      actorNama: isMobile ? `Aplikasi Mobile (${namaPelanggan})` : `Webhook ${sumberRaw}`,
      enforceBusinessHours: false,
      enforceActiveLimit: false,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Aduan berhasil masuk ke sistem SIAGA TIARA.",
        id: result.aduan.id,
        petugasNotified: result.petugasNotif.sent,
        aduan: {
          id: result.aduan.id,
          namaPelanggan: result.aduan.namaPelanggan,
          noHp: result.aduan.noHp,
          cabangNama: result.aduan.cabang.nama,
          jenisGangguan: result.aduan.jenisGangguan,
          prioritas: result.aduan.prioritas,
          status: result.aduan.status,
          sumberAduan: result.aduan.sumberAduan,
          latitude: result.aduan.latitude,
          longitude: result.aduan.longitude,
          linkMaps: result.aduan.linkMaps,
          waktuMasuk: result.aduan.waktuMasuk,
        },
      },
      { status: 201, headers }
    );
  } catch (err: unknown) {
    if (err instanceof AduanDomainError) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.httpStatus, headers });
    }
    console.error("[webhook/aduan] POST error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses webhook aduan." },
      { status: 500, headers }
    );
  }
}
