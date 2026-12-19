import { timingSafeEqual } from "node:crypto";

import { decryptSecret, verifyHmacSha256Signature } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import type { WhatsAppSendOutcome } from "../contracts/whatsapp-provider.contract";
import { MetaWhatsAppClient } from "../meta/meta-whatsapp.client";
import {
  getEnvFallbackAccountIds,
  getWebhookAppSecret,
  getWebhookVerifyToken,
  getWhatsAppEnvStatus,
} from "../meta/meta-whatsapp.config";
import { MetaWhatsAppError } from "../meta/meta-whatsapp.errors";
import {
  buildMetaTemplatePayload,
  mapMetaLanguageCode,
  mapMetaQualityToPrisma,
  mapMetaTemplateCategoryToPrisma,
  mapMetaTemplateStatusToPrisma,
} from "../meta/meta-whatsapp.mapper";
import type {
  MetaCreateTemplatePayload,
  MetaLocationPayload,
  MetaMediaType,
  MetaPhoneNumberInfo,
  MetaWabaAccountInfo,
} from "../meta/meta-whatsapp.types";

/**
 * Normalizes a dialing code + phone string into canonical E.164 digits with leading "+".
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

export function verifyMetaWebhookChallenge(params: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
}): string | null {
  const expectedToken = getWebhookVerifyToken();
  if (
    params.mode !== "subscribe" ||
    !expectedToken ||
    !params.token ||
    !params.challenge
  ) {
    return null;
  }

  const a = Buffer.from(params.token, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  return params.challenge;
}

export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null,
  explicitSecret?: string
): boolean {
  const secret = explicitSecret ?? getWebhookAppSecret();
  if (!secret) return false;
  return verifyHmacSha256Signature(rawBody, signatureHeader, secret);
}

export interface ResolveAccountCredentialsDeps {
  findAccountById: (
    organizationId: string,
    whatsappAccountId: string
  ) => Promise<{
    id: string;
    wabaId: string;
    status: string;
    phoneNumbers: Array<{ phoneNumberId: string }>;
    credentials: Array<{ encryptedAccessToken: string }>;
  } | null>;
  findPrimaryConnectedAccount: (organizationId: string) => Promise<{
    id: string;
    wabaId: string;
    status: string;
    phoneNumbers: Array<{ phoneNumberId: string }>;
    credentials: Array<{ encryptedAccessToken: string }>;
  } | null>;
  decryptSecret: (encrypted: string) => string;
  getEnvFallback: typeof getEnvFallbackAccountIds;
}

const defaultResolveCredentialsDeps: ResolveAccountCredentialsDeps = {
  findAccountById: (organizationId, whatsappAccountId) =>
    prisma.whatsAppAccount.findFirst({
      where: { id: whatsappAccountId, organizationId },
      include: {
        phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 },
        credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
      },
    }),
  findPrimaryConnectedAccount: (organizationId) =>
    prisma.whatsAppAccount.findFirst({
      where: { organizationId, status: "CONNECTED" },
      orderBy: { createdAt: "asc" },
      include: {
        phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 },
        credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
      },
    }),
  decryptSecret,
  getEnvFallback: getEnvFallbackAccountIds,
};

export async function resolveAccountCredentials(
  organizationId: string,
  whatsappAccountId?: string | null,
  depsOverrides?: Partial<ResolveAccountCredentialsDeps>
): Promise<{
  whatsappAccountId: string;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
  source: "account_credentials" | "env_fallback";
} | null> {
  const deps: ResolveAccountCredentialsDeps = {
    ...defaultResolveCredentialsDeps,
    ...depsOverrides,
  };

  const account = whatsappAccountId
    ? await deps.findAccountById(organizationId, whatsappAccountId)
    : await deps.findPrimaryConnectedAccount(organizationId);

  if (account) {
    if (account.status === "DISCONNECTED") {
      return null;
    }

    const phone = account.phoneNumbers[0];
    const cred = account.credentials[0];
    if (phone && cred) {
      return {
        whatsappAccountId: account.id,
        phoneNumberId: phone.phoneNumberId,
        wabaId: account.wabaId,
        accessToken: deps.decryptSecret(cred.encryptedAccessToken),
        source: "account_credentials",
      };
    }

    // Fallback to environment credentials only for a matching or dev account
    const envFallback = deps.getEnvFallback();
    if (
      envFallback &&
      (!phone || phone.phoneNumberId === envFallback.phoneNumberId)
    ) {
      return {
        whatsappAccountId: account.id,
        phoneNumberId: phone?.phoneNumberId ?? envFallback.phoneNumberId,
        wabaId: account.wabaId || envFallback.wabaId,
        accessToken: envFallback.accessToken,
        source: "env_fallback",
      };
    }
  }

  return null;
}

function formatErrorOutcome(err: unknown): WhatsAppSendOutcome {
  if (err instanceof MetaWhatsAppError) {
    return {
      configured:
        err.category !== "NOT_CONFIGURED" &&
        err.category !== "INVALID_CONFIGURATION",
      error: err.message,
      errorCode: err.metaCode ? String(err.metaCode) : err.category,
      retryable: err.retryable,
    };
  }
  return {
    configured: true,
    error:
      err instanceof Error ? err.message : "Meta Cloud API delivery error.",
    retryable: true,
  };
}

export async function sendWhatsAppTextMessage(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  toNormalizedPhone: string;
  body: string;
  replyToMetaMessageId?: string;
}): Promise<WhatsAppSendOutcome> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API credentials are not configured for this workspace.",
      errorCode: "NOT_CONFIGURED",
      retryable: false,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const res = await client.sendTextMessage({
      phoneNumberId: creds.phoneNumberId,
      toNormalizedPhone: params.toNormalizedPhone,
      body: params.body,
      replyToMetaMessageId: params.replyToMetaMessageId,
    });
    return {
      configured: true,
      metaMessageId: res.messages?.[0]?.id,
    };
  } catch (err) {
    return formatErrorOutcome(err);
  }
}

export async function sendWhatsAppTemplateMessage(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  toNormalizedPhone: string;
  templateName: string;
  languageCode: string;
  bodyParameters?: string[];
}): Promise<WhatsAppSendOutcome> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API credentials are not configured for this workspace.",
      errorCode: "NOT_CONFIGURED",
      retryable: false,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const res = await client.sendTemplateMessage({
      phoneNumberId: creds.phoneNumberId,
      toNormalizedPhone: params.toNormalizedPhone,
      templateName: params.templateName,
      languageCode: params.languageCode,
      bodyParameters: params.bodyParameters,
    });
    return {
      configured: true,
      metaMessageId: res.messages?.[0]?.id,
    };
  } catch (err) {
    return formatErrorOutcome(err);
  }
}

export async function sendWhatsAppMediaMessage(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  toNormalizedPhone: string;
  mediaType: MetaMediaType;
  mediaUrl?: string;
  mediaId?: string;
  caption?: string;
  filename?: string;
  replyToMetaMessageId?: string;
}): Promise<WhatsAppSendOutcome> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API credentials are not configured for this workspace.",
      errorCode: "NOT_CONFIGURED",
      retryable: false,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const res = await client.sendMediaMessage({
      phoneNumberId: creds.phoneNumberId,
      toNormalizedPhone: params.toNormalizedPhone,
      mediaType: params.mediaType,
      mediaUrl: params.mediaUrl,
      mediaId: params.mediaId,
      caption: params.caption,
      filename: params.filename,
      replyToMetaMessageId: params.replyToMetaMessageId,
    });
    return {
      configured: true,
      metaMessageId: res.messages?.[0]?.id,
    };
  } catch (err) {
    return formatErrorOutcome(err);
  }
}

export async function sendWhatsAppLocationMessage(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  toNormalizedPhone: string;
  location: MetaLocationPayload;
  replyToMetaMessageId?: string;
}): Promise<WhatsAppSendOutcome> {
  const creds = await resolveAccountCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds) {
    return {
      configured: false,
      error:
        "WhatsApp Cloud API credentials are not configured for this workspace.",
      errorCode: "NOT_CONFIGURED",
      retryable: false,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const res = await client.sendLocationMessage({
      phoneNumberId: creds.phoneNumberId,
      toNormalizedPhone: params.toNormalizedPhone,
      location: params.location,
      replyToMetaMessageId: params.replyToMetaMessageId,
    });
    return {
      configured: true,
      metaMessageId: res.messages?.[0]?.id,
    };
  } catch (err) {
    return formatErrorOutcome(err);
  }
}

export async function validateAndSyncMetaAccount(params: {
  organizationId: string;
  whatsappAccountId: string;
  explicitAccessToken?: string;
}): Promise<{
  configured: boolean;
  valid: boolean;
  status: "CONNECTED" | "NOT_CONFIGURED" | "ERROR";
  phoneInfo?: MetaPhoneNumberInfo;
  wabaInfo?: MetaWabaAccountInfo;
  error?: string;
}> {
  const account = await prisma.whatsAppAccount.findFirst({
    where: {
      id: params.whatsappAccountId,
      organizationId: params.organizationId,
    },
    include: {
      phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 },
      credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
    },
  });

  if (!account) {
    throw new Error("WhatsApp Business Account not found.");
  }

  const phone = account.phoneNumbers[0];
  const envFallback = getEnvFallbackAccountIds();
  const accessToken =
    params.explicitAccessToken?.trim() ||
    (account.credentials[0]
      ? decryptSecret(account.credentials[0].encryptedAccessToken)
      : envFallback?.accessToken ?? "");

  const envStatus = getWhatsAppEnvStatus();
  if (!accessToken || !envStatus.apiVersionValid || !phone?.phoneNumberId) {
    const reason = !envStatus.apiVersionValid
      ? "WHATSAPP_API_VERSION is not configured (expected format like v21.0)."
      : !accessToken
        ? "Missing Meta System User Access Token (configure account credential or WHATSAPP_ACCESS_TOKEN)."
        : "Missing Meta Phone Number ID.";

    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: "NOT_CONNECTED",
        templateSyncStatus: reason,
      },
    });
    await prisma.whatsAppAccountEvent.create({
      data: {
        whatsappAccountId: account.id,
        title: "Account validation: NOT_CONFIGURED",
        description: reason,
      },
    });

    return {
      configured: false,
      valid: false,
      status: "NOT_CONFIGURED",
      error: reason,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken });
    const [phoneInfo, wabaInfo] = await Promise.all([
      client.getPhoneNumberInfo(phone.phoneNumberId),
      client.getBusinessAccountInfo(account.wabaId),
    ]);

    const quality = mapMetaQualityToPrisma(phoneInfo.quality_rating);
    const now = new Date();

    await prisma.$transaction([
      prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: {
          status: "CONNECTED",
          qualityRating: quality,
          messagingLimit:
            phoneInfo.messaging_limit_tier ?? "Verified via Meta Cloud API",
          templateSyncStatus: "Connected to Meta Cloud API",
          webhookStatus: envStatus.hasVerifyToken
            ? "Webhook token configured"
            : "Awaiting webhook verification",
          lastSyncedAt: now,
        },
      }),
      prisma.whatsAppPhoneNumber.update({
        where: { id: phone.id },
        data: {
          displayPhoneNumber:
            phoneInfo.display_phone_number ?? phone.displayPhoneNumber,
          verifiedName: phoneInfo.verified_name ?? phone.verifiedName,
          qualityRating: quality,
          status: "CONNECTED",
        },
      }),
      prisma.whatsAppAccountEvent.create({
        data: {
          whatsappAccountId: account.id,
          title: "Meta Cloud API validation succeeded",
          description: `Verified ${phoneInfo.display_phone_number ?? phone.phoneNumberId} (${wabaInfo.name ?? account.wabaId})`,
        },
      }),
    ]);

    return {
      configured: true,
      valid: true,
      status: "CONNECTED",
      phoneInfo,
      wabaInfo,
    };
  } catch (err) {
    const outcome = formatErrorOutcome(err);
    const isConfigIssue = !outcome.configured;

    await prisma.$transaction([
      prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: {
          status: isConfigIssue ? "NOT_CONNECTED" : "REQUIRES_ATTENTION",
          templateSyncStatus: outcome.error ?? "Meta Cloud API check failed",
        },
      }),
      prisma.whatsAppAccountEvent.create({
        data: {
          whatsappAccountId: account.id,
          title: isConfigIssue
            ? "Validation: NOT_CONFIGURED"
            : "Validation failed",
          description: outcome.error ?? "Failed communicating with Meta Graph API",
        },
      }),
    ]);

    return {
      configured: outcome.configured,
      valid: false,
      status: isConfigIssue ? "NOT_CONFIGURED" : "ERROR",
      error: outcome.error,
    };
  }
}

export async function resolveWabaTemplateCredentials(
  organizationId: string,
  whatsappAccountId?: string | null
): Promise<{
  configured: boolean;
  wabaId?: string;
  whatsappAccountId?: string;
  accessToken?: string;
  error?: string;
}> {
  const envStatus = getWhatsAppEnvStatus();
  if (!envStatus.apiVersionValid) {
    return {
      configured: false,
      error:
        "WHATSAPP_API_VERSION is not configured (expected format like v21.0). Configure environment variables to connect Meta Cloud API.",
    };
  }

  const account = whatsappAccountId
    ? await prisma.whatsAppAccount.findFirst({
        where: { id: whatsappAccountId, organizationId },
        include: {
          credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
        },
      })
    : await prisma.whatsAppAccount.findFirst({
        where: {
          organizationId,
          status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
        },
        orderBy: [{ status: "asc" }, { createdAt: "asc" }],
        include: {
          credentials: { orderBy: { lastRotatedAt: "desc" }, take: 1 },
        },
      });

  const envFallback = getEnvFallbackAccountIds();
  const wabaId = account?.wabaId || envFallback?.wabaId || "";
  const encryptedToken = account?.credentials[0]?.encryptedAccessToken;
  const accessToken = encryptedToken
    ? decryptSecret(encryptedToken)
    : envFallback?.accessToken ?? "";

  if (!wabaId || !accessToken) {
    return {
      configured: false,
      error:
        "Meta WhatsApp Business Account (WABA ID and Access Token) is not configured. Connect an account under Channels or set WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN.",
    };
  }

  return {
    configured: true,
    wabaId,
    whatsappAccountId: account?.id,
    accessToken,
  };
}

export async function createMetaTemplateForAccount(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  payload: MetaCreateTemplatePayload;
}): Promise<{
  configured: boolean;
  ok: boolean;
  metaTemplateId?: string;
  status?: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED";
  error?: string;
  errorCode?: string;
}> {
  const creds = await resolveWabaTemplateCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds.configured || !creds.wabaId || !creds.accessToken) {
    return {
      configured: false,
      ok: false,
      error: creds.error ?? "WhatsApp Cloud API credentials are not configured.",
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const created = await client.createMessageTemplate(
      creds.wabaId,
      params.payload
    );

    return {
      configured: true,
      ok: true,
      metaTemplateId: created.id,
      status: mapMetaTemplateStatusToPrisma(created.status ?? "PENDING"),
    };
  } catch (err) {
    const outcome = formatErrorOutcome(err);
    return {
      configured: outcome.configured,
      ok: false,
      error: outcome.error ?? "Failed submitting template to Meta Cloud API.",
      errorCode: outcome.errorCode,
    };
  }
}

export async function deleteMetaTemplateForAccount(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  templateName: string;
  metaTemplateId?: string | null;
}): Promise<{
  configured: boolean;
  deletedOnProvider: boolean;
  error?: string;
}> {
  const creds = await resolveWabaTemplateCredentials(
    params.organizationId,
    params.whatsappAccountId
  );
  if (!creds.configured || !creds.wabaId || !creds.accessToken) {
    return {
      configured: false,
      deletedOnProvider: false,
      error: creds.error,
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    await client.deleteMessageTemplate(creds.wabaId, {
      name: params.templateName,
      hsmId: params.metaTemplateId ?? undefined,
    });
    return { configured: true, deletedOnProvider: true };
  } catch (err) {
    const outcome = formatErrorOutcome(err);
    return {
      configured: outcome.configured,
      deletedOnProvider: false,
      error: outcome.error,
    };
  }
}

export async function syncMetaTemplatesForAccount(
  organizationId: string,
  whatsappAccountId?: string | null,
  templateNameFilter?: string
): Promise<{
  configured: boolean;
  ok: boolean;
  syncedCount: number;
  updatedCount: number;
  error?: string;
}> {
  const creds = await resolveWabaTemplateCredentials(
    organizationId,
    whatsappAccountId
  );
  if (!creds.configured || !creds.wabaId || !creds.accessToken) {
    return {
      configured: false,
      ok: false,
      syncedCount: 0,
      updatedCount: 0,
      error:
        creds.error ??
        "WhatsApp Cloud API account credentials are not configured.",
    };
  }

  try {
    const client = new MetaWhatsAppClient({ accessToken: creds.accessToken });
    const res = await client.listMessageTemplates(creds.wabaId, templateNameFilter);
    const items = res.data ?? [];

    let updatedCount = 0;
    const localTemplates = await prisma.messageTemplate.findMany({
      where: {
        organizationId,
        ...(templateNameFilter ? { name: templateNameFilter } : {}),
      },
      select: { id: true, name: true, language: true, metaTemplateId: true },
    });

    for (const remote of items) {
      const mappedStatus = mapMetaTemplateStatusToPrisma(remote.status);
      const mappedCategory = mapMetaTemplateCategoryToPrisma(remote.category);
      const matched = localTemplates.find(
        (t) =>
          (t.metaTemplateId && t.metaTemplateId === remote.id) ||
          (t.name === remote.name &&
            mapMetaLanguageCode(t.language).toLowerCase() ===
              remote.language.toLowerCase())
      );

      if (matched) {
        await prisma.messageTemplate.update({
          where: { id: matched.id },
          data: {
            metaTemplateId: remote.id,
            status: mappedStatus,
            metaApprovalStatus: mappedStatus,
            category: mappedCategory,
            rejectionReason:
              mappedStatus === "REJECTED"
                ? remote.rejected_reason || "Rejected by Meta review"
                : null,
            ...(creds.whatsappAccountId
              ? { whatsappAccountId: creds.whatsappAccountId }
              : {}),
          },
        });
        updatedCount += 1;
      } else if (!templateNameFilter) {
        // Import Meta-hosted template if not yet tracked locally
        const bodyComp = remote.components?.find(
          (c) => String(c.type ?? "").toUpperCase() === "BODY"
        ) as { text?: string } | undefined;
        const headerComp = remote.components?.find(
          (c) => String(c.type ?? "").toUpperCase() === "HEADER"
        ) as { format?: string; text?: string } | undefined;
        const footerComp = remote.components?.find(
          (c) => String(c.type ?? "").toUpperCase() === "FOOTER"
        ) as { text?: string } | undefined;

        const bodyText = bodyComp?.text?.trim() || `[Meta Template: ${remote.name}]`;
        const headerFormat = String(headerComp?.format ?? "NONE").toUpperCase();
        const headerType =
          headerFormat === "TEXT" ||
          headerFormat === "IMAGE" ||
          headerFormat === "VIDEO" ||
          headerFormat === "DOCUMENT"
            ? headerFormat
            : "NONE";

        await prisma.messageTemplate.create({
          data: {
            organizationId,
            whatsappAccountId: creds.whatsappAccountId ?? null,
            metaTemplateId: remote.id,
            name: remote.name,
            category: mappedCategory,
            language: remote.language,
            headerType,
            headerContent: headerComp?.text ?? null,
            body: bodyText,
            footer: footerComp?.text ?? null,
            status: mappedStatus,
            metaApprovalStatus: mappedStatus,
            rejectionReason:
              mappedStatus === "REJECTED"
                ? remote.rejected_reason || "Rejected by Meta review"
                : null,
          },
        });
        updatedCount += 1;
      }
    }

    if (creds.whatsappAccountId) {
      await prisma.templateSyncLog.create({
        data: {
          whatsappAccountId: creds.whatsappAccountId,
          syncedCount: items.length,
          status: "SUCCESS",
        },
      });
    }

    return {
      configured: true,
      ok: true,
      syncedCount: items.length,
      updatedCount,
    };
  } catch (err) {
    const outcome = formatErrorOutcome(err);
    if (creds.whatsappAccountId) {
      await prisma.templateSyncLog.create({
        data: {
          whatsappAccountId: creds.whatsappAccountId,
          syncedCount: 0,
          status: "FAILED",
          errorMessage: outcome.error ?? "Template sync failed",
        },
      });
    }
    return {
      configured: outcome.configured,
      ok: false,
      syncedCount: 0,
      updatedCount: 0,
      error: outcome.error,
    };
  }
}

export { buildMetaTemplatePayload };
