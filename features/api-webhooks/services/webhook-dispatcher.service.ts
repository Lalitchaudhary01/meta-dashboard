import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import dns from "node:dns/promises";
import { UnrecoverableError } from "bullmq";

import { decryptSecret } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import {
  isPrivateOrReservedHost,
  isSafePublicHttpsUrl,
} from "@/lib/security/url-safety";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";
import {
  WEBHOOK_AUTO_DISABLE_THRESHOLD,
  WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_MAX_RESPONSE_SNIPPET_CHARS,
  WEBHOOK_TIMEOUT_MS,
  type ConnectFlowWebhookEventId,
} from "../constants/webhook-events";

export interface OutboundWebhookEnvelope {
  id: string;
  event: ConnectFlowWebhookEventId;
  createdAt: string;
  organizationId: string;
  data: Record<string, unknown>;
}

/**
 * Generates Stripe-style timestamped HMAC-SHA256 webhook signature (`t=<unix>,v1=<hex>`).
 */
export function signConnectFlowWebhookPayload(
  rawBody: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): {
  timestamp: number;
  signatureHeader: string;
} {
  const signedContent = `${timestampSeconds}.${rawBody}`;
  const digest = createHmac("sha256", secret)
    .update(signedContent, "utf8")
    .digest("hex");

  return {
    timestamp: timestampSeconds,
    signatureHeader: `t=${timestampSeconds},v1=${digest}`,
  };
}

/**
 * Verifies a ConnectFlow outbound webhook signature header (`t=<unix>,v1=<hex>`)
 * with constant-time HMAC comparison and configurable replay tolerance.
 */
export function verifyConnectFlowWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  options?: { nowSeconds?: number; toleranceSeconds?: number }
): boolean {
  if (!signatureHeader || !secret) return false;
  const segments = signatureHeader.split(",").map((s) => s.trim());
  const tsRaw = segments.find((s) => s.startsWith("t="))?.slice(2);
  const v1Sigs = segments
    .filter((s) => s.startsWith("v1="))
    .map((s) => s.slice(3).toLowerCase());

  if (!tsRaw || v1Sigs.length === 0) return false;
  const timestamp = Number(tsRaw);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return false;

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const toleranceSeconds = options?.toleranceSeconds ?? 300;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${tsRaw}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");

  return v1Sigs.some((sig) => {
    const sigBuf = Buffer.from(sig, "utf8");
    return (
      sigBuf.length === expectedBuf.length && timingSafeEqual(expectedBuf, sigBuf)
    );
  });
}

export function classifyWebhookResponseStatus(statusCode: number): {
  delivered: boolean;
  retryable: boolean;
} {
  if (statusCode >= 200 && statusCode < 300) {
    return { delivered: true, retryable: false };
  }
  // Retry transient network timeouts, rate limits, and 5xx upstream errors only
  if (statusCode === 408 || statusCode === 425 || statusCode === 429 || statusCode >= 500) {
    return { delivered: false, retryable: true };
  }
  // 3xx redirects and permanent 4xx client errors (400, 401, 403, 404, 410) do not retry
  return { delivered: false, retryable: false };
}

export function calculateWebhookRetryDelayMs(
  attemptNumber: number,
  jitterMs = Math.floor(Math.random() * 1500)
): number {
  const boundedAttempt = Math.max(1, Math.min(attemptNumber, 8));
  const exponentialMs = Math.min(300_000, Math.pow(2, boundedAttempt - 1) * 5_000);
  return exponentialMs + Math.max(0, jitterMs);
}

/**
 * Revalidates webhook destination URL AND checks resolved DNS records
 * against private/loopback/metadata IP ranges to protect against DNS rebinding SSRF.
 */
