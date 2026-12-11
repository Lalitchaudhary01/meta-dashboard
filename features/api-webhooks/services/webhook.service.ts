import { randomUUID } from "node:crypto";
import type { WebhookDeliveryStatus, WebhookStatus } from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { encryptSecret, generateSecureToken } from "@/lib/auth/encryption";
import { assertSafePublicHttpsUrl } from "@/lib/security/url-safety";
import { assertCanUseApi } from "@/features/billing/services/usage-enforcement.service";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";
import { prisma } from "@/lib/prisma";
import {
  WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_SECRET_PREFIX,
  type ConnectFlowWebhookEventId,
} from "../constants/webhook-events";
import {
  createWebhookRecord,
  deleteWebhookInOrg,
  findWebhookByIdInOrg,
  findWebhookDeliveryByIdInOrg,
  findWebhooksByOrg,
  listWebhookDeliveriesInOrg,
  updateWebhookInOrg,
} from "../repositories/webhook.repository";
import { dispatchConnectFlowEvent } from "./webhook-dispatcher.service";
import type {
  WebhookDeliveryDTO,
  WebhookEndpointSummaryDTO,
} from "../types/developers.types";

function maskSigningSecret(rawSecret: string): string {
  return `${rawSecret.slice(0, 12)}••••••••••••${rawSecret.slice(-4)}`;
}

function mapWebhookSummary(row: {
  id: string;
  name: string;
  endpointUrl: string;
  secretMasked: string;
  subscribedEvents: string[];
  status: WebhookStatus;
  consecutiveFailures: number;
  lastSuccessAt: Date | null;
  lastFailureAt: Date | null;
  lastStatusCode: number | null;
  autoDisabledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: { deliveries: number };
  deliveries?: { id: string; status: WebhookDeliveryStatus }[];
}): WebhookEndpointSummaryDTO {
  const recent = row.deliveries ?? [];
  const successCount = recent.filter((d) => d.status === "SUCCESS").length;
  const totalDeliveries = row._count?.deliveries ?? recent.length;
  return {
    id: row.id,
    name: row.name,
    endpointUrl: row.endpointUrl,
    secretMasked: row.secretMasked,
    subscribedEvents: row.subscribedEvents as ConnectFlowWebhookEventId[],
    enabled: row.status === "ENABLED",
    consecutiveFailures: row.consecutiveFailures,
    lastSuccessAt: row.lastSuccessAt ? row.lastSuccessAt.toISOString() : null,
    lastFailureAt: row.lastFailureAt ? row.lastFailureAt.toISOString() : null,
    lastStatusCode: row.lastStatusCode,
    autoDisabledAt: row.autoDisabledAt ? row.autoDisabledAt.toISOString() : null,
    successRate:
      recent.length > 0 ? Math.round((successCount / recent.length) * 1000) / 10 : 100,
    totalDeliveries,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDeliveryRow(
  row: {
    id: string;
    deliveryId: string | null;
    webhookId: string;
    eventId: string;
    status: WebhookDeliveryStatus;
    responseCode: number | null;
    responseSnippet: string | null;
    durationMs: number | null;
    attemptCount: number;
    errorMessage: string | null;
    isDeadLetter: boolean;
    nextRetryAt: Date | null;
    deliveredAt: Date | null;
    createdAt: Date;
    webhook: { id: string; name: string; endpointUrl: string };
    event: { id: string; eventType: string; payload: unknown };
  },
  includePayload = false
): WebhookDeliveryDTO {
  return {
    id: row.id,
    deliveryId: row.deliveryId,
    webhookId: row.webhookId,
    webhookName: row.webhook.name,
    endpointUrl: row.webhook.endpointUrl,
    eventId: row.eventId,
    eventType: row.event.eventType,
    status: row.status,
    responseCode: row.responseCode,
    responseSnippet: row.responseSnippet,
    durationMs: row.durationMs,
    attemptCount: row.attemptCount,
    errorMessage: row.errorMessage,
    isDeadLetter: row.isDeadLetter,
    nextRetryAt: row.nextRetryAt ? row.nextRetryAt.toISOString() : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    ...(includePayload &&
    row.event.payload &&
    typeof row.event.payload === "object"
      ? { payload: row.event.payload as Record<string, unknown> }
      : {}),
  };
}

export async function listWebhookEndpointsForSession(
  ctx: AuthSessionContext,
  filters?: { status?: "ALL" | "ENABLED" | "DISABLED"; search?: string }
): Promise<WebhookEndpointSummaryDTO[]> {
  const rows = await findWebhooksByOrg({
    organizationId: ctx.organizationId,
    status:
      filters?.status && filters.status !== "ALL"
        ? (filters.status as WebhookStatus)
        : undefined,
    search: filters?.search,
  });
  return rows.map(mapWebhookSummary);
}

export async function getWebhookEndpointForSession(
  ctx: AuthSessionContext,
  webhookId: string
): Promise<{
  endpoint: WebhookEndpointSummaryDTO;
  recentDeliveries: WebhookDeliveryDTO[];
}> {
  const row = await findWebhookByIdInOrg(ctx.organizationId, webhookId);
  if (!row) {
    throw new Error("Webhook endpoint not found in active workspace.");
  }

  return {
    endpoint: mapWebhookSummary(row),
    recentDeliveries: row.deliveries.map((d) =>
      mapDeliveryRow(
        {
          ...d,
          webhook: {
            id: row.id,
            name: row.name,
            endpointUrl: row.endpointUrl,
          },
        },
        false
      )
    ),
  };
}

export async function createWebhookEndpointForSession(
  ctx: AuthSessionContext,
  input: {
    name: string;
    endpointUrl: string;
    events: string[];
    enabled: boolean;
  }
): Promise<{
  endpoint: WebhookEndpointSummaryDTO;
  oneTimeSigningSecret: string;
}> {
  await assertCanUseApi(ctx.organizationId);
  const safeUrl = assertSafePublicHttpsUrl(input.endpointUrl, "Webhook URL");
  const signingSecret = generateSecureToken(WEBHOOK_SECRET_PREFIX);
  const secretMasked = maskSigningSecret(signingSecret);

  const created = await createWebhookRecord({
    organizationId: ctx.organizationId,
    name: input.name,
    endpointUrl: safeUrl,
    encryptedSecret: encryptSecret(signingSecret),
    secretMasked,
    subscribedEvents: Array.from(new Set(input.events)),
    status: input.enabled ? "ENABLED" : "DISABLED",
  });

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "CREATED",
    entityType: "Webhook",
    entityId: created.id,
    affectedResource: created.name,
    description: `Created webhook endpoint "${created.name}" (${created.endpointUrl})`,
    isSecurityEvent: true,
  });

  return {
    endpoint: mapWebhookSummary(created),
    oneTimeSigningSecret: signingSecret,
  };
}

