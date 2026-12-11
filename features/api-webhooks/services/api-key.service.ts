import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import {
  generateSecureToken,
  sha256Hex,
} from "@/lib/auth/encryption";
import {
  ALL_SERVER_PERMISSION_KEYS,
  hasPermission,
  isAdminRoleName,
} from "@/lib/permissions";
import {
  assertCanUseApi,
  currentBillingPeriodKey,
  getActiveSubscriptionAndEntitlement,
} from "@/features/billing/services/usage-enforcement.service";
import { prisma } from "@/lib/prisma";
import {
  API_KEY_PREFIX,
  CONNECTFLOW_API_SCOPES,
} from "../constants/webhook-events";
import {
  createApiKeyRecord,
  findApiKeyByHashedKey,
  findApiKeyByIdInOrg,
  findApiKeysByOrg,
  getApiKeyUsageBreakdown,
  getOrgApiRequestStats30d,
  revokeAndCloneRotatedApiKey,
  revokeApiKeyInOrg,
} from "../repositories/api-key.repository";
import {
  findWebhooksByOrg,
  getOrgWebhookDeliveryStats30d,
} from "../repositories/webhook.repository";
import type {
  ApiKeyHealthStatus,
  ApiKeySummaryDTO,
  ApiKeyUsageDTO,
  ApiUsageStatisticsDTO,
} from "../types/developers.types";

export function resolveApiKeyStatus(row: {
  revokedAt: Date | null;
  expiresAt: Date | null;
}): ApiKeyHealthStatus {
  if (row.revokedAt) return "REVOKED";
  if (row.expiresAt && row.expiresAt <= new Date()) return "EXPIRED";
  return "ACTIVE";
}

export function resolveApiKeyExpiryDate(
  exp: "30_days" | "90_days" | "1_year" | "never"
): Date | null {
  const now = Date.now();
  switch (exp) {
    case "30_days":
      return new Date(now + 30 * 24 * 60 * 60 * 1000);
    case "90_days":
      return new Date(now + 90 * 24 * 60 * 60 * 1000);
    case "1_year":
      return new Date(now + 365 * 24 * 60 * 60 * 1000);
    case "never":
      return null;
  }
}

export function formatMaskedApiKeyPrefix(rawKey: string): string {
  return `${rawKey.slice(0, 14)}••••${rawKey.slice(-4)}`;
}

function mapApiKeyToDto(row: {
  id: string;
  name: string;
  description: string | null;
  keyPrefix: string;
  permissions: string[];
  usageCount: number;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  createdBy: { name: string } | null;
}): ApiKeySummaryDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    keyPrefix: row.keyPrefix,
    permissions: row.permissions,
    createdBy: row.createdBy?.name ?? "System",
    usageCount: row.usageCount,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    status: resolveApiKeyStatus(row),
  };
}

export async function listApiKeysForSession(
  ctx: AuthSessionContext,
  filters?: { status?: "ALL" | "ACTIVE" | "REVOKED" | "EXPIRED"; search?: string }
): Promise<ApiKeySummaryDTO[]> {
  const rows = await findApiKeysByOrg({
    organizationId: ctx.organizationId,
    search: filters?.search,
  });

  const mapped = rows.map(mapApiKeyToDto);
  if (filters?.status && filters.status !== "ALL") {
    return mapped.filter((k) => k.status === filters.status);
  }
  return mapped;
}

export async function createApiKeyForSession(
  ctx: AuthSessionContext,
  input: {
    name: string;
    description?: string;
    expiration: "30_days" | "90_days" | "1_year" | "never";
    permissions: string[];
  }
): Promise<{
  key: ApiKeySummaryDTO;
  oneTimeToken: string;
}> {
  await assertCanUseApi(ctx.organizationId);

  const actorIsAdmin = ctx.roleNames.some(isAdminRoleName);
  if (!actorIsAdmin && hasPermission(input.permissions, "webhooks.manage") && !ctx.permissions.includes("integrations.webhooks.manage")) {
    throw new Error("Only users with webhook management rights can issue webhooks.manage API keys.");
  }

  const rawKey = generateSecureToken(API_KEY_PREFIX);
  const keyPrefix = formatMaskedApiKeyPrefix(rawKey);

  const created = await createApiKeyRecord({
    organizationId: ctx.organizationId,
    name: input.name,
    description: input.description?.trim() || null,
    keyPrefix,
    hashedKey: sha256Hex(rawKey),
    permissions: Array.from(new Set(input.permissions)),
    createdById: ctx.userId,
    expiresAt: resolveApiKeyExpiryDate(input.expiration),
  });

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "CREATED",
    entityType: "ApiKey",
    entityId: created.id,
    affectedResource: keyPrefix,
    description: `Generated API key "${created.name}" (${keyPrefix})`,
    isSecurityEvent: true,
  });

  return {
    key: mapApiKeyToDto(created),
    oneTimeToken: rawKey,
  };
}

