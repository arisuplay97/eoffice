import { NextResponse, type NextRequest } from "next/server";
import { getSession, canManageIntegrations } from "@/lib/auth";
import { callSharedAi, getAiConfig, isAllowedAiBaseUrl, saveAiConfig } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DENIED = { ok: false, error: "Pengaturan AI khusus Administrator Pusat." };

async function publicConfig() {
  const cfg = await getAiConfig();
  // Kunci API tidak pernah dikirim ke frontend.
  return {
    hasApiKey: Boolean(cfg.apiKey),
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    format: cfg.format,
    timeoutSeconds: cfg.timeoutSeconds,
    customerEnabled: cfg.customerEnabled,
    direksiEnabled: cfg.direksiEnabled,
  };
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

    if (action === "save_ai_config") {
      const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
      if (baseUrl && !isAllowedAiBaseUrl(baseUrl)) {
        return NextResponse.json({ ok: false, error: "Alamat API harus diawali https://" }, { status: 400 });
      }
      await saveAiConfig({
        apiKey: typeof body.apiKey === "string" && body.apiKey.trim() ? body.apiKey.slice(0, 500) : undefined,
        baseUrl: baseUrl?.slice(0, 300),
        model: typeof body.model === "string" ? body.model.slice(0, 120) : undefined,
        format: typeof body.format === "string" ? body.format : undefined,
        timeoutSeconds: body.timeoutSeconds !== undefined ? Number(body.timeoutSeconds) : undefined,
        customerEnabled: body.customerEnabled !== undefined ? Boolean(body.customerEnabled) : undefined,
        direksiEnabled: body.direksiEnabled !== undefined ? Boolean(body.direksiEnabled) : undefined,
      });
      return NextResponse.json({ ok: true, message: "Pengaturan AI disimpan.", config: await publicConfig() });
    }

    if (action === "test_ai") {
      const started = Date.now();
      const res = await callSharedAi([{ role: "user", content: "Balas satu kata: OK" }], { maxTokens: 20, temperature: 0 });
      const ms = Date.now() - started;
      if (!res.success) return NextResponse.json({ ok: false, error: res.error || "AI gagal menjawab." }, { status: 400 });
      return NextResponse.json({
        ok: true,
        message: `Terhubung (${res.model}, ${(ms / 1000).toFixed(1)} detik). Jawaban: ${(res.text || "").slice(0, 80)}`,
      });
    }

    return NextResponse.json({ ok: false, error: "Action tidak dikenali." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Gagal memproses pengaturan AI." },
      { status: 500 }
    );
  }
}