export async function updateWebhookEndpointForSession(
  ctx: AuthSessionContext,
  input: {
    id: string;
    name?: string;
    endpointUrl?: string;
    enabled?: boolean;
    events?: string[];
  }
): Promise<{ endpoint: WebhookEndpointSummaryDTO }> {
  const safeUrl =
    input.endpointUrl !== undefined
      ? assertSafePublicHttpsUrl(input.endpointUrl, "Webhook URL")
      : undefined;

  const updated = await updateWebhookInOrg({
    organizationId: ctx.organizationId,
    id: input.id,
    name: input.name,
    endpointUrl: safeUrl,
    subscribedEvents: input.events ? Array.from(new Set(input.events)) : undefined,
    status:
      input.enabled === undefined
        ? undefined
        : input.enabled
          ? "ENABLED"
          : "DISABLED",
  });

  if (!updated) {
    throw new Error("Webhook endpoint not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "UPDATED",
    entityType: "Webhook",
    entityId: updated.id,
    affectedResource: updated.name,
    description: `Updated webhook endpoint "${updated.name}" (${updated.status})`,
    isSecurityEvent: true,
  });

  return { endpoint: mapWebhookSummary(updated) };
}

export async function deleteWebhookEndpointForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ deleted: true; id: string }> {
  const deleted = await deleteWebhookInOrg(ctx.organizationId, id);
  if (!deleted) {
    throw new Error("Webhook endpoint not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "DELETED",
    entityType: "Webhook",
    entityId: deleted.id,
    affectedResource: deleted.name,
    description: `Deleted webhook endpoint "${deleted.name}"`,
    isSecurityEvent: true,
  });

  return { deleted: true, id: deleted.id };
}

export async function rotateWebhookSecretForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{
  id: string;
  secretMasked: string;
  oneTimeSigningSecret: string;
}> {
  const newSecret = generateSecureToken(WEBHOOK_SECRET_PREFIX);
  const newMasked = maskSigningSecret(newSecret);

  const updated = await updateWebhookInOrg({
    organizationId: ctx.organizationId,
    id,
    encryptedSecret: encryptSecret(newSecret),
    secretMasked: newMasked,
  });

  if (!updated) {
    throw new Error("Webhook endpoint not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "UPDATED",
    entityType: "Webhook",
    entityId: updated.id,
    affectedResource: updated.name,
    description: `Rotated HMAC-SHA256 signing secret for webhook "${updated.name}"`,
    isSecurityEvent: true,
  });

  return {
    id: updated.id,
    secretMasked: newMasked,
    oneTimeSigningSecret: newSecret,
  };
}

