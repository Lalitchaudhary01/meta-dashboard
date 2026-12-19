import { NextRequest, NextResponse } from "next/server";

import { getSessionContext, type AuthSessionContext } from "@/lib/auth";
import { logStructured, type LogLevel } from "@/lib/observability/logger";
import { hasPermission } from "@/lib/permissions";
import {
  checkRateLimitDistributed,
  type RateLimitResult,
} from "@/server/middleware/rate-limit";

const GRAPH_API_BASE_URL = "https://graph.facebook.com";
const GRAPH_API_VERSION_REGEX = /^v\d+\.\d+$/;
const PHONE_NUMBER_ID_REGEX = /^\d+$/;
const RECIPIENT_E164_DIGITS_REGEX = /^[1-9]\d{9,14}$/;
const TEMPLATE_NAME_REGEX = /^[a-z0-9_]+$/;
const LANGUAGE_CODE_REGEX = /^[a-z]{2}(_[A-Z]{2})?$/;
const DEFAULT_TEST_MESSAGE = "Hello! ArthoVista WhatsApp API test successful.";
const REQUEST_TIMEOUT_MS = 15_000;
const TEST_API_MAX_REQUESTS_PER_MIN = 10;
const TEST_API_WINDOW_MS = 60_000;

interface WhatsAppTestRequestBody {
  to?: unknown;
  message?: unknown;
  type?: unknown;
  templateName?: unknown;
  languageCode?: unknown;
}

export interface WhatsAppTestServiceDeps {
  getSessionContext: () => Promise<Pick<
    AuthSessionContext,
    "userId" | "organizationId" | "permissions" | "roleNames"
  > | null>;
  checkRateLimit: (
    key: string,
    maxRequests: number,
    windowMs: number
  ) => Promise<RateLimitResult>;
  fetch: typeof fetch;
  log: (
    level: LogLevel,
    event: string,
    meta?: Record<string, unknown>
  ) => void;
  getEnv: () => {
    apiVersion: string;
    accessToken: string;
    phoneNumberId: string;
  };
}

const defaultDeps: WhatsAppTestServiceDeps = {
  getSessionContext,
  checkRateLimit: checkRateLimitDistributed,
  fetch: (...args) => fetch(...args),
  log: logStructured,
  getEnv: () => ({
    apiVersion: process.env.WHATSAPP_API_VERSION?.trim() ?? "",
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "",
  }),
};

function normalizeRecipientNumber(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, "");
  return cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;
}

function maskPhone(digits: string): string {
  if (digits.length <= 4) return "****";
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

export function redactWhatsAppSecrets(
  input: string,
  knownSecrets: string[] = []
): string {
  let out = input
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
    .replace(/\bEAA[A-Za-z0-9]{15,}/g, "[REDACTED]")
    .replace(/(access_token=)[^&\s]+/gi, "$1[REDACTED]");

  for (const secret of knownSecrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 6) {
      out = out.split(trimmed).join("[REDACTED]");
    }
  }

  return out;
}

function getSafeErrorMessage(error: unknown, knownSecrets: string[]): string {
  if (error instanceof Error) {
    return redactWhatsAppSecrets(error.message, knownSecrets);
  }
  return "Unknown network error";
}

function sanitizeMetaResponse(
  raw: unknown,
  ok: boolean,
  knownSecrets: string[]
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return ok ? { ok: true } : { error: { message: "Unexpected Meta API response" } };
  }

  const record = raw as Record<string, unknown>;
  if (ok) {
    return {
      messaging_product:
        typeof record.messaging_product === "string"
          ? record.messaging_product
          : "whatsapp",
      contacts: Array.isArray(record.contacts) ? record.contacts : undefined,
      messages: Array.isArray(record.messages) ? record.messages : undefined,
    };
  }

  const errObj =
    record.error && typeof record.error === "object" && !Array.isArray(record.error)
      ? (record.error as Record<string, unknown>)
      : null;

  if (!errObj) {
    return {
      error: {
        message: "Meta WhatsApp Cloud API request failed.",
      },
    };
  }

  return {
    error: {
      message:
        typeof errObj.message === "string"
          ? redactWhatsAppSecrets(errObj.message, knownSecrets)
          : "Meta WhatsApp Cloud API request failed.",
      type: typeof errObj.type === "string" ? errObj.type : undefined,
      code: typeof errObj.code === "number" ? errObj.code : undefined,
      error_subcode:
        typeof errObj.error_subcode === "number"
          ? errObj.error_subcode
          : undefined,
      fbtrace_id:
        typeof errObj.fbtrace_id === "string" ? errObj.fbtrace_id : undefined,
    },
  };
}

