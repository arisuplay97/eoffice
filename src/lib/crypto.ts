import crypto from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Fundamental Cryptographic Security Module — SIAGA TIARA
 * - Zero hardcoded secrets (strictly reads process.env)
 * - Bcrypt (cost 12) for passwords & operator PINs
 * - SHA-256 + timingSafeEqual for one-way hashed API keys & webhook verify tokens
 * - AES-256-GCM authenticated encryption at rest for outbound provider tokens (Meta/Kirimin)
 * - Strict allowlist/blocklist redaction so secrets are never leaked to frontend APIs
 */

const BCRYPT_ROUNDS = 12;
const ENC_PREFIX = "enc:v1:";
const HASH_PREFIX = "sha256:";

export const SENSITIVE_SETTING_KEYS = new Set<string>([
  "META_APP_SECRET",
  "META_OAUTH_PENDING",
  "META_VERIFY_TOKEN",
  "META_VERIFY_TOKEN_HASH",
  "FACEBOOK_PAGE_TOKEN",
  "INSTAGRAM_ACCESS_TOKEN",
  "WHATSAPP_API_TOKEN",
  "WHATSAPP_WEBHOOK_SECRET",
  "BILLING_API_TOKEN",
  "CRM_API_KEY",
  "FCM_PRIVATE_KEY",
  "SHARED_AI_API_KEY",
  "GEMINI_API_KEY",
  "WEBHOOK_API_KEY_HASH",
]);

export function isSensitiveSettingKey(key: string): boolean {
  const upper = String(key || "").trim().toUpperCase();
  if (SENSITIVE_SETTING_KEYS.has(upper)) return true;
  return /(SECRET|TOKEN|PASSWORD|PRIVATE_KEY|API_KEY|HASH)$/i.test(upper);
}

/**
 * Strictly require JWT_SECRET from environment (NO hardcoded fallback!)
 */
export function getRequiredJwtSecret(): string {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "SECURITY ERROR: Environment variable JWT_SECRET wajib disetel (minimal 32 karakter acak)."
    );
  }
  return secret;
}

function getEncryptionKey(): Buffer {
  const master = (process.env.SECRETS_ENCRYPTION_KEY || process.env.JWT_SECRET || "").trim();
  if (!master || master.length < 32) {
    throw new Error(
      "SECURITY ERROR: SECRETS_ENCRYPTION_KEY atau JWT_SECRET (min 32 karakter) wajib disetel untuk enkripsi token."
    );
  }
  // Domain-separated 256-bit key derivation
  return crypto
    .createHash("sha256")
    .update(`siaga-tiara:aes-256-gcm:v1:${master}`, "utf8")
    .digest();
}

/**
 * One-way Bcrypt hashing for passwords & PINs (cost 12)
 */
export async function hashPasswordOrPin(secret: string): Promise<string> {
  return bcrypt.hash(String(secret), BCRYPT_ROUNDS);
}

export function isBcryptHash(val?: string | null): boolean {
  return typeof val === "string" && /^\$2[aby]\$\d{2}\$/.test(val);
}

/**
 * Verify password or PIN using bcrypt (with legacy plaintext migration detection)
 */
export async function verifyPasswordOrPin(
  candidate: string,
  stored: string | null | undefined
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!candidate || !stored) return { valid: false, needsRehash: false };

  if (isBcryptHash(stored)) {
    const valid = await bcrypt.compare(candidate, stored);
    return { valid, needsRehash: false };
  }

  // Timing-safe comparison for legacy unhashed PINs so login still works while triggering immediate bcrypt upgrade
  const a = crypto.createHash("sha256").update(candidate, "utf8").digest();
  const b = crypto.createHash("sha256").update(stored.trim(), "utf8").digest();
  const valid = crypto.timingSafeEqual(a, b);
  return { valid, needsRehash: valid };
}

/**
 * One-way SHA-256 hashing + constant-time verification for API Keys & Webhook Verify Tokens
 */
export function hashTokenSha256(rawToken: string): string {
  const digest = crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
  return `${HASH_PREFIX}${digest}`;
}

export function verifyHashedToken(candidate: string, storedOrRaw: string): boolean {
  const cand = String(candidate || "").trim();
  const stored = String(storedOrRaw || "").trim();
  if (!cand || !stored) return false;

  const candDigestHex = crypto.createHash("sha256").update(cand, "utf8").digest("hex");
  const expectedHex = stored.startsWith(HASH_PREFIX)
    ? stored.slice(HASH_PREFIX.length)
    : crypto.createHash("sha256").update(stored, "utf8").digest("hex");

  const a = Buffer.from(candDigestHex, "utf8");
  const b = Buffer.from(expectedHex, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Constant-time string comparison (prevents timing side-channels on webhook secrets)
 */
export function timingSafeStringEqual(aStr: string, bStr: string): boolean {
  const a = crypto.createHash("sha256").update(aStr, "utf8").digest();
  const b = crypto.createHash("sha256").update(bStr, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * AES-256-GCM Authenticated Encryption for outbound third-party tokens stored in DB
 */
export function encryptSecret(plaintext: string): string {
  const raw = String(plaintext || "").trim();
  if (!raw) return "";
  if (raw.startsWith(ENC_PREFIX)) return raw;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(stored: string | null | undefined): string {
  const val = String(stored || "").trim();
  if (!val) return "";
  if (!val.startsWith(ENC_PREFIX)) return val; // Legacy fallback before encryption

  try {
    const parts = val.slice(ENC_PREFIX.length).split(":");
    if (parts.length !== 3) return "";
    const [ivB64, tagB64, ctB64] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ctB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (err) {
    console.warn("[crypto] decryptSecret failed (key mismatch or tampered ciphertext)");
    return "";
  }
}

export function generateSecureToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function stripSensitiveSettings<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!isSensitiveSettingKey(k)) {
      safe[k] = v;
    }
  }
  return safe as Partial<T>;
}
