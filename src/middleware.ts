import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_PATHS = [
  "/login",
  "/tv",
  "/verify",
  "/lacak",
  "/kebijakan-privasi",
  "/api/lacak",
  "/api/auth/login",
  "/api/webhook",
  "/api/mobile",
  "/api/v1",
  "/api/files",
  "/api/health",
];
const SESSION_COOKIE = "tiara_session";

function isPublic(pathname: string) {
  if (pathname === "/") return true;
  if (pathname.startsWith("/_next")) return true;
  if (pathname.startsWith("/favicon")) return true;
  if (pathname.startsWith("/assets")) return true;
  if (pathname.startsWith("/logo")) return true;
  // Pengecualian berkas statis tidak berlaku untuk /api agar tidak bisa dipakai melewati pengecekan sesi.
  if (!pathname.startsWith("/api/") && /\.(png|jpg|jpeg|gif|svg|ico|webp|css|js|woff2?)$/i.test(pathname)) return true;
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

async function verifyToken(token: string) {
  try {
    const secret = (process.env.JWT_SECRET || "").trim();
    if (!secret || secret.length < 32) {
      // Fail-closed: never fall back to a hardcoded secret
      return null;
    }
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: "siaga-tiara",
      audience: "siaga-tiara",
    });
    return payload;
  } catch {
    return null;
  }
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Tolak permintaan lintas situs (CSRF) ke API yang memakai cookie sesi. */
function isCrossSiteRequest(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.includes("..") || pathname.includes("%2e%2e")) {
    return new NextResponse("Bad Request", { status: 400 });
  }

  if (isPublic(pathname)) {
    if (pathname === "/login") {
      const token = req.cookies.get(SESSION_COOKIE)?.value;
      if (token && (await verifyToken(token))) {
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/") && MUTATING.has(req.method) && isCrossSiteRequest(req)) {
    return NextResponse.json({ ok: false, error: "Permintaan lintas situs ditolak." }, { status: 403 });
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
