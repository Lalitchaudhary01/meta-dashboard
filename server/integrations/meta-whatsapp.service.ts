import { decryptSecret, verifyHmacSha256Signature } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";

export interface MetaApiConfig {
  graphBaseUrl: string;
  apiVersion: string;
  appSecret: string;
  verifyToken: string;
}

export function getMetaApiConfig(): MetaApiConfig {
  return {
    graphBaseUrl: (
      process.env.META_GRAPH_API_BASE_URL ?? "https://graph.facebook.com"
    ).replace(/\/$/, ""),
    apiVersion: process.env.META_GRAPH_API_VERSION ?? "v21.0",
    appSecret: process.env.META_APP_SECRET ?? "",
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN ?? "",
  };
}

export interface MetaSendResult {
  configured: boolean;
  metaMessageId?: string;
  error?: string;
}

/**
 * Normalizes a dialing code + phone string into canonical E.164-like digits with leading "+".
 */
export function normalizePhoneE164(countryCode: string, phone: string): string {
  const codeDigits = countryCode.replace(/[^\d]/g, "");
  const phoneDigits = phone.replace(/[^\d]/g, "");
  if (!phoneDigits) return "";
  if (phone.trim().startsWith("+")) {
    return `+${phoneDigits}`;
  }
  return `+${codeDigits}${phoneDigits}`;
}

async function resolveAccountCredentials(
  organizationId: string,
  whatsappAccountId: string
): Promise<{ phoneNumberId: string; wabaId: string; accessToken: string } | null> {
  const account = await prisma.whatsAppAccount.findFirst({
    where: { id: whatsappAccountId, organizationId },
    include: {
      phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 },
      credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
    },
  });

  if (!account || account.status !== "CONNECTED") {
    return null;
  }

  const phone = account.phoneNumbers[0];
  const cred = account.credentials[0];
  if (!phone || !cred) return null;

  const accessToken = decryptSecret(cred.encryptedAccessToken);
  return {
    phoneNumberId: phone.phoneNumberId,
    wabaId: account.wabaId,
    accessToken,
  };
}

async function callMetaGraph(params: {
  path: string;
  accessToken: string;
  method?: "GET" | "POST";
  body?: Record<string, unknown>;
}): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const cfg = getMetaApiConfig();
  const url = `${cfg.graphBaseUrl}/${cfg.apiVersion}/${params.path.replace(/^\//, "")}`;

  const response = await fetch(url, {
    method: params.method ?? "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: params.body ? JSON.stringify(params.body) : undefined,
  });

  const json = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  return { ok: response.ok, status: response.status, json };
}

export async function sendWhatsAppTextMessage(params: {
  organizationId: string;
  whatsappAccountId: string;
  toNormalizedPhone: string;
  body: string;
  replyToMetaMessageId?: string;
}): Promise<MetaSendResult> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API account is not connected or lacks stored encrypted credentials.",
    };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: params.toNormalizedPhone.replace(/^\+/, ""),
    type: "text",
    text: { preview_url: false, body: params.body },
  };
  if (params.replyToMetaMessageId) {
    payload.context = { message_id: params.replyToMetaMessageId };
  }

  const res = await callMetaGraph({
    path: `${creds.phoneNumberId}/messages`,
    accessToken: creds.accessToken,
    body: payload,
  });

  if (!res.ok) {
    const errObj = res.json.error as { message?: string } | undefined;
    return {
      configured: true,
      error: errObj?.message ?? `Meta Graph API returned HTTP ${res.status}.`,
    };
  }

  const messages = res.json.messages as Array<{ id?: string }> | undefined;
  return {
    configured: true,
    metaMessageId: messages?.[0]?.id,
  };
}

