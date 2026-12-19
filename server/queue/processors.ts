import { UnrecoverableError, Worker } from "bullmq";

import { prisma } from "@/lib/prisma";
import {
  processCampaignLaunchJob,
  processCampaignRecipientJob,
} from "@/server/queue/campaign-execution.service";
import { processScheduledMessageJob } from "@/server/queue/scheduled-execution.service";
import { processWorkflowRunJob } from "@/server/queue/workflow-execution.service";
import { recordOutboundMessageUsage } from "@/features/billing/services/usage-enforcement.service";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import { processOutboundWebhookDeliveryJob } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import {
  getRedisConnection,
  isRedisConfigured,
  QUEUE_NAMES,
} from "@/server/queue";
import {
  applyMetaStatusWebhookUpdate,
  processInboundWebhookMessage,
  sendWhatsAppLocationMessage,
  sendWhatsAppMediaMessage,
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
  type MetaWebhookInboundMessage,
  type MetaWebhookStatusEvent,
} from "@/server/integrations/whatsapp";

export interface MetaWebhookStatusPayload {
  organizationId: string;
  eventId?: string;
  externalEventId: string;
  statusEvent: MetaWebhookStatusEvent;
}

export interface MetaWebhookInboundPayload {
  organizationId: string;
  whatsappAccountId?: string;
  eventId?: string;
  contactName?: string;
  message: MetaWebhookInboundMessage;
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Pure idempotent webhook deduplicator backed by @@unique([organizationId, source, externalEventId]).
 */
export async function recordAndCheckDuplicateWebhookEvent(params: {
  organizationId: string;
  source: string;
  externalEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}): Promise<{ duplicate: boolean; eventId: string }> {
  const existing = await prisma.webhookEvent.findUnique({
    where: {
      organizationId_source_externalEventId: {
        organizationId: params.organizationId,
        source: params.source,
        externalEventId: params.externalEventId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    return { duplicate: true, eventId: existing.id };
  }

  try {
    const created = await prisma.webhookEvent.create({
      data: {
        organizationId: params.organizationId,
        source: params.source,
        externalEventId: params.externalEventId,
        eventType: params.eventType,
        payload: params.payload as object,
      },
      select: { id: true },
    });

    return { duplicate: false, eventId: created.id };
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const concurrent = await prisma.webhookEvent.findUnique({
        where: {
          organizationId_source_externalEventId: {
            organizationId: params.organizationId,
            source: params.source,
            externalEventId: params.externalEventId,
          },
        },
        select: { id: true },
      });
      if (concurrent) {
        return { duplicate: true, eventId: concurrent.id };
      }
    }
    throw error;
  }
}

/**
 * Atomically claims an outbound QUEUED message -> PROCESSING, invokes Meta Cloud API,
 * and updates real SENT or FAILED state (never assuming delivery).
 */
export async function resolveEffectiveOutboundAccountId(
  params: {
    organizationId: string;
    messageAccountId?: string | null;
    conversationAccountId?: string | null;
  },
  findOrgFallback: (organizationId: string) => Promise<{ id: string } | null> = async (
    organizationId
  ) =>
    (await prisma.whatsAppAccount.findFirst({
      where: { organizationId, status: "CONNECTED" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    })) ??
    (await prisma.whatsAppAccount.findFirst({
      where: {
        organizationId,
        status: { in: ["PENDING_SETUP", "REQUIRES_ATTENTION"] },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }))
): Promise<string | null> {
  const direct = params.messageAccountId ?? params.conversationAccountId ?? null;
  if (direct) return direct;
  const fallback = await findOrgFallback(params.organizationId);
  return fallback?.id ?? null;
}

export async function processOutboundMessageJob(params: {
  messageId: string;
  isFinalAttempt?: boolean;
  throwOnRetryable?: boolean;
}): Promise<{
  status: "PROCESSING" | "SENT" | "FAILED" | "SKIPPED";
  metaMessageId?: string;
  error?: string;
  retryable?: boolean;
}> {
  const claim = await prisma.message.updateMany({
    where: {
      id: params.messageId,
      status: { in: ["QUEUED"] },
    },
    data: { status: "PROCESSING" },
  });

  if (claim.count === 0) {
    return { status: "SKIPPED" };
  }

  await prisma.messageStatusEvent.create({
    data: {
      messageId: params.messageId,
      status: "PROCESSING",
      rawTimestamp: new Date(),
    },
  });

  const msg = await prisma.message.findUnique({
    where: { id: params.messageId },
    include: {
      contact: true,
      template: true,
      attachments: true,
      conversation: { select: { id: true, whatsappAccountId: true } },
      replyTo: { select: { metaMessageId: true } },
    },
  });

  if (!msg || !msg.contact) {
    await prisma.message.update({
      where: { id: params.messageId },
      data: {
        status: "FAILED",
        errorCode: "INVALID_MESSAGE",
        errorMessage: "Message or recipient contact no longer exists.",
      },
    });
    return { status: "FAILED", error: "Message or contact not found.", retryable: false };
  }

  const effectiveWhatsappAccountId = await resolveEffectiveOutboundAccountId({
    organizationId: msg.organizationId,
    messageAccountId: msg.whatsappAccountId,
    conversationAccountId: msg.conversation?.whatsappAccountId,
  });

  if (effectiveWhatsappAccountId && !msg.whatsappAccountId) {
    await prisma.message.update({
      where: { id: msg.id },
      data: { whatsappAccountId: effectiveWhatsappAccountId },
    });
  }

  if (!effectiveWhatsappAccountId) {
    const errText =
      "No connected WhatsApp Business Account is linked to this conversation.";
    await prisma.$transaction([
      prisma.message.update({
        where: { id: msg.id },
        data: {
          status: "FAILED",
          errorCode: "NOT_CONFIGURED",
          errorMessage: errText,
        },
      }),
      prisma.messageStatusEvent.create({
        data: {
          messageId: msg.id,
          status: "FAILED",
          rawTimestamp: new Date(),
          errorCode: "NOT_CONFIGURED",
          errorMessage: errText,
        },
      }),
    ]);
    return { status: "FAILED", error: errText, retryable: false };
  }

  let delivery;
  if (msg.type === "TEMPLATE" && msg.template) {
    const interactive = (msg.interactivePayload ?? {}) as {
      bodyParameters?: string[];
    };
    delivery = await sendWhatsAppTemplateMessage({
      organizationId: msg.organizationId,
      whatsappAccountId: effectiveWhatsappAccountId,
      toNormalizedPhone: msg.contact.normalizedPhoneNumber,
      templateName: msg.template.name,
      languageCode: msg.template.language,
      bodyParameters: Array.isArray(interactive.bodyParameters)
        ? interactive.bodyParameters
        : undefined,
    });
  } else if (
    msg.type === "IMAGE" ||
    msg.type === "VIDEO" ||
    msg.type === "AUDIO" ||
    msg.type === "DOCUMENT"
  ) {
    const att = msg.attachments[0];
    const mediaTypeMap = {
      IMAGE: "image",
      VIDEO: "video",
      AUDIO: "audio",
      DOCUMENT: "document",
    } as const;
    const interactive = (msg.interactivePayload ?? {}) as {
      mediaUrl?: string;
      mediaId?: string;
    };
    const mediaUrl = interactive.mediaUrl ?? att?.storageKey;
    delivery = await sendWhatsAppMediaMessage({
      organizationId: msg.organizationId,
      whatsappAccountId: effectiveWhatsappAccountId,
      toNormalizedPhone: msg.contact.normalizedPhoneNumber,
      mediaType: mediaTypeMap[msg.type],
      mediaUrl: mediaUrl && mediaUrl.startsWith("http") ? mediaUrl : undefined,
      mediaId: interactive.mediaId,
      caption: att?.caption ?? undefined,
      filename: att?.fileName,
      replyToMetaMessageId: msg.replyTo?.metaMessageId ?? undefined,
    });
  } else if (msg.type === "LOCATION" && msg.interactivePayload) {
    const loc = msg.interactivePayload as {
      latitude: number;
      longitude: number;
      name?: string;
      address?: string;
    };
    delivery = await sendWhatsAppLocationMessage({
      organizationId: msg.organizationId,
      whatsappAccountId: effectiveWhatsappAccountId,
      toNormalizedPhone: msg.contact.normalizedPhoneNumber,
      location: loc,
      replyToMetaMessageId: msg.replyTo?.metaMessageId ?? undefined,
    });
  } else {
    delivery = await sendWhatsAppTextMessage({
      organizationId: msg.organizationId,
      whatsappAccountId: effectiveWhatsappAccountId,
      toNormalizedPhone: msg.contact.normalizedPhoneNumber,
      body: msg.content,
      replyToMetaMessageId: msg.replyTo?.metaMessageId ?? undefined,
    });
  }

  if (delivery.configured && !delivery.error && delivery.metaMessageId) {
    const sentAt = new Date();
    await prisma.$transaction([
      prisma.message.update({
        where: { id: msg.id },
        data: {
          status: "SENT",
          sentAt,
          metaMessageId: delivery.metaMessageId,
          errorCode: null,
          errorMessage: null,
        },
      }),
      prisma.messageStatusEvent.create({
        data: {
          messageId: msg.id,
          status: "SENT",
          rawTimestamp: sentAt,
        },
      }),
    ]);
    await recordOutboundMessageUsage({
      organizationId: msg.organizationId,
      idempotencyKey: `msg:${msg.id}`,
    });
    void dispatchConnectFlowEvent({
      organizationId: msg.organizationId,
      eventType: "message.sent",
      externalEventId: `msg:${msg.id}:sent`,
      data: {
        messageId: msg.id,
        conversationId: msg.conversationId,
        contactId: msg.contactId,
        metaMessageId: delivery.metaMessageId,
        sentAt: sentAt.toISOString(),
      },
    }).catch(() => {});
    return { status: "SENT", metaMessageId: delivery.metaMessageId };
  }

  // Transient retryable error while worker attempts remain -> leave reset to QUEUED for BullMQ backoff retry
  if (delivery.retryable && params.throwOnRetryable && !params.isFinalAttempt) {
    await prisma.message.update({
      where: { id: msg.id },
      data: {
        status: "QUEUED",
        errorCode: delivery.errorCode ?? "TRANSIENT",
        errorMessage: delivery.error ?? "Transient Meta API error; retrying.",
      },
    });
    throw new Error(delivery.error ?? "Transient Meta Cloud API failure");
  }

  const failedAt = new Date();
  const errorMessage =
    delivery.error ?? "Meta Cloud API did not return a message ID.";
  await prisma.$transaction([
    prisma.message.update({
      where: { id: msg.id },
      data: {
        status: "FAILED",
        errorCode: delivery.errorCode ?? "PROVIDER_ERROR",
        errorMessage,
      },
    }),
    prisma.messageStatusEvent.create({
      data: {
        messageId: msg.id,
        status: "FAILED",
        rawTimestamp: failedAt,
        errorCode: delivery.errorCode ?? "PROVIDER_ERROR",
        errorMessage,
      },
    }),
  ]);

  void dispatchConnectFlowEvent({
    organizationId: msg.organizationId,
    eventType: "message.failed",
    externalEventId: `msg:${msg.id}:failed:${failedAt.getTime()}`,
    data: {
      messageId: msg.id,
      conversationId: msg.conversationId,
      contactId: msg.contactId,
      errorCode: delivery.errorCode ?? "PROVIDER_ERROR",
      errorMessage,
      failedAt: failedAt.toISOString(),
    },
  }).catch(() => {});

  if (!delivery.retryable && params.throwOnRetryable) {
    throw new UnrecoverableError(errorMessage);
  }

  return {
    status: "FAILED",
    error: errorMessage,
    retryable: delivery.retryable,
  };
}

/**
 * Claims a scheduled message atomically via Phase 7 scheduled-execution service.
 */
export async function processScheduledMessageIdempotently(
  scheduledMessageId: string
): Promise<{ claimed: boolean; status: string }> {
  const res = await processScheduledMessageJob({ scheduledMessageId });
  return { claimed: res.claimed, status: res.status };
}

export async function processMessageStatusUpdate(
  payload: MetaWebhookStatusPayload
): Promise<void> {
  await applyMetaStatusWebhookUpdate({
    organizationId: payload.organizationId,
    eventId: payload.eventId,
    statusEvent: payload.statusEvent,
  });
}

export function startBackgroundWorkers(): Worker[] {
  if (!isRedisConfigured()) {
    throw new Error("Cannot start BullMQ workers without REDIS_URL configured.");
  }
  const connection = getRedisConnection();

  const outboundWorker = new Worker<{ messageId: string }>(
    QUEUE_NAMES.OUTBOUND_MESSAGES,
    async (job) => {
      const maxAttempts = job.opts.attempts ?? 5;
      await processOutboundMessageJob({
        messageId: job.data.messageId,
        isFinalAttempt: job.attemptsMade + 1 >= maxAttempts,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 50, duration: 1000 } }
  );

  const scheduledWorker = new Worker<{ scheduledMessageId: string }>(
    QUEUE_NAMES.SCHEDULED_MESSAGES,
    async (job) => {
      const maxAttempts = job.opts.attempts ?? 5;
      await processScheduledMessageJob({
        scheduledMessageId: job.data.scheduledMessageId,
        isFinalAttempt: job.attemptsMade + 1 >= maxAttempts,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 25, duration: 1000 } }
  );

  const inboundWebhookWorker = new Worker<MetaWebhookInboundPayload>(
    QUEUE_NAMES.WEBHOOKS,
    async (job) => {
      await processInboundWebhookMessage(job.data);
    },
    { connection, limiter: { max: 100, duration: 1000 } }
  );

  const statusWorker = new Worker<MetaWebhookStatusPayload>(
    QUEUE_NAMES.MESSAGE_STATUS,
    async (job) => {
      await processMessageStatusUpdate(job.data);
    },
    { connection, limiter: { max: 100, duration: 1000 } }
  );

  const campaignWorker = new Worker<{ campaignId: string }>(
    QUEUE_NAMES.CAMPAIGNS,
    async (job) => {
      await processCampaignLaunchJob({ campaignId: job.data.campaignId });
    },
    { connection, limiter: { max: 10, duration: 1000 } }
  );

  const campaignMessagesWorker = new Worker<{
    campaignId: string;
    recipientId: string;
  }>(
    QUEUE_NAMES.CAMPAIGN_MESSAGES,
    async (job) => {
      const maxAttempts = job.opts.attempts ?? 5;
      await processCampaignRecipientJob({
        campaignId: job.data.campaignId,
        recipientId: job.data.recipientId,
        isFinalAttempt: job.attemptsMade + 1 >= maxAttempts,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 20, duration: 1000 } }
  );

  const workflowWorker = new Worker<{
    executionId: string;
    startStepIndex?: number;
  }>(
    QUEUE_NAMES.WORKFLOWS,
    async (job) => {
      await processWorkflowRunJob({
        executionId: job.data.executionId,
        startStepIndex: job.data.startStepIndex,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 25, duration: 1000 } }
  );

  const workflowStepWorker = new Worker<{
    executionId: string;
    startStepIndex?: number;
  }>(
    QUEUE_NAMES.WORKFLOW_STEPS,
    async (job) => {
      await processWorkflowRunJob({
        executionId: job.data.executionId,
        startStepIndex: job.data.startStepIndex,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 25, duration: 1000 } }
  );

  const outboundWebhookWorker = new Worker<{
    deliveryRecordId: string;
  }>(
    QUEUE_NAMES.OUTBOUND_WEBHOOKS,
    async (job) => {
      const maxAttempts = job.opts.attempts ?? 5;
      await processOutboundWebhookDeliveryJob({
        deliveryRecordId: job.data.deliveryRecordId,
        isFinalAttempt: job.attemptsMade + 1 >= maxAttempts,
        throwOnRetryable: true,
      });
    },
    { connection, limiter: { max: 40, duration: 1000 } }
  );

  return [
    outboundWorker,
    scheduledWorker,
    inboundWebhookWorker,
    statusWorker,
    campaignWorker,
    campaignMessagesWorker,
    workflowWorker,
    workflowStepWorker,
    outboundWebhookWorker,
  ];
}
