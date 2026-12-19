import {
  AuthorizationError,
  recordActivityLog,
  type AuthSessionContext,
} from "@/lib/auth";
import { encryptSecret } from "@/lib/auth/encryption";
import { hasPermission, isAdminRoleName } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  getConfiguredTestAccountEnv,
  getWhatsAppEnvStatus,
  MetaWhatsAppClient,
  normalizePhoneE164,
  validateAndSyncMetaAccount,
} from "@/server/integrations/whatsapp";
import { redactWhatsAppSecrets } from "@/server/integrations/whatsapp/services/whatsapp-test.service";
import { isRedisConfigured } from "@/server/queue";
import { assertCanCreateWhatsAppAccount } from "@/features/billing/services/usage-enforcement.service";
import {
  createWhatsAppAccountRecord,
  findWhatsAppAccountByIdInOrg,
  findWhatsAppAccountByWabaInOrg,
  findWhatsAppAccountsInOrg,
  findWhatsAppPhoneNumberByMetaId,
} from "../repositories/whatsapp-account.repository";
import type {
  CreateWhatsAppAccountInput,
  UpdateWhatsAppAccountInput,
} from "../schemas/whatsapp-account.schema";
import type {
  ConnectTestAccountResult,
  WhatsAppAccountsListResponse,
} from "../types/whatsapp-account.types";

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

export interface CreateWhatsAppAccountDeps {
  findByWabaInOrg: typeof findWhatsAppAccountByWabaInOrg;
  assertQuota: typeof assertCanCreateWhatsAppAccount;
  encrypt: typeof encryptSecret;
  createRecord: typeof createWhatsAppAccountRecord;
  recordAudit: typeof recordActivityLog;
  validateAndSync: typeof validateAndSyncMetaAccount;
}

const defaultCreateAccountDeps: CreateWhatsAppAccountDeps = {
  findByWabaInOrg: findWhatsAppAccountByWabaInOrg,
  assertQuota: assertCanCreateWhatsAppAccount,
  encrypt: encryptSecret,
  createRecord: createWhatsAppAccountRecord,
  recordAudit: recordActivityLog,
  validateAndSync: validateAndSyncMetaAccount,
};

