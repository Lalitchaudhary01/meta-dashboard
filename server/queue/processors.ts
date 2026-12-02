import { Worker } from "bullmq";

import { prisma } from "@/lib/prisma";
import {
  getRedisConnection,
  isRedisConfigured,
  QUEUE_NAMES,
} from "@/server/queue";
import {
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/server/integrations/meta-whatsapp.service";

export interface MetaWebhookStatusPayload {
  organizationId: string;
  externalEventId: string;
  metaMessageId: string;
  status: "SENT" | "DELIVERED" | "READ" | "FAILED";
  timestampIso?: string;
  errorCode?: string;
  errorMessage?: string;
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
}

/**
 * Claims a scheduled message atomically so concurrent workers cannot double-send.
 */
export async function processScheduledMessageIdempotently(
  scheduledMessageId: string
): Promise<{ claimed: boolean; status: string }> {
  const claim = await prisma.scheduledMessage.updateMany({
    where: {
      id: scheduledMessageId,
      status: { in: ["PENDING", "QUEUED"] },
    },
    data: { status: "PROCESSING" },
  });

  if (claim.count === 0) {
    return { claimed: false, status: "ALREADY_CLAIMED_OR_FINISHED" };
  }

  const scheduled = await prisma.scheduledMessage.findUnique({
    where: { id: scheduledMessageId },
    include: { contact: true, template: true },
  });

  if (!scheduled || !scheduled.whatsappAccountId || !scheduled.contact) {
    await prisma.scheduledMessage.update({
      where: { id: scheduledMessageId },
      data: {
        status: "FAILED",
        errorMessage:
          "Missing connected WhatsApp Cloud API account or target contact.",
      },
    });
    return { claimed: true, status: "FAILED" };
  }

  const result =
    scheduled.messageType === "TEMPLATE" && scheduled.template
      ? await sendWhatsAppTemplateMessage({
          organizationId: scheduled.organizationId,
          whatsappAccountId: scheduled.whatsappAccountId,
          toNormalizedPhone: scheduled.contact.normalizedPhoneNumber,
          templateName: scheduled.template.name,
          languageCode: scheduled.template.language,
        })
      : await sendWhatsAppTextMessage({
          organizationId: scheduled.organizationId,
          whatsappAccountId: scheduled.whatsappAccountId,
          toNormalizedPhone: scheduled.contact.normalizedPhoneNumber,
          body: scheduled.content,
        });

  if (!result.configured || result.error) {
    await prisma.scheduledMessage.update({
      where: { id: scheduledMessageId },
      data: {
        status: "FAILED",
        errorMessage: result.error ?? "Meta Cloud API delivery failed.",
      },
    });
    return { claimed: true, status: "FAILED" };
  }

  await prisma.scheduledMessage.update({
    where: { id: scheduledMessageId },
    data: { status: "SENT", processedAt: new Date() },
  });

  return { claimed: true, status: "SENT" };
}

export async function processMessageStatusUpdate(
  payload: MetaWebhookStatusPayload
): Promise<void> {
  const message = await prisma.message.findFirst({
    where: {
      organizationId: payload.organizationId,
      metaMessageId: payload.metaMessageId,
    },
  });

  if (!message) return;

  const eventTime = payload.timestampIso
    ? new Date(payload.timestampIso)
    : new Date();

  await prisma.$transaction([
    prisma.message.update({
      where: { id: message.id },
      data: {
        status: payload.status,
        sentAt:
          payload.status === "SENT" && !message.sentAt
            ? eventTime
            : message.sentAt,
        deliveredAt:
          payload.status === "DELIVERED" ? eventTime : message.deliveredAt,
        readAt: payload.status === "READ" ? eventTime : message.readAt,
        errorCode: payload.errorCode ?? message.errorCode,
        errorMessage: payload.errorMessage ?? message.errorMessage,
      },
    }),
    prisma.messageStatusEvent.create({
      data: {
        messageId: message.id,
        status: payload.status,
        rawTimestamp: eventTime,
        errorCode: payload.errorCode,
        errorMessage: payload.errorMessage,
      },
    }),
  ]);
}

export function startBackgroundWorkers(): Worker[] {
  if (!isRedisConfigured()) {
    throw new Error("Cannot start BullMQ workers without REDIS_URL configured.");
  }
  const connection = getRedisConnection();

  const scheduledWorker = new Worker<{ scheduledMessageId: string }>(
    QUEUE_NAMES.SCHEDULED_MESSAGES,
    async (job) => {
      await processScheduledMessageIdempotently(job.data.scheduledMessageId);
    },
    { connection, limiter: { max: 25, duration: 1000 } }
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
      const campaign = await prisma.campaign.findUnique({
        where: { id: job.data.campaignId },
        include: {
          template: true,
          recipients: { where: { status: "QUEUED" }, take: 100 },
        },
      });
      if (!campaign || !campaign.whatsappAccountId || !campaign.template) {
        return;
      }

      for (const recipient of campaign.recipients) {
        const res = await sendWhatsAppTemplateMessage({
          organizationId: campaign.organizationId,
          whatsappAccountId: campaign.whatsappAccountId,
          toNormalizedPhone: recipient.phoneNumber,
          templateName: campaign.template.name,
          languageCode: campaign.template.language,
        });

        await prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: res.error
            ? { status: "FAILED", failedAt: new Date(), errorMessage: res.error }
            : {
                status: "SENT",
                sentAt: new Date(),
                metaMessageId: res.metaMessageId,
              },
        });
      }
    },
    { connection, limiter: { max: 20, duration: 1000 } }
  );

  return [scheduledWorker, statusWorker, campaignWorker];
}

