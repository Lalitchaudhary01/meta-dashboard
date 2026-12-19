import type { Prisma, WhatsAppConnectionStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getWhatsAppEnvStatus } from "@/server/integrations/whatsapp";
import type {
  WhatsAppAccountWithRuntime,
  WhatsAppRuntimeBadge,
} from "../types/whatsapp-account.types";

const ACCOUNT_INCLUDE = {
  phoneNumbers: { orderBy: { createdAt: "asc" as const } },
  credentials: {
    orderBy: { lastRotatedAt: "desc" as const },
    take: 1,
    select: { id: true, lastRotatedAt: true },
  },
  events: { orderBy: { createdAt: "desc" as const }, take: 15 },
} satisfies Prisma.WhatsAppAccountInclude;

export type AccountWithRelations = Prisma.WhatsAppAccountGetPayload<{
  include: typeof ACCOUNT_INCLUDE;
}>;

export function mapAccountToRuntimeStatus(
  status: WhatsAppConnectionStatus,
  hasCredentialOrEnv: boolean
): WhatsAppRuntimeBadge {
  if (status === "DISCONNECTED") return "DISCONNECTED";
  if (status === "REQUIRES_ATTENTION") return "ERROR";
  if (status === "CONNECTED" && hasCredentialOrEnv) return "CONNECTED";
  return "NOT_CONFIGURED";
}

export function mapPrismaAccountToDto(
  a: AccountWithRelations
): WhatsAppAccountWithRuntime {
  const phone = a.phoneNumbers[0];
  const envStatus = getWhatsAppEnvStatus();
  const hasEncryptedCredential = a.credentials.length > 0;
  const hasCredentialOrEnv =
    hasEncryptedCredential ||
    (envStatus.hasAccessToken && envStatus.apiVersionValid);

  const runtimeStatus = mapAccountToRuntimeStatus(a.status, hasCredentialOrEnv);

  return {
    id: a.id,
    businessName: a.businessName,
    portfolioId: a.businessPortfolioId,
    wabaId: a.wabaId,
    phoneNumber: phone?.displayPhoneNumber ?? "Not assigned",
    phoneNumberId: phone?.phoneNumberId ?? "Not set",
    displayName: phone?.verifiedName ?? a.businessName,
    qualityRating:
      a.qualityRating === "HIGH"
        ? "High (Green)"
        : a.qualityRating === "MEDIUM"
          ? "Medium (Yellow)"
          : "Unrated",
    accountStatus: a.status === "CONNECTED" ? "Active" : "Unverified",
    messagingLimit: a.messagingLimit,
    connectionStatus:
      a.status === "CONNECTED"
        ? "Connected"
        : a.status === "PENDING_SETUP"
          ? "Pending Setup"
          : a.status === "REQUIRES_ATTENTION"
            ? "Requires Attention"
            : a.status === "DISCONNECTED"
              ? "Disconnected"
              : "Not Connected",
    lastSynced: a.lastSyncedAt
      ? a.lastSyncedAt.toISOString().replace("T", " ").slice(0, 19)
      : "Never",
    templateSyncStatus: a.templateSyncStatus,
    webhookStatus: a.webhookStatus,
    apiHealth:
      runtimeStatus === "CONNECTED"
        ? hasEncryptedCredential
          ? "Encrypted token stored"
          : "Using environment fallback credentials"
        : runtimeStatus === "ERROR"
          ? a.templateSyncStatus
          : runtimeStatus === "DISCONNECTED"
            ? "Account disconnected"
            : "NOT_CONFIGURED — Add System User access token & env config",
    recentEvents: a.events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      description: ev.description,
      timestamp: ev.createdAt.toISOString().replace("T", " ").slice(0, 19),
    })),
    hasEncryptedCredential,
    runtimeStatus,
  };
}

export async function findWhatsAppAccountsInOrg(organizationId: string) {
  const rows = await prisma.whatsAppAccount.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: ACCOUNT_INCLUDE,
  });
  return rows.map(mapPrismaAccountToDto);
}

export async function findWhatsAppAccountByIdInOrg(
  organizationId: string,
  accountId: string
) {
  const row = await prisma.whatsAppAccount.findFirst({
    where: { id: accountId, organizationId },
    include: ACCOUNT_INCLUDE,
  });
  return row ? mapPrismaAccountToDto(row) : null;
}

export async function findWhatsAppAccountByWabaInOrg(
  organizationId: string,
  wabaId: string
) {
  return prisma.whatsAppAccount.findFirst({
    where: { organizationId, wabaId },
    select: { id: true, businessName: true, businessPortfolioId: true, wabaId: true },
  });
}

export async function findWhatsAppPhoneNumberByMetaId(phoneNumberId: string) {
  return prisma.whatsAppPhoneNumber.findFirst({
    where: { phoneNumberId },
    include: {
      whatsappAccount: {
        select: {
          id: true,
          organizationId: true,
          businessName: true,
          businessPortfolioId: true,
          wabaId: true,
        },
      },
    },
  });
}

export async function createWhatsAppAccountRecord(params: {
  organizationId: string;
  businessName: string;
  portfolioId: string;
  wabaId: string;
  phoneNumberId: string;
  normalizedPhone: string;
  displayName: string;
  encryptedAccessToken: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const initialStatus: WhatsAppConnectionStatus = params.encryptedAccessToken
      ? "PENDING_SETUP"
      : "NOT_CONNECTED";

    const created = await tx.whatsAppAccount.create({
      data: {
        organizationId: params.organizationId,
        businessName: params.businessName.trim(),
        businessPortfolioId: params.portfolioId.trim(),
        wabaId: params.wabaId.trim(),
        status: initialStatus,
        qualityRating: "UNRATED",
        messagingLimit: "Pending Meta Cloud API validation",
        templateSyncStatus: params.encryptedAccessToken
          ? "Token stored — validate with Meta Cloud API"
          : "NOT_CONFIGURED — Missing System User access token",
        webhookStatus: "Pending Meta webhook callback verification",
      },
    });

    await tx.whatsAppPhoneNumber.create({
      data: {
        whatsappAccountId: created.id,
        phoneNumberId: params.phoneNumberId.trim(),
        displayPhoneNumber: params.normalizedPhone,
        verifiedName: params.displayName.trim(),
        status: initialStatus,
      },
    });

    if (params.encryptedAccessToken) {
      await tx.whatsAppAccountCredential.create({
        data: {
          whatsappAccountId: created.id,
          encryptedAccessToken: params.encryptedAccessToken,
          tokenType: "SYSTEM_USER",
        },
      });
    }

    await tx.whatsAppAccountEvent.create({
      data: {
        whatsappAccountId: created.id,
        title: params.encryptedAccessToken
          ? "WhatsApp Cloud API credentials encrypted & stored"
          : "WhatsApp Business account registered (NOT_CONFIGURED)",
        description: `Registered WABA ${params.wabaId} (${params.normalizedPhone})`,
      },
    });

    return created;
  });
}
