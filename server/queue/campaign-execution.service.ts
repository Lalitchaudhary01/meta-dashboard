import { UnrecoverableError } from "bullmq";
import type { CampaignRecipientStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { sendWhatsAppTemplateMessage } from "@/server/integrations/whatsapp";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";
import { dispatchWorkflowTriggerEvent } from "@/server/queue/workflow-execution.service";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import { recordOutboundMessageUsage } from "@/features/billing/services/usage-enforcement.service";

/**
 * Pure monotonic status guard for campaign recipient webhook/worker transitions.
 */
const CAMPAIGN_RECIPIENT_RANK: Record<CampaignRecipientStatus, number> = {
  PENDING: 1,
  QUEUED: 2,
  PROCESSING: 3,
  SENT: 4,
  DELIVERED: 5,
  READ: 6,
  FAILED: 7,
  SKIPPED: 8,
};

export function isValidCampaignRecipientTransition(
  current: CampaignRecipientStatus,
  next: CampaignRecipientStatus
): boolean {
  if (current === next) return false;
  if (current === "FAILED" || current === "SKIPPED" || current === "READ") {
    return false;
  }
  if (next === "FAILED") {
    return current !== "DELIVERED";
  }
  if (next === "SKIPPED") {
    return current === "PENDING" || current === "QUEUED" || current === "PROCESSING";
  }
  return CAMPAIGN_RECIPIENT_RANK[next] > CAMPAIGN_RECIPIENT_RANK[current];
}

export async function recalculateCampaignAnalyticsAndState(
  campaignId: string
): Promise<{
  totalTargeted: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedCount: number;
  pendingCount: number;
  queuedCount: number;
  processingCount: number;
}> {
  const recipients = await prisma.campaignRecipient.findMany({
    where: { campaignId },
    select: {
      status: true,
      sentAt: true,
      deliveredAt: true,
      readAt: true,
    },
  });

  const totalTargeted = recipients.length;
  let sentCount = 0;
  let deliveredCount = 0;
  let readCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let pendingCount = 0;
  let queuedCount = 0;
  let processingCount = 0;

  for (const r of recipients) {
    // Distinct counts: SENT means Meta accepted it (`sentAt`), DELIVERED (`deliveredAt`), READ (`readAt`)
    if (r.sentAt !== null || r.status === "SENT" || r.status === "DELIVERED" || r.status === "READ") {
      sentCount += 1;
    }
    if (r.deliveredAt !== null || r.status === "DELIVERED" || r.status === "READ") {
      deliveredCount += 1;
    }
    if (r.readAt !== null || r.status === "READ") {
      readCount += 1;
    }
    if (r.status === "FAILED") failedCount += 1;
    if (r.status === "SKIPPED") skippedCount += 1;
    if (r.status === "PENDING") pendingCount += 1;
    if (r.status === "QUEUED") queuedCount += 1;
    if (r.status === "PROCESSING") processingCount += 1;
  }

  await prisma.campaignAnalytics.upsert({
    where: { campaignId },
    create: {
      campaignId,
      totalTargeted,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      skippedCount,
    },
    update: {
      totalTargeted,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      skippedCount,
    },
  });

  const remainingActive = pendingCount + queuedCount + processingCount;
  if (remainingActive === 0) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });

    if (
      campaign &&
      (campaign.status === "PROCESSING" ||
        campaign.status === "QUEUED" ||
        campaign.status === "RUNNING")
    ) {
      const nextStatus =
        sentCount === 0 && failedCount > 0 ? "FAILED" : "COMPLETED";
      const campaignMeta = await prisma.campaign.findUnique({
        where: { id: campaignId },
        select: { organizationId: true },
      });
      await prisma.$transaction([
        prisma.campaign.update({
          where: { id: campaignId },
          data: {
            status: nextStatus,
            completedAt: new Date(),
          },
        }),
        prisma.campaignEvent.create({
          data: {
            campaignId,
            title:
              nextStatus === "FAILED"
                ? "Campaign failed"
                : "Campaign dispatch completed",
            description: `Sent: ${sentCount}, Failed: ${failedCount}, Skipped: ${skippedCount}.`,
          },
        }),
      ]);
      if (nextStatus === "COMPLETED" && campaignMeta) {
        void dispatchWorkflowTriggerEvent({
          organizationId: campaignMeta.organizationId,
          triggerType: "CAMPAIGN_COMPLETED",
          triggerEventId: `cmp:${campaignId}:completed`,
          campaignId,
        }).catch(() => {});

        void dispatchConnectFlowEvent({
          organizationId: campaignMeta.organizationId,
          eventType: "campaign.completed",
          externalEventId: `cmp:${campaignId}:completed`,
          data: {
            campaignId,
            sentCount,
            failedCount,
            skippedCount,
            totalTargeted,
          },
        }).catch(() => {});
      } else if (nextStatus === "FAILED" && campaignMeta) {
        void dispatchConnectFlowEvent({
          organizationId: campaignMeta.organizationId,
          eventType: "campaign.failed",
          externalEventId: `cmp:${campaignId}:failed`,
          data: {
            campaignId,
            sentCount,
            failedCount,
            skippedCount,
            totalTargeted,
          },
        }).catch(() => {});
      }
    }
  }

  return {
    totalTargeted,
    sentCount,
    deliveredCount,
    readCount,
    failedCount,
    skippedCount,
    pendingCount,
    queuedCount,
    processingCount,
  };
}

