import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { encryptSecret } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import {
  getWhatsAppEnvStatus,
  normalizePhoneE164,
  validateAndSyncMetaAccount,
} from "@/server/integrations/whatsapp";
import { isRedisConfigured } from "@/server/queue";
import { assertCanCreateWhatsAppAccount } from "@/features/billing/services/usage-enforcement.service";
import {
  createWhatsAppAccountRecord,
  findWhatsAppAccountByIdInOrg,
  findWhatsAppAccountByWabaInOrg,
  findWhatsAppAccountsInOrg,
} from "../repositories/whatsapp-account.repository";
import type {
  CreateWhatsAppAccountInput,
  UpdateWhatsAppAccountInput,
} from "../schemas/whatsapp-account.schema";
import type { WhatsAppAccountsListResponse } from "../types/whatsapp-account.types";

export async function getWhatsAppAccountsForSession(
  ctx: AuthSessionContext
): Promise<WhatsAppAccountsListResponse> {
  const accounts = await findWhatsAppAccountsInOrg(ctx.organizationId);
  const env = getWhatsAppEnvStatus();

  return {
    accounts,
    environment: {
      isConfigured: env.isConfigured,
      apiVersionConfigured: env.apiVersionValid,
      apiVersion: env.apiVersion || "Unset",
      hasAccessToken: env.hasAccessToken,
      hasAppSecret: env.hasAppSecret,
      hasVerifyToken: env.hasVerifyToken,
      redisConfigured: isRedisConfigured(),
      webhookCallbackUrl: env.webhookCallbackUrl,
      missingVariables: env.missingVariables,
    },
  };
}

export async function getWhatsAppAccountByIdForSession(
  ctx: AuthSessionContext,
  accountId: string
) {
  const account = await findWhatsAppAccountByIdInOrg(
    ctx.organizationId,
    accountId
  );
  if (!account) {
    throw new Error("WhatsApp Business Account not found in this organization.");
  }
  return account;
}

export async function createWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  parsed: CreateWhatsAppAccountInput
) {
  const duplicate = await findWhatsAppAccountByWabaInOrg(
    ctx.organizationId,
    parsed.wabaId.trim()
  );
  if (duplicate) {
    throw new Error(
      `WABA ID "${parsed.wabaId}" is already registered in this organization.`
    );
  }

  const normalized = normalizePhoneE164(parsed.countryCode, parsed.phoneNumber);
  if (normalized.length < 8) {
    throw new Error("Invalid business phone number.");
  }

  const rawToken = parsed.accessToken?.trim() || "";
  const encryptedToken = rawToken ? encryptSecret(rawToken) : null;

  await assertCanCreateWhatsAppAccount(ctx.organizationId);

  const created = await createWhatsAppAccountRecord({
    organizationId: ctx.organizationId,
    businessName: parsed.businessName,
    portfolioId: parsed.portfolioId,
    wabaId: parsed.wabaId,
    phoneNumberId: parsed.phoneNumberId,
    normalizedPhone: normalized,
    displayName: parsed.displayName,
    encryptedAccessToken: encryptedToken,
  });

  await recordActivityLog(ctx, {
    module: "WhatsApp Accounts",
    category: "Integrations",
    action: "CREATED",
    entityType: "WhatsAppAccount",
    entityId: created.id,
    affectedResource: parsed.wabaId,
    description: `Registered WhatsApp Business Account ${parsed.businessName}`,
    isSecurityEvent: true,
  });

  if (parsed.validateOnCreate) {
    const validation = await validateAndSyncMetaAccount({
      organizationId: ctx.organizationId,
      whatsappAccountId: created.id,
    });
    return {
      id: created.id,
      status: validation.status,
      error: validation.error,
    };
  }

  return { id: created.id, status: created.status };
}

export async function updateWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  parsed: UpdateWhatsAppAccountInput
) {
  const existing = await prisma.whatsAppAccount.findFirst({
    where: { id: parsed.id, organizationId: ctx.organizationId },
    include: { phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 } },
  });
  if (!existing) {
    throw new Error("WhatsApp Business Account not found in this organization.");
  }

  const rawToken = parsed.accessToken?.trim() || "";
  const encryptedToken = rawToken ? encryptSecret(rawToken) : null;

  await assertCanCreateWhatsAppAccount(ctx.organizationId);

  await prisma.$transaction(async (tx) => {
    await tx.whatsAppAccount.update({
      where: { id: existing.id },
      data: {
        businessName: parsed.businessName ?? existing.businessName,
        status: parsed.status ?? existing.status,
        ...(parsed.status === "DISCONNECTED"
          ? { webhookStatus: "Disconnected in ConnectFlow" }
          : {}),
      },
    });

    if (existing.phoneNumbers[0]) {
      await tx.whatsAppPhoneNumber.update({
        where: { id: existing.phoneNumbers[0].id },
        data: {
          ...(parsed.displayName ? { verifiedName: parsed.displayName } : {}),
          ...(parsed.displayPhoneNumber
            ? { displayPhoneNumber: parsed.displayPhoneNumber }
            : {}),
          ...(parsed.phoneNumberId
            ? { phoneNumberId: parsed.phoneNumberId }
            : {}),
          ...(parsed.status ? { status: parsed.status } : {}),
        },
      });
    }

    if (encryptedToken) {
      await tx.whatsAppAccountCredential.create({
        data: {
          whatsappAccountId: existing.id,
          encryptedAccessToken: encryptedToken,
          tokenType: "SYSTEM_USER",
        },
      });
    }

    await tx.whatsAppAccountEvent.create({
      data: {
        whatsappAccountId: existing.id,
        title:
          parsed.status === "DISCONNECTED"
            ? "Account disconnected"
            : encryptedToken
              ? "Access token rotated & encrypted"
              : "Account configuration updated",
        description: `Updated by ${ctx.userEmail}`,
      },
    });
  });

  await recordActivityLog(ctx, {
    module: "WhatsApp Accounts",
    category: "Integrations",
    action: "UPDATED",
    entityType: "WhatsAppAccount",
    entityId: existing.id,
    affectedResource: parsed.businessName ?? existing.businessName,
    description: `Updated WhatsApp Business Account configuration`,
    isSecurityEvent: Boolean(parsed.status || encryptedToken),
  });

  return { id: existing.id };
}

export async function deleteWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  accountId: string
) {
  const existing = await prisma.whatsAppAccount.findFirst({
    where: { id: accountId, organizationId: ctx.organizationId },
    select: { id: true, businessName: true, wabaId: true },
  });
  if (!existing) {
    throw new Error("WhatsApp Business Account not found in this organization.");
  }

  await prisma.whatsAppAccount.delete({ where: { id: existing.id } });

  await recordActivityLog(ctx, {
    module: "WhatsApp Accounts",
    category: "Integrations",
    action: "DELETED",
    entityType: "WhatsAppAccount",
    entityId: existing.id,
    affectedResource: existing.wabaId,
    description: `Removed WhatsApp account ${existing.businessName}`,
    isSecurityEvent: true,
  });

  return { deleted: true };
}

export async function validateWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  accountId: string
) {
  const validation = await validateAndSyncMetaAccount({
    organizationId: ctx.organizationId,
    whatsappAccountId: accountId,
  });

  await recordActivityLog(ctx, {
    module: "WhatsApp Accounts",
    category: "Integrations",
    action: "UPDATED",
    entityType: "WhatsAppAccount",
    entityId: accountId,
    description: `Meta API account validation: ${validation.status}`,
    status: validation.valid ? "SUCCESS" : "WARNING",
  });

  return validation;
}