export async function rotateApiKeyForSession(
  ctx: AuthSessionContext,
  input: {
    id: string;
    expiration?: "30_days" | "90_days" | "1_year" | "never";
  }
): Promise<{
  key: ApiKeySummaryDTO;
  oneTimeToken: string;
  revokedPreviousId: string;
}> {
  const existing = await findApiKeyByIdInOrg(ctx.organizationId, input.id);
  if (!existing) {
    throw new Error("API key not found in active workspace.");
  }
  if (existing.revokedAt) {
    throw new Error("Revoked API keys cannot be rotated. Create a new key instead.");
  }

  const rawKey = generateSecureToken(API_KEY_PREFIX);
  const newKeyPrefix = formatMaskedApiKeyPrefix(rawKey);
  const nextExpiry = input.expiration
    ? resolveApiKeyExpiryDate(input.expiration)
    : existing.expiresAt;

  const rotated = await revokeAndCloneRotatedApiKey({
    organizationId: ctx.organizationId,
    existingId: existing.id,
    newKeyPrefix,
    newHashedKey: sha256Hex(rawKey),
    actorUserId: ctx.userId,
    expiresAt: nextExpiry,
  });

  if (!rotated) {
    throw new Error("Failed to rotate API key.");
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "UPDATED",
    entityType: "ApiKey",
    entityId: rotated.created.id,
    affectedResource: newKeyPrefix,
    description: `Rotated API key "${existing.name}" (${existing.keyPrefix} -> ${newKeyPrefix})`,
    isSecurityEvent: true,
  });

  return {
    key: mapApiKeyToDto(rotated.created),
    oneTimeToken: rawKey,
    revokedPreviousId: existing.id,
  };
}

export async function revokeApiKeyForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ revoked: true; id: string }> {
  const revoked = await revokeApiKeyInOrg(ctx.organizationId, id);
  if (!revoked) {
    throw new Error("Active API key not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "DELETED",
    entityType: "ApiKey",
    entityId: id,
    description: "Revoked API key",
    isSecurityEvent: true,
  });

  return { revoked: true, id };
}