export async function sendTestWebhookForSession(
  ctx: AuthSessionContext,
  input: { id: string; eventType?: string }
): Promise<{
  eventId: string | null;
  deliveryIds: string[];
  queuedViaRedis: boolean;
}> {
  const hook = await findWebhookByIdInOrg(ctx.organizationId, input.id);
  if (!hook) {
    throw new Error("Webhook endpoint not found in active workspace.");
  }
  if (hook.status !== "ENABLED") {
    throw new Error("Enable the webhook endpoint before dispatching a test event.");
  }

  assertSafePublicHttpsUrl(hook.endpointUrl, "Webhook URL");

  const testExternalId = `test:${hook.id}:${randomUUID()}`;
  const dispatched = await dispatchConnectFlowEvent({
    organizationId: ctx.organizationId,
    eventType: (input.eventType ?? "webhook.test") as ConnectFlowWebhookEventId,
    externalEventId: testExternalId,
    onlyWebhookId: hook.id,
    data: {
      test: true,
      webhookId: hook.id,
      webhookName: hook.name,
      triggeredByUserId: ctx.userId,
      triggeredAt: new Date().toISOString(),
    },
  });

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "SENT",
    entityType: "Webhook",
    entityId: hook.id,
    affectedResource: hook.name,
    description: `Enqueued asynchronous test webhook event for "${hook.name}"`,
  });

  return {
    eventId: dispatched.eventId,
    deliveryIds: dispatched.deliveryIds,
    queuedViaRedis: dispatched.queuedDeliveries > 0,
  };
}

export async function listWebhookDeliveriesForSession(
  ctx: AuthSessionContext,
  input: {
    webhookId?: string;
    status?: "ALL" | "PENDING" | "SUCCESS" | "FAILED";
    deadLetterOnly?: boolean;
    page: number;
    pageSize: number;
  }
): Promise<{
  items: WebhookDeliveryDTO[];
  totalCount: number;
  totalPages: number;
}> {
  const res = await listWebhookDeliveriesInOrg({
    organizationId: ctx.organizationId,
    webhookId: input.webhookId,
    status:
      input.status && input.status !== "ALL"
        ? (input.status as WebhookDeliveryStatus)
        : undefined,
    deadLetterOnly: input.deadLetterOnly,
    page: input.page,
    pageSize: input.pageSize,
  });

  return {
    items: res.rows.map((r) => mapDeliveryRow(r, false)),
    totalCount: res.totalCount,
    totalPages: Math.max(1, Math.ceil(res.totalCount / input.pageSize)),
  };
}

export async function getWebhookDeliveryForSession(
  ctx: AuthSessionContext,
  deliveryRecordId: string
): Promise<WebhookDeliveryDTO> {
  const row = await findWebhookDeliveryByIdInOrg(
    ctx.organizationId,
    deliveryRecordId
  );
  if (!row) {
    throw new Error("Webhook delivery record not found in active workspace.");
  }
  return mapDeliveryRow(row, true);
}

export async function replayWebhookDeliveryForSession(
  ctx: AuthSessionContext,
  deliveryRecordId: string
): Promise<{ replayed: true; deliveryRecordId: string; queuedViaRedis: boolean }> {
  const row = await findWebhookDeliveryByIdInOrg(
    ctx.organizationId,
    deliveryRecordId
  );
  if (!row) {
    throw new Error("Webhook delivery record not found in active workspace.");
  }
  if (row.webhook.status !== "ENABLED") {
    throw new Error("Cannot replay delivery while endpoint is disabled.");
  }
  if (row.status === "SUCCESS") {
    throw new Error("Delivery already succeeded; duplicate replay is skipped for safety.");
  }

  assertSafePublicHttpsUrl(row.webhook.endpointUrl, "Webhook URL");

  await prisma.webhookDelivery.update({
    where: { id: row.id },
    data: {
      status: "PENDING",
      isDeadLetter: false,
      errorMessage: null,
      nextRetryAt: new Date(),
      attemptCount: 0,
    },
  });

  let queuedViaRedis = false;
  if (isRedisConfigured()) {
    const enq = await enqueueIdempotentJob(
      QUEUE_NAMES.OUTBOUND_WEBHOOKS,
      "deliver-outbound-webhook",
      { deliveryRecordId: row.id },
      `whd:${row.id}:replay:${Date.now()}`,
      {
        attempts: WEBHOOK_MAX_ATTEMPTS,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnFail: false,
      }
    );
    queuedViaRedis = enq.enqueued;
  }

  await recordActivityLog(ctx, {
    module: "API & Webhooks",
    category: "API",
    action: "UPDATED",
    entityType: "WebhookDelivery",
    entityId: row.id,
    affectedResource: row.webhook.name,
    description: `Scheduled replay for failed webhook delivery (${row.event.eventType})`,
    isSecurityEvent: true,
  });

  return {
    replayed: true,
    deliveryRecordId: row.id,
    queuedViaRedis,
  };
}
