import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getSession, canManageIntegrations } from "@/lib/auth";
import {
  connectMetaPage,
  getMetaConfig,
  savePendingMetaPages,
  type MetaPageCandidate,
} from "@/lib/meta-omnichannel";
import { getAllRuntimeSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const GRAPH = "https://graph.facebook.com/v27.0";
const STATE_COOKIE = "meta_oauth_state";
const SCOPES = [
  "pages_show_list",
  "pages_messaging",
  "pages_manage_metadata",
  "pages_read_engagement",
  "instagram_basic",
  "instagram_manage_comments",
  "instagram_manage_messages",
  "business_management",
].join(",");

function appOrigin(req: NextRequest): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "") || new URL(req.url).origin;
}

function backToSettings(req: NextRequest, ok: boolean, message: string, result?: string) {
  const url = new URL("/dashboard", appOrigin(req));
  url.searchParams.set("section", "integrations");
  url.searchParams.set("meta_oauth", result || (ok ? "ok" : "error"));
  url.searchParams.set("meta_msg", message.slice(0, 300));
  const res = NextResponse.redirect(url);
  res.cookies.delete(STATE_COOKIE);
  return res;
}

async function graphGet(path: string, params: Record<string, string>) {
  const res = await fetch(`${GRAPH}${path}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || json.error) throw new Error(json.error?.message || `Graph API HTTP ${res.status}`);
  return json;
}

/**
 * GET /api/integrations/meta/oauth
 * - tanpa ?code : mengarahkan Administrator ke dialog Login Facebook
 * - dengan ?code: callback; menukar code menjadi Page Access Token jangka panjang,
 *   menyimpannya terenkripsi, dan mendaftarkan halaman ke webhook pesan.
 */
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user || !canManageIntegrations(user.role)) {
    return NextResponse.json({ ok: false, error: "Khusus Administrator Pusat." }, { status: 403 });
  }

  const rt = await getAllRuntimeSettings();
  const appId = (rt.META_APP_ID || process.env.META_APP_ID || "").trim();
  const cfg = await getMetaConfig();
  if (!appId || !cfg.appSecret) {
    return backToSettings(req, false, "Isi dan simpan Meta App ID dan App Secret terlebih dahulu.");
  }

  const { searchParams } = new URL(req.url);
  const redirectUri = `${appOrigin(req)}/api/integrations/meta/oauth`;
  const code = searchParams.get("code");

  if (!code) {
    if (searchParams.get("error")) {
      return backToSettings(req, false, searchParams.get("error_description") || "Login Facebook dibatalkan.");
    }
    const state = crypto.randomBytes(24).toString("hex");
    const dialog = new URL("https://www.facebook.com/v27.0/dialog/oauth");
    dialog.searchParams.set("client_id", appId);
    dialog.searchParams.set("redirect_uri", redirectUri);
    dialog.searchParams.set("state", state);
    dialog.searchParams.set("scope", SCOPES);
    dialog.searchParams.set("response_type", "code");
    const res = NextResponse.redirect(dialog);
    res.cookies.set(STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 600,
      path: "/api/integrations/meta/oauth",
    });
    return res;
  }

  const expectedState = cookies().get(STATE_COOKIE)?.value || "";
  const gotState = searchParams.get("state") || "";
  if (
    !expectedState ||
    expectedState.length !== gotState.length ||
    !crypto.timingSafeEqual(Buffer.from(expectedState), Buffer.from(gotState))
  ) {
    return backToSettings(req, false, "Sesi login Facebook tidak valid. Ulangi dari tombol Login.");
  }

  try {
    const short = await graphGet("/oauth/access_token", {
      client_id: appId,
      client_secret: cfg.appSecret,
      redirect_uri: redirectUri,
      code,
    });
    const long = await graphGet("/oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: cfg.appSecret,
      fb_exchange_token: String(short.access_token),
    });
    const accounts = await graphGet("/me/accounts", {
      fields: "id,name,access_token,instagram_business_account{id,username}",
      limit: "100",
      access_token: String(long.access_token),
    });
    const pages = (Array.isArray(accounts.data) ? accounts.data : []) as Array<Record<string, any>>;
    if (pages.length === 0) {
      return backToSettings(req, false, "Akun ini tidak mengelola Halaman Facebook mana pun, atau izin halaman tidak diberikan.");
    }
    const candidates: MetaPageCandidate[] = pages.map((p) => ({
      id: String(p.id),
      name: String(p.name || p.id),
      accessToken: String(p.access_token),
      instagramId: String(p.instagram_business_account?.id || ""),
      instagramUsername: String(p.instagram_business_account?.username || ""),
    }));
    if (candidates.length > 1) {
      await savePendingMetaPages(candidates);
      return backToSettings(req, true, `${candidates.length} halaman ditemukan. Pilih halaman yang dipakai.`, "pilih");
    }
    await savePendingMetaPages([]);
    return backToSettings(req, true, await connectMetaPage(candidates[0]));
  } catch (err) {
    return backToSettings(req, false, err instanceof Error ? err.message : "Gagal menghubungkan akun Meta.");
  }
}