export async function getApiKeyUsageForSession(
  ctx: AuthSessionContext,
  keyId: string
): Promise<ApiKeyUsageDTO> {
  const key = await findApiKeyByIdInOrg(ctx.organizationId, keyId);
  if (!key) {
    throw new Error("API key not found in active workspace.");
  }

  const stats = await getApiKeyUsageBreakdown({
    organizationId: ctx.organizationId,
    keyId: key.id,
  });

  return {
    keyId: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    usageCount: key.usageCount,
    lastUsedAt: key.lastUsedAt ? key.lastUsedAt.toISOString() : null,
    last24hRequests: stats.last24hRequests,
    last30dRequests: stats.last30dRequests,
    errorCount30d: stats.errorCount30d,
    recentLogs: stats.recentLogs.map((l) => ({
      id: l.id,
      apiKeyId: l.apiKeyId,
      requestId: l.requestId,
      method: l.method,
      endpoint: l.endpoint,
      statusCode: l.statusCode,
      durationMs: l.durationMs,
      errorDetails: l.errorDetails,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function getApiUsageStatisticsForSession(
  ctx: AuthSessionContext
): Promise<ApiUsageStatisticsDTO> {
  const [keys, webhooks, apiStats, webhookStats, sub, counter] = await Promise.all([
    findApiKeysByOrg({ organizationId: ctx.organizationId }),
    findWebhooksByOrg({ organizationId: ctx.organizationId }),
    getOrgApiRequestStats30d(ctx.organizationId),
    getOrgWebhookDeliveryStats30d(ctx.organizationId),
    getActiveSubscriptionAndEntitlement(ctx.organizationId),
    prisma.monthlyUsageCounter.findUnique({
      where: {
        organizationId_periodKey_metric: {
          organizationId: ctx.organizationId,
          periodKey: currentBillingPeriodKey(),
          metric: "API_REQUESTS",
        },
      },
      select: { count: true },
    }),
  ]);

  let activeKeys = 0;
  let revokedKeys = 0;
  let expiredKeys = 0;
  for (const k of keys) {
    const status = resolveApiKeyStatus(k);
    if (status === "ACTIVE") activeKeys += 1;
    else if (status === "REVOKED") revokedKeys += 1;
    else expiredKeys += 1;
  }

  return {
    totalKeys: keys.length,
    activeKeys,
    revokedKeys,
    expiredKeys,
    totalRequests30d: apiStats.totalRequests30d,
    successfulRequests30d: apiStats.successfulRequests30d,
    failedRequests30d: apiStats.failedRequests30d,
    averageLatencyMs: apiStats.averageLatencyMs,
    webhookEndpointsTotal: webhooks.length,
    webhookEndpointsEnabled: webhooks.filter(
      (w: { status: string }) => w.status === "ENABLED"
    ).length,
    webhookDeliveries30d: webhookStats.webhookDeliveries30d,
    webhookDeliverySuccessRate: webhookStats.webhookDeliverySuccessRate,
    deadLetterDeliveries: webhookStats.deadLetterDeliveries,
    monthlyQuotaLimit: sub.plan.monthlyApiLimit,
    monthlyQuotaUsed: counter?.count ?? 0,
  };
}

export interface VerifiedApiKeyAuthContext {
  apiKeyId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  keyPrefix: string;
  scopes: string[];
  syntheticSessionPermissions: string[];
}

export function buildSystemActorPermissionsForApiKey(
  scopes: readonly string[]
): string[] {
  const mapped = new Set<string>();
  if (scopes.includes("contacts.read")) {
    mapped.add("contacts.view");
    mapped.add("groups.view");
  }
  if (scopes.includes("contacts.write")) {
    mapped.add("contacts.view");
    mapped.add("contacts.create");
    mapped.add("contacts.edit");
    mapped.add("contacts.delete");
  }
  if (scopes.includes("templates.read")) {
    mapped.add("templates.view");
  }
  if (scopes.includes("conversations.read")) {
    mapped.add("inbox.conversations.view");
  }
  if (scopes.includes("messages.send")) {
    mapped.add("inbox.messages.send");
    mapped.add("inbox.conversations.view");
    mapped.add("templates.view");
  }
  if (scopes.includes("campaigns.read")) {
    mapped.add("campaigns.view");
  }
  if (scopes.includes("reports.read")) {
    mapped.add("analytics.view");
    mapped.add("reports.analytics.view");
  }
  if (scopes.includes("webhooks.manage")) {
    mapped.add("integrations.webhooks.manage");
  }
  return Array.from(mapped).filter((p) => ALL_SERVER_PERMISSION_KEYS.includes(p));
}

export async function authenticateBearerApiKey(
  bearerToken: string
): Promise<
  | {
      ok: true;
      context: VerifiedApiKeyAuthContext;
    }
  | {
      ok: false;
      status: 401 | 403;
      code: string;
      message: string;
    }
> {
  const trimmed = bearerToken.trim();
  if (!trimmed.startsWith(`${API_KEY_PREFIX}_`) || trimmed.length < 24) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_API_KEY",
      message: "Malformed or missing Bearer API key.",
    };
  }

  const record = await findApiKeyByHashedKey(sha256Hex(trimmed));
  if (!record) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_API_KEY",
      message: "API key is unrecognized.",
    };
  }

  if (record.revokedAt) {
    return {
      ok: false,
      status: 401,
      code: "API_KEY_REVOKED",
      message: "This API key has been revoked.",
    };
  }

  if (record.expiresAt && record.expiresAt <= new Date()) {
    return {
      ok: false,
      status: 401,
      code: "API_KEY_EXPIRED",
      message: "This API key has expired. Rotate or generate a new key.",
    };
  }

  if (record.organization.status !== "ACTIVE") {
    return {
      ok: false,
      status: 403,
      code: "ORGANIZATION_INACTIVE",
      message: "Workspace organization is inactive or suspended.",
    };
  }

  return {
    ok: true,
    context: {
      apiKeyId: record.id,
      organizationId: record.organizationId,
      organizationName: record.organization.name,
      organizationSlug: record.organization.slug,
      keyPrefix: record.keyPrefix,
      scopes: record.permissions,
      syntheticSessionPermissions: buildSystemActorPermissionsForApiKey(
        record.permissions
      ),
    },
  };
}

export { CONNECTFLOW_API_SCOPES };