export async function handleWhatsAppTestPost(
  request: NextRequest,
  depsOverrides?: Partial<WhatsAppTestServiceDeps>
): Promise<NextResponse> {
  const deps: WhatsAppTestServiceDeps = { ...defaultDeps, ...depsOverrides };

  const session = await deps.getSessionContext();
  if (!session) {
    deps.log("warn", "whatsapp.test.unauthenticated", {});
    return NextResponse.json(
      { error: "Authentication required. Please sign in to continue." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!hasPermission(session.permissions, "whatsapp.manage")) {
    deps.log("warn", "whatsapp.test.forbidden", {
      organizationId: session.organizationId,
      userId: session.userId,
    });
    return NextResponse.json(
      { error: "Insufficient permissions. WhatsApp management access is required." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rateLimit = await deps.checkRateLimit(
    `whatsapp:test:${session.organizationId}:${session.userId}`,
    TEST_API_MAX_REQUESTS_PER_MIN,
    TEST_API_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    deps.log("warn", "whatsapp.test.rate_limited", {
      organizationId: session.organizationId,
      userId: session.userId,
      retryAfterSeconds: rateLimit.retryAfterSeconds,
    });
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before sending another test message.",
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  const { apiVersion, accessToken, phoneNumberId } = deps.getEnv();

  const missingEnvVars: string[] = [];
  if (!apiVersion) missingEnvVars.push("WHATSAPP_API_VERSION");
  if (!accessToken) missingEnvVars.push("WHATSAPP_ACCESS_TOKEN");
  if (!phoneNumberId) missingEnvVars.push("WHATSAPP_PHONE_NUMBER_ID");

  if (missingEnvVars.length > 0) {
    deps.log("error", "whatsapp.test.missing_env", {
      missingEnvVars,
      organizationId: session.organizationId,
    });
    return NextResponse.json(
      {
        error: "Missing required WhatsApp Cloud API environment variables.",
        missing: missingEnvVars,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!GRAPH_API_VERSION_REGEX.test(apiVersion)) {
    return NextResponse.json(
      {
        error:
          "Invalid WHATSAPP_API_VERSION format. Expected format like v27.0.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!PHONE_NUMBER_ID_REGEX.test(phoneNumberId)) {
    return NextResponse.json(
      {
        error:
          "Invalid WHATSAPP_PHONE_NUMBER_ID format. Expected numeric Meta Phone Number ID.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: WhatsAppTestRequestBody;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    body = parsed as WhatsAppTestRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (typeof body.to !== "string" || !body.to.trim()) {
    return NextResponse.json(
      {
        error:
          "Recipient phone number (`to`) is required in international format (e.g. 918445646300).",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const normalizedTo = normalizeRecipientNumber(body.to);
  if (!RECIPIENT_E164_DIGITS_REGEX.test(normalizedTo)) {
    return NextResponse.json(
      {
        error:
          "Invalid recipient phone number. Provide 10-15 digits including country code without non-numeric characters (e.g. 918445646300).",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const messageType = body.type === "template" ? "template" : "text";
  if (
    body.type !== undefined &&
    body.type !== "text" &&
    body.type !== "template"
  ) {
    return NextResponse.json(
      { error: "`type` must be either `text` or `template` when provided." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let payload: Record<string, unknown>;
  if (messageType === "template") {
    const templateName =
      typeof body.templateName === "string" && body.templateName.trim()
        ? body.templateName.trim()
        : "hello_world";
    const languageCode =
      typeof body.languageCode === "string" && body.languageCode.trim()
        ? body.languageCode.trim()
        : "en_US";

    if (!TEMPLATE_NAME_REGEX.test(templateName)) {
      return NextResponse.json(
        { error: "`templateName` must contain lowercase letters, digits, or underscores." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (!LANGUAGE_CODE_REGEX.test(languageCode)) {
      return NextResponse.json(
        { error: "`languageCode` must be a valid locale code like en_US." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    payload = {
      messaging_product: "whatsapp",
      to: normalizedTo,
      type: "template",
      template: {
        name: templateName,
        language: { code: languageCode },
      },
    };
  } else {
    let messageText = DEFAULT_TEST_MESSAGE;
    if (body.message !== undefined) {
      if (typeof body.message !== "string" || !body.message.trim()) {
        return NextResponse.json(
          { error: "`message` must be a non-empty string when provided." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      messageText = body.message.trim();
    }

    if (messageText.length > 4096) {
      return NextResponse.json(
        { error: "`message` exceeds WhatsApp's 4096-character limit." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    payload = {
      messaging_product: "whatsapp",
      to: normalizedTo,
      type: "text",
      text: {
        body: messageText,
      },
    };
  }

  const endpoint = `${GRAPH_API_BASE_URL}/${apiVersion}/${phoneNumberId}/messages`;
  const knownSecrets = [
    accessToken,
    process.env.WHATSAPP_APP_SECRET?.trim() ?? "",
    process.env.META_APP_SECRET?.trim() ?? "",
  ].filter(Boolean);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const metaResponse = await deps.fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await metaResponse.text();
    let metaJson: unknown;
    try {
      metaJson = rawText ? JSON.parse(rawText) : {};
    } catch {
      metaJson = {
        error: {
          message: redactWhatsAppSecrets(rawText.slice(0, 300), knownSecrets),
        },
      };
    }

    const sanitizedResponse = sanitizeMetaResponse(
      metaJson,
      metaResponse.ok,
      knownSecrets
    );

    const logMeta: Record<string, unknown> = {
      status: metaResponse.status,
      apiVersion,
      phoneNumberId,
      to: maskPhone(normalizedTo),
      type: messageType,
      organizationId: session.organizationId,
      userId: session.userId,
    };

    if (!metaResponse.ok) {
      const sanitizedErr =
        sanitizedResponse.error &&
        typeof sanitizedResponse.error === "object" &&
        !Array.isArray(sanitizedResponse.error)
          ? (sanitizedResponse.error as {
              code?: unknown;
              error_subcode?: unknown;
              message?: unknown;
              fbtrace_id?: unknown;
            })
          : null;

      if (sanitizedErr) {
        if (typeof sanitizedErr.code === "number") {
          logMeta.errorCode = sanitizedErr.code;
        }
        if (typeof sanitizedErr.error_subcode === "number") {
          logMeta.errorSubcode = sanitizedErr.error_subcode;
        }
        if (typeof sanitizedErr.message === "string") {
          logMeta.errorMessage = redactWhatsAppSecrets(sanitizedErr.message, [
            ...knownSecrets,
            normalizedTo,
            `+${normalizedTo}`,
          ]);
        }
        if (typeof sanitizedErr.fbtrace_id === "string") {
          logMeta.fbtraceId = sanitizedErr.fbtrace_id;
        }
      }
    }

    deps.log(metaResponse.ok ? "info" : "warn", "whatsapp.test.response", logMeta);

    return NextResponse.json(sanitizedResponse, {
      status: metaResponse.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    const safeMessage = getSafeErrorMessage(error, [
      ...knownSecrets,
      normalizedTo,
      `+${normalizedTo}`,
    ]);

    deps.log("error", "whatsapp.test.network_error", {
      apiVersion,
      phoneNumberId,
      to: maskPhone(normalizedTo),
      timeout: isTimeout,
      message: safeMessage,
      organizationId: session.organizationId,
      userId: session.userId,
    });

    return NextResponse.json(
      {
        error: isTimeout
          ? `Meta WhatsApp Cloud API request timed out after ${REQUEST_TIMEOUT_MS}ms.`
          : "Failed to communicate with Meta WhatsApp Cloud API.",
        details: safeMessage,
      },
      {
        status: isTimeout ? 504 : 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
