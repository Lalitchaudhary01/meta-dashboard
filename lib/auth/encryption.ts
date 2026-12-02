import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;

function resolveEncryptionKey(explicitKeyHex?: string): Buffer {
  const raw = (explicitKeyHex ?? process.env.ENCRYPTION_KEY ?? "").trim();
  if (!raw) {
    throw new Error(
      "ENCRYPTION_KEY environment variable is required for secret encryption."
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const fromBase64 = Buffer.from(raw, "base64");
  if (fromBase64.length === KEY_BYTES) {
    return fromBase64;
  }

  throw new Error(
    "ENCRYPTION_KEY must be a 64-character hex string or a 32-byte base64 key."
  );
}

/**
 * Encrypts sensitive strings (Meta access tokens, webhook secrets, integration configs)
 * using AES-256-GCM with a random 96-bit IV and authentication tag.
 */
export function encryptSecret(
  plaintext: string,
  explicitKeyHex?: string
): string {
  const key = resolveEncryptionKey(explicitKeyHex);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(
  payload: string,
  explicitKeyHex?: string
): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = resolveEncryptionKey(explicitKeyHex);
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateSecureToken(prefix = "cf"): string {
  return `${prefix}_${randomBytes(24).toString("base64url")}`;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith("scrypt:")) {
    const parts = stored.split(":");
    if (parts.length !== 3) return false;
    const [, salt, hashHex] = parts;
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }
  return bcrypt.compareSync(password, stored);
}

/**
 * Verifies Meta X-Hub-Signature-256 or ConnectFlow webhook HMAC-SHA256 signatures
 * using constant-time comparison.
 */
export function verifyHmacSha256Signature(
  rawBody: string | Buffer,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  const actualBuf = Buffer.from(signatureHeader, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