export async function sendWhatsAppTemplateMessage(params: {
  organizationId: string;
  whatsappAccountId: string;
  toNormalizedPhone: string;
  templateName: string;
  languageCode: string;
  bodyParameters?: string[];
}): Promise<MetaSendResult> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API account is not connected or lacks stored encrypted credentials.",
    };
  }

  const components =
    params.bodyParameters && params.bodyParameters.length > 0
      ? [
          {
            type: "body",
            parameters: params.bodyParameters.map((text) => ({
              type: "text",
              text,
            })),
          },
        ]
      : [];

  const res = await callMetaGraph({
    path: `${creds.phoneNumberId}/messages`,
    accessToken: creds.accessToken,
    body: {
      messaging_product: "whatsapp",
      to: params.toNormalizedPhone.replace(/^\+/, ""),
      type: "template",
      template: {
        name: params.templateName,
        language: { code: params.languageCode },
        components,
      },
    },
  });

  if (!res.ok) {
    const errObj = res.json.error as { message?: string } | undefined;
    return {
      configured: true,
      error: errObj?.message ?? `Meta Graph API returned HTTP ${res.status}.`,
    };
  }

  const messages = res.json.messages as Array<{ id?: string }> | undefined;
  return {
    configured: true,
    metaMessageId: messages?.[0]?.id,
  };
}

export async function sendWhatsAppMediaMessage(params: {
  organizationId: string;
  whatsappAccountId: string;
  toNormalizedPhone: string;
  mediaType: "image" | "video" | "audio" | "document";
  mediaUrl: string;
  caption?: string;
  filename?: string;
}): Promise<MetaSendResult> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API account is not connected or lacks stored encrypted credentials.",
    };
  }

  const mediaObject: Record<string, string> = { link: params.mediaUrl };
  if (params.caption && params.mediaType !== "audio") {
    mediaObject.caption = params.caption;
  }
  if (params.filename && params.mediaType === "document") {
    mediaObject.filename = params.filename;
  }

  const res = await callMetaGraph({
    path: `${creds.phoneNumberId}/messages`,
    accessToken: creds.accessToken,
    body: {
      messaging_product: "whatsapp",
      to: params.toNormalizedPhone.replace(/^\+/, ""),
      type: params.mediaType,
      [params.mediaType]: mediaObject,
    },
  });

  if (!res.ok) {
    const errObj = res.json.error as { message?: string } | undefined;
    return {
      configured: true,
      error: errObj?.message ?? `Meta Graph API returned HTTP ${res.status}.`,
    };
  }

  const messages = res.json.messages as Array<{ id?: string }> | undefined;
  return {
    configured: true,
    metaMessageId: messages?.[0]?.id,
  };
}

export async function syncMetaTemplatesForAccount(
  organizationId: string,
  whatsappAccountId: string
): Promise<{ ok: boolean; syncedCount: number; error?: string }> {
  const creds = await resolveAccountCredentials(
    organizationId,
    whatsappAccountId
  );
  if (!creds) {
    return {
      ok: false,
      syncedCount: 0,
      error: "WhatsApp Cloud API account credentials are not configured.",
    };
  }

  const res = await callMetaGraph({
    path: `${creds.wabaId}/message_templates?limit=100`,
    accessToken: creds.accessToken,
    method: "GET",
  });

  if (!res.ok) {
    const errObj = res.json.error as { message?: string } | undefined;
    const error = errObj?.message ?? `Meta Graph HTTP ${res.status}`;
    await prisma.templateSyncLog.create({
      data: {
        whatsappAccountId,
        syncedCount: 0,
        status: "FAILED",
        errorMessage: error,
      },
    });
    return { ok: false, syncedCount: 0, error };
  }

  const items = (res.json.data ?? []) as Array<{
    id: string;
    name: string;
    category: string;
    language: string;
    status: string;
  }>;

  await prisma.templateSyncLog.create({
    data: {
      whatsappAccountId,
      syncedCount: items.length,
      status: "SUCCESS",
    },
  });

  return { ok: true, syncedCount: items.length };
}

export function verifyMetaWebhookChallenge(params: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
}): string | null {
  const cfg = getMetaApiConfig();
  if (
    params.mode === "subscribe" &&
    cfg.verifyToken &&
    params.token === cfg.verifyToken &&
    params.challenge
  ) {
    return params.challenge;
  }
  return null;
}

export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null
): boolean {
  const cfg = getMetaApiConfig();
  return verifyHmacSha256Signature(rawBody, signatureHeader, cfg.appSecret);
}

