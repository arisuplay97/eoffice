import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { cookies } from "next/headers";
import { Role } from "@prisma/client";
import { getRequiredJwtSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

const COOKIE_NAME = "tiara_session";
const ALG = "HS256";

function getSecret(): Uint8Array {
  return new TextEncoder().encode(getRequiredJwtSecret());
}

export type SessionUser = {
  id: string;
  username: string;
  nama: string;
  role: Role;
  cabangId: string | null;
  cabangNama?: string | null;
  canSeeAll: boolean;
};

export type SessionPayload = JWTPayload & { user: SessionUser; sv?: number };

export async function signSession(user: SessionUser, maxAgeSeconds = 60 * 60 * 12, sessionVersion = 0) {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ user, sv: sessionVersion })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt(now)
    .setExpirationTime(now + maxAgeSeconds)
    .setIssuer("siaga-tiara")
    .setAudience("siaga-tiara")
    .sign(getSecret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: "siaga-tiara",
      audience: "siaga-tiara",
    });
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string, maxAgeSeconds = 60 * 60 * 12) {
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie() {
  cookies().delete(COOKIE_NAME);
}

// Sesi dicek ulang ke database (cache singkat) supaya akun yang dinonaktifkan, ganti PIN,
// atau logout langsung kehilangan akses walau tokennya belum kedaluwarsa.
const SESSION_CACHE_MS = 10_000;
const sessionCache = new Map<string, { at: number; user: SessionUser | null }>();

export function invalidateSessionCache(userId?: string) {
  if (!userId) return sessionCache.clear();
  for (const key of Array.from(sessionCache.keys())) {
    if (key.startsWith(`${userId}:`)) sessionCache.delete(key);
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySession(token);
  const claimed = payload?.user;
  if (!claimed?.id) return null;

  const version = Number(payload?.sv ?? 0);
  const cacheKey = `${claimed.id}:${version}`;
  const cached = sessionCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SESSION_CACHE_MS) return cached.user;

  const row = await prisma.user.findUnique({
    where: { id: claimed.id },
    select: {
      id: true,
      username: true,
      nama: true,
      role: true,
      aktif: true,
      cabangId: true,
      sessionVersion: true,
      cabang: { select: { nama: true } },
    },
  });
  const user: SessionUser | null =
    row && row.aktif && row.sessionVersion === version
      ? {
          id: row.id,
          username: row.username,
          nama: row.nama,
          role: row.role,
          cabangId: row.cabangId ?? null,
          cabangNama: row.cabang?.nama ?? null,
          canSeeAll: canSeeAllBranches(row.role),
        }
      : null;
  if (sessionCache.size > 500) sessionCache.clear();
  sessionCache.set(cacheKey, { at: Date.now(), user });
  return user;
}

/** Mencabut semua sesi aktif milik user (dipakai saat logout, ganti PIN, atau akun dinonaktifkan). */
export async function revokeUserSessions(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } }).catch(() => {});
  invalidateSessionCache(userId);
}

export async function requireSession(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) throw new Response("Unauthorized", { status: 401 });
  return user;
}

export const SESSION_COOKIE = COOKIE_NAME;

/** Peran Hublang memakai slot KEPALA_BAGIAN agar struktur database tidak berubah. */
export const HUBLANG_ROLE = Role.KEPALA_BAGIAN;

/** Admin Pusat/Super Admin saja: Medsos Center, Integrasi API, Otomatisasi, kelola akun pusat. */
export function isSuperRole(role: Role): boolean {
  return role === Role.ADMIN_PUSAT || role === Role.SUPER_ADMIN;
}

/** Admin operasional: Admin Pusat, Super Admin, dan Hublang. */
export function isAdminRole(role: Role): boolean {
  return isSuperRole(role) || role === HUBLANG_ROLE;
}

export function canSeeAllBranches(role: Role): boolean {
  return isAdminRole(role) || role === Role.DIREKSI;
}

export function canManageSettings(role: Role): boolean {
  return isAdminRole(role);
}

export function canManageIntegrations(role: Role): boolean {
  return isSuperRole(role);
}

export function canReassignBranch(role: Role): boolean {
  return isAdminRole(role);
}

export function canAccessCrmInbox(role: Role): boolean {
  return isAdminRole(role);
}