export async function createWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  parsed: CreateWhatsAppAccountInput,
  depsOverrides?: Partial<CreateWhatsAppAccountDeps>
) {
  const deps: CreateWhatsAppAccountDeps = {
    ...defaultCreateAccountDeps,
    ...depsOverrides,
  };
  const duplicate = await deps.findByWabaInOrg(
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
  const encryptedToken = rawToken ? deps.encrypt(rawToken) : null;

  await deps.assertQuota(ctx.organizationId);

  const created = await deps.createRecord({
    organizationId: ctx.organizationId,
    businessName: parsed.businessName,
    portfolioId: parsed.portfolioId,
    wabaId: parsed.wabaId,
    phoneNumberId: parsed.phoneNumberId,
    normalizedPhone: normalized,
    displayName: parsed.displayName,
    encryptedAccessToken: encryptedToken,
  });

  await deps.recordAudit(ctx, {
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
    const validation = await deps.validateAndSync({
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

export interface UpdateWhatsAppAccountDeps {
  findExisting: (
    accountId: string,
    organizationId: string
  ) => Promise<{
    id: string;
    businessName: string;
    status: "CONNECTED" | "DISCONNECTED" | "NOT_CONNECTED" | "PENDING_SETUP" | "REQUIRES_ATTENTION";
    phoneNumbers: Array<{ id: string }>;
  } | null>;
  encrypt: typeof encryptSecret;
  persistUpdate: (params: {
    accountId: string;
    businessName: string;
    status: "CONNECTED" | "DISCONNECTED" | "NOT_CONNECTED" | "PENDING_SETUP" | "REQUIRES_ATTENTION";
    phoneNumberRecordId?: string;
    parsed: UpdateWhatsAppAccountInput;
    encryptedToken: string | null;
    actorEmail: string;
  }) => Promise<void>;
  recordAudit: typeof recordActivityLog;
}

const defaultUpdateAccountDeps: UpdateWhatsAppAccountDeps = {
  findExisting: (accountId, organizationId) =>
    prisma.whatsAppAccount.findFirst({
      where: { id: accountId, organizationId },
      include: { phoneNumbers: { orderBy: { createdAt: "asc" }, take: 1 } },
    }),
  encrypt: encryptSecret,
  persistUpdate: async ({
    accountId,
    businessName,
    status,
    phoneNumberRecordId,
    parsed,
    encryptedToken,
    actorEmail,
  }) => {
    await prisma.$transaction(async (tx) => {
      await tx.whatsAppAccount.update({
        where: { id: accountId },
        data: {
          businessName,
          status,
          ...(parsed.status === "DISCONNECTED"
            ? { webhookStatus: "Disconnected in ConnectFlow" }
            : {}),
        },
      });

      if (phoneNumberRecordId) {
        await tx.whatsAppPhoneNumber.update({
          where: { id: phoneNumberRecordId },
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
            whatsappAccountId: accountId,
            encryptedAccessToken: encryptedToken,
            tokenType: "SYSTEM_USER",
          },
        });
      }

      await tx.whatsAppAccountEvent.create({
        data: {
          whatsappAccountId: accountId,
          title:
            parsed.status === "DISCONNECTED"
              ? "Account disconnected"
              : encryptedToken
                ? "Access token rotated & encrypted"
                : "Account configuration updated",
          description: `Updated by ${actorEmail}`,
        },
      });
    });
  },
  recordAudit: recordActivityLog,
};

export async function updateWhatsAppAccountForSession(
  ctx: AuthSessionContext,
  parsed: UpdateWhatsAppAccountInput,
  depsOverrides?: Partial<UpdateWhatsAppAccountDeps>
) {
  const deps: UpdateWhatsAppAccountDeps = {
    ...defaultUpdateAccountDeps,
    ...depsOverrides,
  };
  const existing = await deps.findExisting(parsed.id, ctx.organizationId);
  if (!existing) {
    throw new Error("WhatsApp Business Account not found in this organization.");
  }

  const rawToken = parsed.accessToken?.trim() || "";
  const encryptedToken = rawToken ? deps.encrypt(rawToken) : null;

  await deps.persistUpdate({
    accountId: existing.id,
    businessName: parsed.businessName ?? existing.businessName,
    status: parsed.status ?? existing.status,
    phoneNumberRecordId: existing.phoneNumbers[0]?.id,
    parsed,
    encryptedToken,
    actorEmail: ctx.userEmail,
  });

  await deps.recordAudit(ctx, {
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

export interface ConnectConfiguredTestAccountDeps {
  getEnvStatus: typeof getWhatsAppEnvStatus;
  getTestAccountEnv: typeof getConfiguredTestAccountEnv;
  findByWabaInOrg: typeof findWhatsAppAccountByWabaInOrg;
  findByPhoneNumberId: typeof findWhatsAppPhoneNumberByMetaId;
  createMetaClient: (config: {
    accessToken: string;
    apiVersion: string;
  }) => Pick<
    MetaWhatsAppClient,
    "getPhoneNumberInfo" | "getBusinessAccountInfo"
  >;
  encrypt: typeof encryptSecret;
  assertQuota: typeof assertCanCreateWhatsAppAccount;
  createRecord: typeof createWhatsAppAccountRecord;
  validateAndSync: typeof validateAndSyncMetaAccount;
  recordAudit: typeof recordActivityLog;
}

const defaultConnectTestDeps: ConnectConfiguredTestAccountDeps = {
  getEnvStatus: getWhatsAppEnvStatus,
  getTestAccountEnv: getConfiguredTestAccountEnv,
  findByWabaInOrg: findWhatsAppAccountByWabaInOrg,
  findByPhoneNumberId: findWhatsAppPhoneNumberByMetaId,
  createMetaClient: (cfg) =>
    new MetaWhatsAppClient({
      accessToken: cfg.accessToken,
      apiVersion: cfg.apiVersion,
    }),
  encrypt: encryptSecret,
  assertQuota: assertCanCreateWhatsAppAccount,
  createRecord: createWhatsAppAccountRecord,
  validateAndSync: validateAndSyncMetaAccount,
  recordAudit: recordActivityLog,
};

function normalizeDisplayPhoneToE164(raw?: string): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length >= 8) {
    return `+${digits}`;
  }
  return "+15550000000";
}

export async function connectConfiguredTestAccountForSession(
  ctx: Pick<
    AuthSessionContext,
    | "userId"
    | "organizationId"
    | "roleNames"
    | "permissions"
    | "ipAddress"
    | "userAgent"
  >,
  depsOverrides?: Partial<ConnectConfiguredTestAccountDeps>
): Promise<ConnectTestAccountResult> {
  const isAdmin = ctx.roleNames.some((role) => isAdminRoleName(role));
  if (!isAdmin || !hasPermission(ctx.permissions, "whatsapp.manage")) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only workspace ADMIN users can connect the configured .env Meta test account."
    );
  }

  const deps: ConnectConfiguredTestAccountDeps = {
    ...defaultConnectTestDeps,
    ...depsOverrides,
  };

  const envStatus = deps.getEnvStatus();
  const testEnv = deps.getTestAccountEnv();

  const missing: string[] = [];
  if (!testEnv.apiVersion || !envStatus.apiVersionValid) {
    missing.push("WHATSAPP_API_VERSION");
  }
  if (!testEnv.accessToken) missing.push("WHATSAPP_ACCESS_TOKEN");
  if (!testEnv.wabaId) missing.push("WHATSAPP_BUSINESS_ACCOUNT_ID");
  if (!testEnv.phoneNumberId) missing.push("WHATSAPP_PHONE_NUMBER_ID");

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid WhatsApp .env test configuration: ${missing.join(", ")}.`
    );
  }

  const existingByPhone = await deps.findByPhoneNumberId(testEnv.phoneNumberId);
  if (
    existingByPhone &&
    existingByPhone.whatsappAccount.organizationId !== ctx.organizationId
  ) {
    throw new Error(
      `Meta Test Phone Number ID "${testEnv.phoneNumberId}" is already registered to another organization.`
    );
  }

  const existingByWaba = await deps.findByWabaInOrg(
    ctx.organizationId,
    testEnv.wabaId
  );

  const existingAccountId =
    existingByWaba?.id ??
    (existingByPhone?.whatsappAccount.organizationId === ctx.organizationId
      ? existingByPhone.whatsappAccount.id
      : null);

  if (existingAccountId) {
    const validation = await deps.validateAndSync({
      organizationId: ctx.organizationId,
      whatsappAccountId: existingAccountId,
      explicitAccessToken: testEnv.accessToken,
    });

    await deps.recordAudit(ctx as AuthSessionContext, {
      module: "WhatsApp Accounts",
      category: "Integrations",
      action: "UPDATED",
      entityType: "WhatsAppAccount",
      entityId: existingAccountId,
      affectedResource: testEnv.wabaId,
      description: `Re-verified existing Meta .env test account (${testEnv.phoneNumberId}): ${validation.status}`,
      status: validation.valid ? "SUCCESS" : "WARNING",
      isSecurityEvent: true,
    });

    return {
      id: existingAccountId,
      status: validation.status,
      businessName:
        existingByWaba?.businessName ??
        existingByPhone?.whatsappAccount.businessName ??
        testEnv.businessName,
      portfolioId:
        existingByWaba?.businessPortfolioId ??
        existingByPhone?.whatsappAccount.businessPortfolioId ??
        testEnv.portfolioId,
      wabaId: testEnv.wabaId,
      phoneNumberId: testEnv.phoneNumberId,
      displayPhoneNumber:
        validation.phoneInfo?.display_phone_number ??
        existingByPhone?.displayPhoneNumber ??
        "Pending Sync",
      alreadyRegistered: true,
      error: validation.error,
    };
  }

  // Validate against Meta Graph API first so expired/invalid tokens do not create orphan records.
  let phoneInfo: Awaited<ReturnType<MetaWhatsAppClient["getPhoneNumberInfo"]>>;
  let wabaInfo: Awaited<ReturnType<MetaWhatsAppClient["getBusinessAccountInfo"]>>;
  try {
    const client = deps.createMetaClient({
      accessToken: testEnv.accessToken,
      apiVersion: testEnv.apiVersion,
    });
    [phoneInfo, wabaInfo] = await Promise.all([
      client.getPhoneNumberInfo(testEnv.phoneNumberId),
      client.getBusinessAccountInfo(testEnv.wabaId),
    ]);
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : "Meta Cloud API validation failed.";
    throw new Error(
      `Meta Cloud API validation failed for test account: ${redactWhatsAppSecrets(
        rawMsg,
        [testEnv.accessToken]
      )}`
    );
  }

  await deps.assertQuota(ctx.organizationId);

  const encryptedToken = deps.encrypt(testEnv.accessToken);
  const normalizedPhone = normalizeDisplayPhoneToE164(
    phoneInfo.display_phone_number
  );
  const businessName = wabaInfo.name?.trim() || testEnv.businessName;
  const verifiedName =
    phoneInfo.verified_name?.trim() || businessName || "Meta Test Number";

  const created = await deps.createRecord({
    organizationId: ctx.organizationId,
    businessName,
    portfolioId: testEnv.portfolioId,
    wabaId: testEnv.wabaId,
    phoneNumberId: testEnv.phoneNumberId,
    normalizedPhone,
    displayName: verifiedName,
    encryptedAccessToken: encryptedToken,
  });

  const validation = await deps.validateAndSync({
    organizationId: ctx.organizationId,
    whatsappAccountId: created.id,
    explicitAccessToken: testEnv.accessToken,
  });

  await deps.recordAudit(ctx as AuthSessionContext, {
    module: "WhatsApp Accounts",
    category: "Integrations",
    action: "CREATED",
    entityType: "WhatsAppAccount",
    entityId: created.id,
    affectedResource: testEnv.wabaId,
    description: `Connected configured Meta .env test account (${testEnv.phoneNumberId})`,
    status: validation.valid ? "SUCCESS" : "WARNING",
    isSecurityEvent: true,
  });

  return {
    id: created.id,
    status: validation.status,
    businessName,
    portfolioId: testEnv.portfolioId,
    wabaId: testEnv.wabaId,
    phoneNumberId: testEnv.phoneNumberId,
    displayPhoneNumber: phoneInfo.display_phone_number ?? normalizedPhone,
    alreadyRegistered: false,
    error: validation.error,
  };
}