/**
 * Orchestrates campaign dispatch: transitions SCHEDULED/QUEUED -> PROCESSING,
 * moves PENDING recipients to QUEUED, and enqueues throttled per-recipient BullMQ jobs.
 */
export async function processCampaignLaunchJob(params: {
  campaignId: string;
}): Promise<{
  claimed: boolean;
  enqueuedRecipients: number;
  skippedReason?: string;
}> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.campaignId },
    select: {
      id: true,
      organizationId: true,
      status: true,
      scheduledAt: true,
    },
  });

  if (!campaign) {
    return { claimed: false, enqueuedRecipients: 0, skippedReason: "NOT_FOUND" };
  }

  if (
    campaign.status === "DRAFT" ||
    campaign.status === "PAUSED" ||
    campaign.status === "CANCELLED" ||
    campaign.status === "COMPLETED"
  ) {
    return {
      claimed: false,
      enqueuedRecipients: 0,
      skippedReason: `CAMPAIGN_${campaign.status}`,
    };
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      status: "PROCESSING",
      startedAt: new Date(),
    },
  });

  void dispatchConnectFlowEvent({
    organizationId: campaign.organizationId,
    eventType: "campaign.started",
    externalEventId: `cmp:${campaign.id}:started`,
    data: { campaignId: campaign.id },
  }).catch(() => {});

  await prisma.campaignRecipient.updateMany({
    where: { campaignId: campaign.id, status: "PENDING" },
    data: { status: "QUEUED" },
  });

  const queuedRecipients = await prisma.campaignRecipient.findMany({
    where: {
      campaignId: campaign.id,
      status: "QUEUED",
      metaMessageId: null,
    },
    select: { id: true, attemptCount: true },
    orderBy: { createdAt: "asc" },
  });

  if (queuedRecipients.length === 0) {
    await recalculateCampaignAnalyticsAndState(campaign.id);
    return { claimed: true, enqueuedRecipients: 0 };
  }

  let enqueued = 0;
  for (let i = 0; i < queuedRecipients.length; i += 1) {
    const rec = queuedRecipients[i];
    if (isRedisConfigured()) {
      const enq = await enqueueIdempotentJob(
        QUEUE_NAMES.CAMPAIGN_MESSAGES,
        "send-campaign-recipient",
        { campaignId: campaign.id, recipientId: rec.id },
        `cmp:${campaign.id}:rcp:${rec.id}:a${rec.attemptCount}`,
        {
          // Stagger dispatch modestly to respect Meta throughput tiers alongside worker limiter
          delay: Math.min(i * 50, 30_000),
        }
      );
      if (enq.enqueued) {
        enqueued += 1;
      }
    }
  }

  return { claimed: true, enqueuedRecipients: enqueued };
}

/**
 * Processes a single campaign recipient idempotently with duplicate-send prevention,
 * live pause/cancel checks, consent verification, and retry vs permanent failure handling.
 */
