import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "cf_session";
export const ORG_COOKIE_NAME = "cf_org_id";
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSigningSecret(): string | null {
  const secret = (process.env.AUTH_SECRET ?? "").trim();
  if (secret.length < 16) {
    return null;
  }
  return secret;
}

export function requireSigningSecret(): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error(
      "AUTH_SECRET environment variable (min 16 characters) must be configured."
    );
  }
  return secret;
}

export function signSessionCookieValue(rawToken: string): string {
  const sig = createHmac("sha256", requireSigningSecret())
    .update(rawToken, "utf8")
    .digest("base64url");
  return `${rawToken}.${sig}`;
}

export function verifySignedSessionCookie(cookieVal: string): string | null {
  const parts = cookieVal.split(".");
  if (parts.length !== 2) return null;
  const [rawToken, sig] = parts;
  if (!rawToken || !sig) return null;
  const secret = getSigningSecret();
  if (!secret) return null;

  try {
    const expected = createHmac("sha256", secret)
      .update(rawToken, "utf8")
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    return rawToken;
  } catch {
    return null;
  }
}

export function clampSessionTimeoutMinutes(timeoutMinutes?: number | null): number {
  if (!timeoutMinutes || !Number.isFinite(timeoutMinutes)) {
    return 60 * 24 * 7; // 7 days
  }
  return Math.min(Math.max(Math.round(timeoutMinutes), 15), 60 * 24 * 30);
}

