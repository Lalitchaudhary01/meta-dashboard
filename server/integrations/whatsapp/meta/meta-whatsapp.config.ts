import { MetaWhatsAppError } from "./meta-whatsapp.errors";

export interface WhatsAppEnvironmentStatus {
  baseUrl: string;
  apiVersion: string;
  apiVersionValid: boolean;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  hasBusinessAccountId: boolean;
  hasPhoneNumberId: boolean;
  defaultCountryCode: string;
  webhookCallbackUrl: string;
  isConfigured: boolean;
  missingVariables: string[];
}

const GRAPH_VERSION_REGEX = /^v\d+\.\d+$/;
const DEFAULT_BASE_URL = "https://graph.facebook.com";
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export function isValidGraphApiVersion(version: string): boolean {
  return GRAPH_VERSION_REGEX.test(version.trim());
}

export function getWhatsAppEnvStatus(): WhatsAppEnvironmentStatus {
  const baseUrlRaw =
    process.env.WHATSAPP_API_BASE_URL?.trim() ||
    process.env.META_GRAPH_API_BASE_URL?.trim() ||
    DEFAULT_BASE_URL;
  const baseUrl = baseUrlRaw.replace(/\/+$/, "");

  const apiVersion =
    process.env.WHATSAPP_API_VERSION?.trim() ||
    process.env.META_GRAPH_API_VERSION?.trim() ||
    "";

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const appSecret =
    process.env.WHATSAPP_APP_SECRET?.trim() ||
    process.env.META_APP_SECRET?.trim() ||
    "";
  const verifyToken =
    process.env.WHATSAPP_VERIFY_TOKEN?.trim() ||
    process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() ||
    "";
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";

  const apiVersionValid = isValidGraphApiVersion(apiVersion);
  const missingVariables: string[] = [];

  if (!apiVersion) missingVariables.push("WHATSAPP_API_VERSION");
  if (!accessToken) missingVariables.push("WHATSAPP_ACCESS_TOKEN");
  if (!appSecret) missingVariables.push("WHATSAPP_APP_SECRET");
  if (!verifyToken) missingVariables.push("WHATSAPP_VERIFY_TOKEN");
  if (!wabaId) missingVariables.push("WHATSAPP_BUSINESS_ACCOUNT_ID");
  if (!phoneNumberId) missingVariables.push("WHATSAPP_PHONE_NUMBER_ID");

  const defaultCountryCodeRaw =
    process.env.WHATSAPP_DEFAULT_COUNTRY_CODE?.trim() || "91";
  const defaultCountryCode = defaultCountryCodeRaw.startsWith("+")
    ? defaultCountryCodeRaw
    : `+${defaultCountryCodeRaw}`;

  const webhookCallbackUrl =
    process.env.WHATSAPP_WEBHOOK_CALLBACK_URL?.trim() ||
    `${(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/api/webhooks/whatsapp`;

  return {
    baseUrl,
    apiVersion,
    apiVersionValid,
    hasAccessToken: Boolean(accessToken),
    hasAppSecret: Boolean(appSecret),
    hasVerifyToken: Boolean(verifyToken),
    hasBusinessAccountId: Boolean(wabaId),
    hasPhoneNumberId: Boolean(phoneNumberId),
    defaultCountryCode,
    webhookCallbackUrl,
    isConfigured:
      apiVersionValid &&
      Boolean(accessToken) &&
      Boolean(appSecret) &&
      Boolean(verifyToken) &&
      Boolean(wabaId) &&
      Boolean(phoneNumberId),
    missingVariables,
  };
}

export function resolveGraphRuntimeConfig(override?: {
  accessToken?: string;
  apiVersion?: string;
  baseUrl?: string;
  timeoutMs?: number;
}): {
  baseUrl: string;
  apiVersion: string;
  accessToken: string;
  timeoutMs: number;
} {
  const status = getWhatsAppEnvStatus();
  const baseUrl = (override?.baseUrl?.trim() || status.baseUrl).replace(
    /\/+$/,
    ""
  );
  const apiVersion = override?.apiVersion?.trim() || status.apiVersion;

  if (!apiVersion) {
    throw new MetaWhatsAppError({
      message:
        "WHATSAPP_API_VERSION is missing (for example, v21.0). Configure environment variables before calling Meta Cloud API.",
      category: "NOT_CONFIGURED",
      statusCode: 503,
      retryable: false,
    });
  }

  if (!isValidGraphApiVersion(apiVersion)) {
    throw new MetaWhatsAppError({
      message: `Invalid WHATSAPP_API_VERSION "${apiVersion}". Expected format like v21.0.`,
      category: "INVALID_CONFIGURATION",
      statusCode: 400,
      retryable: false,
    });
  }

  try {
    const parsedUrl = new URL(baseUrl);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new MetaWhatsAppError({
      message: `Invalid WHATSAPP_API_BASE_URL "${baseUrl}".`,
      category: "INVALID_CONFIGURATION",
      statusCode: 400,
      retryable: false,
    });
  }

  const accessToken =
    override?.accessToken?.trim() ||
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() ||
    "";
  if (!accessToken) {
    throw new MetaWhatsAppError({
      message:
        "WhatsApp Cloud API access token is missing. Configure account credentials or WHATSAPP_ACCESS_TOKEN.",
      category: "NOT_CONFIGURED",
      statusCode: 503,
      retryable: false,
    });
  }

  return {
    baseUrl,
    apiVersion,
    accessToken,
    timeoutMs: override?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
  };
}

export function getWebhookVerifyToken(): string {
  return (
    process.env.WHATSAPP_VERIFY_TOKEN?.trim() ||
    process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() ||
    ""
  );
}

export function getWebhookAppSecret(): string {
  return (
    process.env.WHATSAPP_APP_SECRET?.trim() ||
    process.env.META_APP_SECRET?.trim() ||
    ""
  );
}

export interface ConfiguredTestAccountEnv {
  apiVersion: string;
  accessToken: string;
  wabaId: string;
  phoneNumberId: string;
  portfolioId: string;
  businessName: string;
}

export function getEnvFallbackAccountIds(): {
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
} | null {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  if (!accessToken || !wabaId || !phoneNumberId) {
    return null;
  }
  return { wabaId, phoneNumberId, accessToken };
}

export function getConfiguredTestAccountEnv(): ConfiguredTestAccountEnv {
  return {
    apiVersion:
      process.env.WHATSAPP_API_VERSION?.trim() ||
      process.env.META_GRAPH_API_VERSION?.trim() ||
      "",
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "",
    wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "",
    portfolioId:
      process.env.WHATSAPP_BUSINESS_PORTFOLIO_ID?.trim() ||
      process.env.META_BUSINESS_PORTFOLIO_ID?.trim() ||
      "1773343420468885",
    businessName:
      process.env.WHATSAPP_TEST_BUSINESS_NAME?.trim() ||
      "ArthoVista Meta Test",
  };
}