export async function processCampaignRecipientJob(params: {
  campaignId: string;
  recipientId: string;
  isFinalAttempt?: boolean;
  throwOnRetryable?: boolean;
}): Promise<{
  status:
    | "SENT"
    | "FAILED"
    | "SKIPPED"
    | "PAUSED"
    | "ALREADY_PROCESSED";
  metaMessageId?: string;
  error?: string;
  retryable?: boolean;
}> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.campaignId },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          language: true,
          status: true,
          whatsappAccountId: true,
        },
      },
    },
  });

  if (!campaign || campaign.status === "CANCELLED") {
    await prisma.campaignRecipient.updateMany({
      where: {
        id: params.recipientId,
        campaignId: params.campaignId,
        status: { in: ["PENDING", "QUEUED"] },
        metaMessageId: null,
      },
      data: {
        status: "SKIPPED",
        skippedAt: new Date(),
        errorCode: "CAMPAIGN_CANCELLED",
        errorMessage: "Campaign was cancelled before message dispatch.",
      },
    });
    if (campaign) {
      await recalculateCampaignAnalyticsAndState(campaign.id);
    }
    return { status: "SKIPPED" };
  }

  if (campaign.status === "PAUSED") {
    return { status: "PAUSED" };
  }

  // Atomic idempotent claim preventing double-sends
  const claim = await prisma.campaignRecipient.updateMany({
    where: {
      id: params.recipientId,
      campaignId: params.campaignId,
      status: { in: ["PENDING", "QUEUED"] },
      metaMessageId: null,
    },
    data: {
      status: "PROCESSING",
      processingStartedAt: new Date(),
      attemptCount: { increment: 1 },
    },
  });

  if (claim.count === 0) {
    return { status: "ALREADY_PROCESSED" };
  }

  const recipient = await prisma.campaignRecipient.findUnique({
    where: { id: params.recipientId },
    include: {
      contact: {
        include: {
          consents: {
            where: { channel: "WHATSAPP" },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
  });

  if (!recipient || !recipient.contact || recipient.contact.deletedAt) {
    await prisma.campaignRecipient.update({
      where: { id: params.recipientId },
      data: {
        status: "SKIPPED",
        skippedAt: new Date(),
        errorCode: "CONTACT_MISSING",
        errorMessage: "Contact was removed before campaign dispatch.",
      },
    });
    await recalculateCampaignAnalyticsAndState(campaign.id);
    return { status: "SKIPPED" };
  }

  const consentStatus = recipient.contact.consents[0]?.status;
  if (
    consentStatus === "OPTED_OUT" ||
    (campaign.category !== "UTILITY" && consentStatus !== "OPTED_IN")
  ) {
    const skipMsg =
      consentStatus === "OPTED_OUT"
        ? "Contact opted out prior to dispatch."
        : "Contact does not have active WhatsApp marketing opt-in consent.";
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "SKIPPED",
        skippedAt: new Date(),
        errorCode: "CONSENT_BLOCKED",
        errorMessage: skipMsg,
      },
    });
    await recalculateCampaignAnalyticsAndState(campaign.id);
    return { status: "SKIPPED", error: skipMsg };
  }

  if (!campaign.whatsappAccountId || !campaign.template) {
    const errText =
      "Campaign is missing an active WhatsApp Business Account or template.";
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        errorCode: "NOT_CONFIGURED",
        errorMessage: errText,
      },
    });
    await recalculateCampaignAnalyticsAndState(campaign.id);
    if (params.throwOnRetryable) {
      throw new UnrecoverableError(errText);
    }
    return { status: "FAILED", error: errText, retryable: false };
  }

  if (campaign.template.status !== "APPROVED") {
    const errText = `Template "${campaign.template.name}" is ${campaign.template.status} and not APPROVED by Meta.`;
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        errorCode: "UNAPPROVED_TEMPLATE",
        errorMessage: errText,
      },
    });
    await recalculateCampaignAnalyticsAndState(campaign.id);
    if (params.throwOnRetryable) {
      throw new UnrecoverableError(errText);
    }
    return { status: "FAILED", error: errText, retryable: false };
  }

  const bodyParameters = Array.isArray(recipient.templateVariables)
    ? (recipient.templateVariables as unknown[]).map((v) => String(v ?? ""))
    : [];

  const delivery = await sendWhatsAppTemplateMessage({
    organizationId: campaign.organizationId,
    whatsappAccountId: campaign.whatsappAccountId,
    toNormalizedPhone: recipient.phoneNumber,
    templateName: campaign.template.name,
    languageCode: campaign.template.language,
    bodyParameters: bodyParameters.length > 0 ? bodyParameters : undefined,
  });

  if (delivery.configured && !delivery.error && delivery.metaMessageId) {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        metaMessageId: delivery.metaMessageId,
        errorCode: null,
        errorMessage: null,
      },
    });
    await recalculateCampaignAnalyticsAndState(campaign.id);
    await recordOutboundMessageUsage({
      organizationId: campaign.organizationId,
      idempotencyKey: `cmp:${recipient.id}`,
    });
    return { status: "SENT", metaMessageId: delivery.metaMessageId };
  }

  // Transient error with remaining attempts -> revert to QUEUED and rethrow for BullMQ backoff
  if (delivery.retryable && params.throwOnRetryable && !params.isFinalAttempt) {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "QUEUED",
        errorCode: delivery.errorCode ?? "TRANSIENT",
        errorMessage:
          delivery.error ?? "Transient Meta Cloud API failure; retrying.",
      },
    });
    throw new Error(delivery.error ?? "Transient campaign dispatch failure");
  }

  const errMsg =
    delivery.error ?? "Meta Cloud API did not return a confirmation message ID.";
  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: {
      status: "FAILED",
      failedAt: new Date(),
      errorCode: delivery.errorCode ?? "PROVIDER_ERROR",
      errorMessage: errMsg,
    },
  });
  await recalculateCampaignAnalyticsAndState(campaign.id);

  if (!delivery.retryable && params.throwOnRetryable) {
    throw new UnrecoverableError(errMsg);
  }

  return {
    status: "FAILED",
    error: errMsg,
    retryable: delivery.retryable,
  };
}
