import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { signSession, setSessionCookie, type SessionUser } from "@/lib/auth";
import { hashPasswordOrPin, verifyPasswordOrPin } from "@/lib/crypto";
import { checkRateLimit, incrementRateLimit } from "@/lib/rate-limit";
import { Role } from "@prisma/client";

const MAX_LOGIN_FAILS = 5;
const MAX_LOGIN_FAILS_PER_USER = 15;
const MAX_LOGIN_FAILS_PER_IP = 40;
const LOGIN_LOCK_SECONDS = 15 * 60; // 15 minutes

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: string;
      password?: string;
      pin?: string;
      rememberMe?: boolean;
    };
    const username = String(body.username || "").trim();
    const enteredSecret = String(body.pin || body.password || "").trim();
    const rememberMe = Boolean(body.rememberMe);

    if (!username || !enteredSecret) {
      return NextResponse.json(
        { ok: false, error: "Pilih akun dan masukkan kata sandi." },
        { status: 400 }
      );
    }

    // Brute-force protection per username + client IP
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "local";
    const failKey = `AUTH_FAIL_${username.toLowerCase()}_${clientIp}`;
    // Batas tambahan per akun dan per IP agar tidak bisa diakali dengan mengganti IP atau akun.
    const userFailKey = `AUTH_FAIL_USER_${username.toLowerCase()}`;
    const ipFailKey = `AUTH_FAIL_IP_${clientIp}`;
    const [rlCheck, rlUser, rlIp] = await Promise.all([
      checkRateLimit(failKey, MAX_LOGIN_FAILS),
      checkRateLimit(userFailKey, MAX_LOGIN_FAILS_PER_USER),
      checkRateLimit(ipFailKey, MAX_LOGIN_FAILS_PER_IP),
    ]);
    const recordFail = () =>
      Promise.all([
        incrementRateLimit(failKey, LOGIN_LOCK_SECONDS),
        incrementRateLimit(userFailKey, LOGIN_LOCK_SECONDS),
        incrementRateLimit(ipFailKey, LOGIN_LOCK_SECONDS),
      ]);
    if (!rlCheck.allowed || !rlUser.allowed || !rlIp.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.",
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        username: { equals: username, mode: "insensitive" },
      },
      include: { cabang: true },
    });

    if (!user || !user.aktif) {
      await recordFail();
      return NextResponse.json(
        { ok: false, error: "Akun atau kredensial tidak valid." },
        { status: 401 }
      );
    }

    // Verify against bcrypt-hashed PIN or bcrypt-hashed password
    let isValid = false;
    let needsPinRehash = false;
    let needsPasswordRehash = false;

    if (user.pin) {
      const pinCheck = await verifyPasswordOrPin(enteredSecret, user.pin);
      if (pinCheck.valid) {
        isValid = true;
        needsPinRehash = pinCheck.needsRehash;
      }
    }

    if (!isValid && user.password) {
      const passCheck = await verifyPasswordOrPin(enteredSecret, user.password);
      if (passCheck.valid) {
        isValid = true;
        needsPasswordRehash = passCheck.needsRehash;
      }
    }

    if (!isValid) {
      await recordFail();
      return NextResponse.json(
        { ok: false, error: "Akun atau kredensial tidak valid." },
        { status: 401 }
      );
    }

    // Transparently upgrade any legacy unhashed PIN/password to bcrypt cost 12 + mark real online presence
    const now = new Date();
    const updatePayload: Record<string, unknown> = { lastLoginAt: now, lastSeenAt: now };
    if (needsPinRehash) {
      updatePayload.pin = await hashPasswordOrPin(enteredSecret);
    }
    if (needsPasswordRehash) {
      updatePayload.password = await hashPasswordOrPin(enteredSecret);
    }

    await prisma.user
      .update({
        where: { id: user.id },
        data: updatePayload,
      })
      .catch(() => {});

    // Clear failed attempt bucket on successful auth
    await prisma.rateLimitBucket.deleteMany({ where: { key: { in: [failKey, userFailKey] } } }).catch(() => {});

    const sessionUser: SessionUser = {
      id: user.id,
      username: user.username,
      nama: user.nama,
      role: user.role,
      cabangId: user.cabangId ?? null,
      cabangNama: user.cabang?.nama ?? null,
      canSeeAll:
        user.role === Role.ADMIN_PUSAT ||
        user.role === Role.DIREKSI ||
        user.role === Role.SUPER_ADMIN,
    };

    // 60 days when "Ingat saya" is checked, 12 hours otherwise
    const maxAgeSeconds = rememberMe ? 60 * 60 * 24 * 60 : 60 * 60 * 12;
    const token = await signSession(sessionUser, maxAgeSeconds, user.sessionVersion);
    await setSessionCookie(token, maxAgeSeconds);

    return NextResponse.json({
      ok: true,
      user: sessionUser,
    });
  } catch (err: unknown) {
    console.error("[auth/login] error:", err);
    return NextResponse.json(
      { ok: false, error: "Terjadi kesalahan pada server saat autentikasi." },
      { status: 500 }
    );
  }
}
