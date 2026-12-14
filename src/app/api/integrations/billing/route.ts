import { NextResponse, type NextRequest } from "next/server";
import { getSession, canManageIntegrations } from "@/lib/auth";
import { getBillingConfig, isAllowedBillingBaseUrl, lookupCustomerBilling, saveBillingConfig } from "@/lib/billing";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DENIED = { ok: false, error: "Pengaturan API tagihan khusus Administrator Pusat." };

async function publicConfig() {
  const cfg = await getBillingConfig();
  // Token tidak pernah dikirim ke frontend.
  return { hasToken: Boolean(cfg.token), tokenDariPengaturan: cfg.dariPengaturan, baseUrl: cfg.baseUrl };
}

export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!canManageIntegrations(user.role)) return NextResponse.json(DENIED, { status: 403 });
  return NextResponse.json({ ok: true, config: await publicConfig() });
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || !canManageIntegrations(user.role)) return NextResponse.json(DENIED, { status: 403 });

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "save_billing_config") {
      const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
      if (!isAllowedBillingBaseUrl(baseUrl)) {
        return NextResponse.json(
          { ok: false, error: "Alamat API harus diawali https:// atau http:// dan bukan alamat lokal." },
          { status: 400 }
        );
      }
      await saveBillingConfig({
        baseUrl: baseUrl.slice(0, 300),
        token: typeof body.token === "string" && body.token.trim() ? body.token.slice(0, 500) : undefined,
      });
      return NextResponse.json({ ok: true, message: "Pengaturan API tagihan disimpan.", config: await publicConfig() });
    }

    if (action === "test_billing") {
      const no = String(body.noPelanggan || "").trim();
      if (!/^\d{4,20}$/.test(no)) {
        return NextResponse.json({ ok: false, error: "Isi nomor pelanggan uji (angka saja)." }, { status: 400 });
      }
      const started = Date.now();
      const res = await lookupCustomerBilling(no);
      const detik = ((Date.now() - started) / 1000).toFixed(1);
      if (res.status === "HAS_BILL") {
        return NextResponse.json({
          ok: true,
          message: `Terhubung (${detik} detik). ${res.nama || "Pelanggan"}: ${res.totalLembar} lembar tagihan, total Rp${Math.round(res.totalTagihan).toLocaleString("id-ID")}.`,
        });
      }
      if (res.status === "NO_BILL") {
        return NextResponse.json({ ok: true, message: `Terhubung (${detik} detik). ${res.nama || "Pelanggan"}: tidak ada tagihan aktif.` });
      }
      if (res.status === "CUSTOMER_NOT_FOUND") {
        return NextResponse.json(
          { ok: false, error: `API menjawab (${detik} detik), tetapi nomor ${no} tidak ditemukan. Coba nomor pelanggan lain; bila tetap begitu, periksa token.${res.petunjukApi ? ` Jawaban API: ${res.petunjukApi}` : ""}` },
          { status: 400 }
        );
      }
      if (res.alamatSalah) {
        return NextResponse.json(
          { ok: false, error: `Server menjawab "404 halaman tidak ada" (${detik} detik). Alamat API salah: isi sampai bagian sebelum nama perintah, misalnya berakhir di /pelanggan.` },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { ok: false, error: res.status === "UNCONFIGURED" ? "Alamat atau token API tagihan belum diisi." : `API tagihan tidak menjawab (${detik} detik). Periksa alamat API.` },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: false, error: "Action tidak dikenali." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses pengaturan API tagihan." },
      { status: 500 }
    );
  }
}