export async function validateWebhookDispatchTarget(
  endpointUrl: string
): Promise<void> {
  if (!isSafePublicHttpsUrl(endpointUrl)) {
    throw new Error(
      "SSRF protection blocked dispatch: webhook target must be a public HTTPS URL."
    );
  }

  const parsed = new URL(endpointUrl);
  const hostname = parsed.hostname;
  try {
    const resolved = await dns.lookup(hostname, { all: true, verbatim: true });
    for (const entry of resolved) {
      if (isPrivateOrReservedHost(entry.address)) {
        throw new Error(
          `SSRF protection blocked resolved private IP (${entry.address}) for host ${hostname}.`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("SSRF protection")) {
      throw err;
    }
    // Fail cleanly if DNS cannot be resolved cleanly during dispatch
    throw new Error(`DNS resolution failed for webhook target "${hostname}".`);
  }
}

function sanitizeResponseSnippet(rawText: string): string {
  return rawText
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, WEBHOOK_MAX_RESPONSE_SNIPPET_CHARS);
}

/**
 * Centralized event dispatcher: persists an idempotent WebhookEvent + WebhookDelivery
 * for every matching ENABLED organization webhook and queues async BullMQ delivery.
 * Never performs synchronous outbound HTTP inside Server Actions or transactions.
 */
export async function dispatchConnectFlowEvent(params: {
  organizationId: string;
  eventType: ConnectFlowWebhookEventId;
  externalEventId: string;
  data: Record<string, unknown>;
  onlyWebhookId?: string;
}): Promise<{
  eventId: string | null;
  queuedDeliveries: number;
  deliveryIds: string[];
}> {
  const webhooks = await prisma.webhook.findMany({
    where: {
      organizationId: params.organizationId,
      status: "ENABLED",
      ...(params.onlyWebhookId ? { id: params.onlyWebhookId } : {}),
    },
    select: {
      id: true,
      subscribedEvents: true,
      endpointUrl: true,
    },
  });

  const matchedHooks =
    params.eventType === "webhook.test"
      ? webhooks
      : webhooks.filter((wh) => wh.subscribedEvents.includes(params.eventType));

  if (matchedHooks.length === 0) {
    return { eventId: null, queuedDeliveries: 0, deliveryIds: [] };
  }

  const eventRow = await prisma.webhookEvent.upsert({
    where: {
      organizationId_source_externalEventId: {
        organizationId: params.organizationId,
        source: "connectflow_outbound",
        externalEventId: params.externalEventId,
      },
    },
    update: {},
    create: {
      organizationId: params.organizationId,
      source: "connectflow_outbound",
      externalEventId: params.externalEventId,
      eventType: params.eventType,
      payload: {
        id: params.externalEventId,
        event: params.eventType,
        createdAt: new Date().toISOString(),
        organizationId: params.organizationId,
        data: params.data,
      } as object,
    },
    select: { id: true },
  });

  const deliveryIds: string[] = [];
  let queuedCount = 0;

  for (const hook of matchedHooks) {
    const existingDelivery = await prisma.webhookDelivery.findUnique({
      where: {
        webhookId_eventId: {
          webhookId: hook.id,
          eventId: eventRow.id,
        },
      },
      select: { id: true },
    });

    if (existingDelivery) {
      continue;
    }

    const deliveryToken = `del_${randomUUID().replace(/-/g, "")}`;
    const createdDelivery = await prisma.webhookDelivery.create({
      data: {
        webhookId: hook.id,
        eventId: eventRow.id,
        deliveryId: deliveryToken,
        status: "PENDING",
      },
      select: { id: true },
    });

    deliveryIds.push(createdDelivery.id);

    if (isRedisConfigured()) {
      const enq = await enqueueIdempotentJob(
        QUEUE_NAMES.OUTBOUND_WEBHOOKS,
        "deliver-outbound-webhook",
        { deliveryRecordId: createdDelivery.id },
        `whd:${createdDelivery.id}`,
        {
          attempts: WEBHOOK_MAX_ATTEMPTS,
          backoff: {
            type: "exponential",
            delay: 5_000,
          },
          removeOnFail: false,
        }
      );
      if (enq.enqueued) {
        queuedCount += 1;
      }
    }
  }

  return {
    eventId: eventRow.id,
    queuedDeliveries: queuedCount,
    deliveryIds,
  };
}

/**
 * Worker processor executing one outbound webhook HTTP delivery attempt.
 * Revalidates SSRF URL + DNS, signs payload with HMAC-SHA256 + timestamp,
 * blocks HTTP redirects (`redirect: "manual"`), records latency & snippet,
 * and promotes permanent failures to dead-letter state after max retries.
 */
export async function processOutboundWebhookDeliveryJob(params: {
  deliveryRecordId: string;
  isFinalAttempt?: boolean;
  throwOnRetryable?: boolean;
  fetchImpl?: typeof fetch;
  skipDnsCheckForTest?: boolean;
}): Promise<{
  status: "SUCCESS" | "FAILED" | "SKIPPED" | "RETRYING";
  statusCode?: number;
  error?: string;
}> {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: params.deliveryRecordId },
    include: {
      webhook: true,
      event: true,
    },
  });

  if (!delivery) {
    return { status: "SKIPPED", error: "Delivery record not found" };
  }

  if (delivery.status === "SUCCESS") {
    return { status: "SKIPPED", error: "Already delivered idempotently" };
  }

  if (delivery.webhook.status !== "ENABLED") {
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: "FAILED",
        errorMessage: "Webhook endpoint is disabled.",
        isDeadLetter: true,
      },
    });
    return { status: "FAILED", error: "Endpoint disabled" };
  }

  const nextAttempt = delivery.attemptCount + 1;
  const startedMs = Date.now();
  const fetchFn = params.fetchImpl ?? fetch;

  try {
    if (params.skipDnsCheckForTest) {
      if (!isSafePublicHttpsUrl(delivery.webhook.endpointUrl)) {
        throw new UnrecoverableError(
          "SSRF protection blocked unsafe webhook destination URL."
        );
      }
    } else {
      await validateWebhookDispatchTarget(delivery.webhook.endpointUrl);
    }
  } catch (ssrfErr) {
    const reason =
      ssrfErr instanceof Error ? ssrfErr.message : "SSRF validation failed";
    await markPermanentDeliveryFailure({
      deliveryId: delivery.id,
      webhookId: delivery.webhookId,
      attemptCount: nextAttempt,
      errorMessage: reason,
    });
    if (params.throwOnRetryable) {
      throw new UnrecoverableError(reason);
    }
    return { status: "FAILED", error: reason };
  }

  let secret = "";
  try {
    secret = decryptSecret(delivery.webhook.encryptedSecret);
  } catch {
    const reason = "Failed to decrypt webhook signing secret.";
    await markPermanentDeliveryFailure({
      deliveryId: delivery.id,
      webhookId: delivery.webhookId,
      attemptCount: nextAttempt,
      errorMessage: reason,
    });
    throw new UnrecoverableError(reason);
  }

  const envelope = delivery.event.payload as Record<string, unknown>;
  const rawBody = JSON.stringify(envelope);
  const { timestamp, signatureHeader } = signConnectFlowWebhookPayload(
    rawBody,
    secret
  );
  const externalDeliveryId = delivery.deliveryId ?? delivery.id;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetchFn(delivery.webhook.endpointUrl, {
      method: "POST",
      redirect: "manual", // Block HTTP redirects so SSRF cannot follow Location headers internally
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "ConnectFlow-Webhook/1.0",
        "X-ConnectFlow-Event": delivery.event.eventType,
        "X-ConnectFlow-Delivery": externalDeliveryId,
        "X-ConnectFlow-Timestamp": String(timestamp),
        "X-ConnectFlow-Signature-256": signatureHeader,
      },
      body: rawBody,
    });

    clearTimeout(timer);
    const durationMs = Date.now() - startedMs;

    // Treat HTTP 3xx redirects strictly as rejected/unsafe delivery target
    if (response.status >= 300 && response.status < 400) {
      const reason = `Redirect HTTP ${response.status} rejected for SSRF safety.`;
      await markPermanentDeliveryFailure({
        deliveryId: delivery.id,
        webhookId: delivery.webhookId,
        attemptCount: nextAttempt,
        statusCode: response.status,
        durationMs,
        errorMessage: reason,
      });
      return { status: "FAILED", statusCode: response.status, error: reason };
    }

    const rawRespText = await response.text().catch(() => "");
    const responseSnippet = sanitizeResponseSnippet(rawRespText);
    const verdict = classifyWebhookResponseStatus(response.status);

    if (verdict.delivered) {
      const now = new Date();
      await prisma.$transaction([
        prisma.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: "SUCCESS",
            responseCode: response.status,
            responseSnippet: responseSnippet || null,
            durationMs,
            attemptCount: nextAttempt,
            errorMessage: null,
            isDeadLetter: false,
            nextRetryAt: null,
            deliveredAt: now,
          },
        }),
        prisma.webhook.update({
          where: { id: delivery.webhookId },
          data: {
            consecutiveFailures: 0,
            lastSuccessAt: now,
            lastStatusCode: response.status,
            autoDisabledAt: null,
          },
        }),
      ]);
      return { status: "SUCCESS", statusCode: response.status };
    }

    const errorMessage = `HTTP ${response.status}${responseSnippet ? `: ${responseSnippet.slice(0, 180)}` : ""}`;
    if (!verdict.retryable || params.isFinalAttempt || nextAttempt >= WEBHOOK_MAX_ATTEMPTS) {
      await markPermanentDeliveryFailure({
        deliveryId: delivery.id,
        webhookId: delivery.webhookId,
        attemptCount: nextAttempt,
        statusCode: response.status,
        responseSnippet,
        durationMs,
        errorMessage,
      });
      return { status: "FAILED", statusCode: response.status, error: errorMessage };
    }

    const retryDelay = calculateWebhookRetryDelayMs(nextAttempt);
    await prisma.$transaction([
      prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "PENDING",
          responseCode: response.status,
          responseSnippet: responseSnippet || null,
          durationMs,
          attemptCount: nextAttempt,
          errorMessage,
          nextRetryAt: new Date(Date.now() + retryDelay),
        },
      }),
      prisma.webhook.update({
        where: { id: delivery.webhookId },
        data: {
          lastFailureAt: new Date(),
          lastStatusCode: response.status,
        },
      }),
    ]);

    if (params.throwOnRetryable) {
      throw new Error(errorMessage);
    }

    return { status: "RETRYING", statusCode: response.status, error: errorMessage };
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof UnrecoverableError) throw err;

    const durationMs = Date.now() - startedMs;
    const message =
      err instanceof Error
        ? err.name === "AbortError"
          ? `Webhook request timed out after ${WEBHOOK_TIMEOUT_MS}ms`
          : err.message
        : "Network failure dispatching webhook";

    if (params.isFinalAttempt || nextAttempt >= WEBHOOK_MAX_ATTEMPTS) {
      await markPermanentDeliveryFailure({
        deliveryId: delivery.id,
        webhookId: delivery.webhookId,
        attemptCount: nextAttempt,
        durationMs,
        errorMessage: message,
      });
      return { status: "FAILED", error: message };
    }

    const retryDelay = calculateWebhookRetryDelayMs(nextAttempt);
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: "PENDING",
        durationMs,
        attemptCount: nextAttempt,
        errorMessage: message,
        nextRetryAt: new Date(Date.now() + retryDelay),
      },
    });

    if (params.throwOnRetryable) {
      throw err;
    }

    return { status: "RETRYING", error: message };
  }
}

async function markPermanentDeliveryFailure(params: {
  deliveryId: string;
  webhookId: string;
  attemptCount: number;
  statusCode?: number;
  responseSnippet?: string;
  durationMs?: number;
  errorMessage: string;
}) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.webhookDelivery.update({
      where: { id: params.deliveryId },
      data: {
        status: "FAILED",
        responseCode: params.statusCode ?? null,
        responseSnippet: params.responseSnippet || null,
        durationMs: params.durationMs ?? null,
        attemptCount: params.attemptCount,
        errorMessage: params.errorMessage,
        isDeadLetter: true,
        nextRetryAt: null,
      },
    });

    const hook = await tx.webhook.update({
      where: { id: params.webhookId },
      data: {
        consecutiveFailures: { increment: 1 },
        lastFailureAt: now,
        lastStatusCode: params.statusCode ?? null,
      },
      select: { id: true, consecutiveFailures: true },
    });

    if (hook.consecutiveFailures >= WEBHOOK_AUTO_DISABLE_THRESHOLD) {
      await tx.webhook.update({
        where: { id: hook.id },
        data: {
          status: "DISABLED",
          autoDisabledAt: now,
        },
      });
    }
  });
}
