export type LogLevel = "info" | "warn" | "error";

const REDACTED_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "password",
  "passwordhash",
  "token",
  "accesstoken",
  "secret",
  "appsecret",
  "webhooksecret",
  "signingsecret",
  "apikey",
  "hashedkey",
  "encryptedsecret",
  "database_url",
  "redis_url",
  "auth_secret",
  "encryption_key",
]);

function redactStringSecrets(input: string): string {
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .replace(/\bEAA[A-Za-z0-9]{15,}/g, "[REDACTED]")
    .replace(/(access_token=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(cf_live_|whsec_|sk_live_|sk_test_|rzp_live_|rzp_test_)[A-Za-z0-9_-]+/g, "$1[REDACTED]")
    .replace(/((?:postgres|postgresql|redis|rediss):\/\/)[^@\s]+@/gi, "$1[REDACTED]@");
}

export function sanitizeLogMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[Truncated]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactStringSecrets(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactStringSecrets(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeLogMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Emits structured single-line JSON logs safe for cloud log aggregators
 * (Vercel Logs, CloudWatch, Datadog, Loki) with automatic secret redaction.
 */
export function logStructured(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: "connectflow",
    event,
    ...(meta ? (sanitizeLogMeta(meta) as Record<string, unknown>) : {}),
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
