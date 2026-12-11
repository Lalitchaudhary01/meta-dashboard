export type DeploymentTargetEnv = "development" | "test" | "production";

export interface EnvValidationIssue {
  key: string;
  severity: "error" | "warning";
  message: string;
}

export interface EnvValidationReport {
  environment: DeploymentTargetEnv;
  valid: boolean;
  errors: EnvValidationIssue[];
  warnings: EnvValidationIssue[];
  subsystems: {
    database: boolean;
    auth: boolean;
    encryption: boolean;
    redis: boolean;
    whatsapp: boolean;
    payments: boolean;
  };
}

function isValidPostgresUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "postgresql:" || u.protocol === "postgres:";
  } catch {
    return false;
  }
}

function isValidRedisUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "redis:" || u.protocol === "rediss:";
  } catch {
    return false;
  }
}

function isValidEncryptionKeyFormat(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return !/^0+$/.test(trimmed);
  }
  const buf = Buffer.from(trimmed, "base64");
  return buf.length === 32 && buf.some((b) => b !== 0);
}

/**
 * Validates ConnectFlow runtime environment variables without leaking secret values.
 */
export function validateRuntimeEnvironment(
  env: Record<string, string | undefined> = process.env
): EnvValidationReport {
  const nodeEnv: DeploymentTargetEnv =
    env.NODE_ENV === "production"
      ? "production"
      : env.NODE_ENV === "test"
        ? "test"
        : "development";

  const errors: EnvValidationIssue[] = [];
  const warnings: EnvValidationIssue[] = [];

  // 1. PostgreSQL DATABASE_URL
  const dbOk = isValidPostgresUrl(env.DATABASE_URL);
  if (!dbOk) {
    errors.push({
      key: "DATABASE_URL",
      severity: "error",
      message: "Must be a valid postgres:// or postgresql:// connection URI.",
    });
  } else if (nodeEnv === "production" && env.DATABASE_URL && !env.DATABASE_URL.includes("sslmode=")) {
    warnings.push({
      key: "DATABASE_URL",
      severity: "warning",
      message: "Production DATABASE_URL should include SSL (e.g. ?sslmode=require).",
    });
  }

  // 2. AUTH_SECRET
  const authSecret = (env.AUTH_SECRET ?? "").trim();
  const minAuthLen = nodeEnv === "production" ? 32 : 16;
  const authOk =
    authSecret.length >= minAuthLen &&
    !authSecret.toLowerCase().includes("replace-with");
  if (!authOk) {
    errors.push({
      key: "AUTH_SECRET",
      severity: "error",
      message: `Must be configured with at least ${minAuthLen} non-placeholder characters.`,
    });
  }

  // 3. ENCRYPTION_KEY
  const encOk = isValidEncryptionKeyFormat(env.ENCRYPTION_KEY);
  if (!encOk) {
    errors.push({
      key: "ENCRYPTION_KEY",
      severity: "error",
      message: "Must be a non-zero 64-char hex or 32-byte base64 key for AES-256-GCM.",
    });
  }

  // 4. NEXT_PUBLIC_APP_URL
  const appUrl = (env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (!appUrl) {
    const issue: EnvValidationIssue = {
      key: "NEXT_PUBLIC_APP_URL",
      severity: nodeEnv === "production" ? "error" : "warning",
      message: "Public application origin URL is missing.",
    };
    if (issue.severity === "error") errors.push(issue);
    else warnings.push(issue);
  } else {
    try {
      const parsedAppUrl = new URL(appUrl);
      if (nodeEnv === "production" && parsedAppUrl.protocol !== "https:") {
        errors.push({
          key: "NEXT_PUBLIC_APP_URL",
          severity: "error",
          message: "Production NEXT_PUBLIC_APP_URL must use https://.",
        });
      }
      if (
        nodeEnv === "production" &&
        (parsedAppUrl.hostname === "localhost" ||
          parsedAppUrl.hostname === "127.0.0.1")
      ) {
        errors.push({
          key: "NEXT_PUBLIC_APP_URL",
          severity: "error",
          message: "Production NEXT_PUBLIC_APP_URL cannot point to localhost.",
        });
      }
    } catch {
      errors.push({
        key: "NEXT_PUBLIC_APP_URL",
        severity: "error",
        message: "NEXT_PUBLIC_APP_URL must be a valid URL.",
      });
    }
  }

  // 5. REDIS_URL (Recommended/required when running background workers)
  const redisUrl = (env.REDIS_URL ?? "").trim();
  const redisOk = isValidRedisUrl(redisUrl);
  if (!redisUrl) {
    warnings.push({
      key: "REDIS_URL",
      severity: "warning",
      message:
        "REDIS_URL is unset: BullMQ workers and distributed cross-instance rate limiting are disabled until configured.",
    });
  } else if (!redisOk) {
    errors.push({
      key: "REDIS_URL",
      severity: "error",
      message: "REDIS_URL must be a valid redis:// or rediss:// URL.",
    });
  }

  // 6. WhatsApp Cloud API partial vs complete configuration checks
  const waFields = [
    env.WHATSAPP_API_VERSION?.trim(),
    env.WHATSAPP_ACCESS_TOKEN?.trim(),
    env.WHATSAPP_APP_SECRET?.trim(),
    env.WHATSAPP_VERIFY_TOKEN?.trim(),
    env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim(),
    env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  ];
  const waSetCount = waFields.filter(Boolean).length;
  const waOk = waSetCount === waFields.length;
  if (waSetCount > 0 && !waOk) {
    warnings.push({
      key: "WHATSAPP_*",
      severity: "warning",
      message:
        "WhatsApp Cloud API is partially configured; complete all required WHATSAPP_* variables before live messaging.",
    });
  } else if (waSetCount === 0) {
    warnings.push({
      key: "WHATSAPP_*",
      severity: "warning",
      message:
        "WhatsApp Cloud API environment variables are not set; per-account encrypted credentials or later env configuration required.",
    });
  }

  // 7. Payment provider check
  const paymentProvider = (env.PAYMENT_PROVIDER ?? "").trim().toLowerCase();
  const paymentOk =
    (paymentProvider === "stripe" &&
      Boolean(env.PAYMENT_API_SECRET?.trim()) &&
      Boolean(env.PAYMENT_WEBHOOK_SECRET?.trim())) ||
    (paymentProvider === "razorpay" &&
      Boolean(env.PAYMENT_API_KEY?.trim()) &&
      Boolean(env.PAYMENT_API_SECRET?.trim()) &&
      Boolean(env.PAYMENT_WEBHOOK_SECRET?.trim()));

  if (paymentProvider && !paymentOk) {
    errors.push({
      key: "PAYMENT_*",
      severity: "error",
      message: `PAYMENT_PROVIDER="${paymentProvider}" is set, but required credentials/webhook secret are missing.`,
    });
  } else if (!paymentProvider) {
    warnings.push({
      key: "PAYMENT_PROVIDER",
      severity: "warning",
      message:
        "PAYMENT_PROVIDER is unset; paid billing checkouts remain safely disabled.",
    });
  }

  return {
    environment: nodeEnv,
    valid: errors.length === 0,
    errors,
    warnings,
    subsystems: {
      database: dbOk,
      auth: authOk,
      encryption: encOk,
      redis: redisOk,
      whatsapp: waOk,
      payments: paymentOk,
    },
  };
}

/**
 * Throws a clear configuration error if critical production secrets or DB config are invalid.
 */
export function assertProductionEnvironment(): EnvValidationReport {
  const report = validateRuntimeEnvironment(process.env);
  if (!report.valid) {
    const details = report.errors
      .map((e) => `${e.key}: ${e.message}`)
      .join(" | ");
    throw new Error(`Environment validation failed: ${details}`);
  }
  return report;
}
