import { UnrecoverableError } from "bullmq";
import type { ScheduledMessageStatus } from "@prisma/client";

import { resolveRecipientTemplateParameters } from "@/features/campaigns/services/campaign.helpers";
import { isServiceWindowActive } from "@/features/inbox/services/service-window.helpers";
import { recordOutboundMessageUsage } from "@/features/billing/services/usage-enforcement.service";
import { prisma } from "@/lib/prisma";
import {
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/server/integrations/whatsapp";

const SCHEDULED_STATUS_RANK: Record<ScheduledMessageStatus, number> = {
  DRAFT: 1,
  PENDING: 2,
  SCHEDULED: 2,
  QUEUED: 3,
  PROCESSING: 4,
  SENT: 5,
  DELIVERED: 6,
  READ: 7,
  FAILED: 8,
  CANCELLED: 9,
};

export function isValidScheduledStatusTransition(
  current: ScheduledMessageStatus,
  next: ScheduledMessageStatus
): boolean {
  if (current === next) return false;
  if (
    current === "FAILED" ||
    current === "CANCELLED" ||
    current === "READ"
  ) {
    return false;
  }
  if (next === "CANCELLED") {
    return (
      current === "DRAFT" ||
      current === "PENDING" ||
      current === "SCHEDULED" ||
      current === "QUEUED"
    );
  }
  if (next === "FAILED") {
    return current !== "DELIVERED";
  }
  return SCHEDULED_STATUS_RANK[next] > SCHEDULED_STATUS_RANK[current];
}

/**
 * Executes a persisted ScheduledMessage atomically through Meta Cloud API.
 * Enforces cancellation guard, consent/opt-out, 24h session window (for SESSION_REPLY),
 * template approval, idempotent metaMessageId check, and transient retry classification.
 */
export async function processScheduledMessageJob(params: {
  scheduledMessageId: string;
  isFinalAttempt?: boolean;
  throwOnRetryable?: boolean;
}): Promise<{
  claimed: boolean;
  status: ScheduledMessageStatus;
  metaMessageId?: string;
  error?: string;
}> {
  const claim = await prisma.scheduledMessage.updateMany({
    where: {
      id: params.scheduledMessageId,
      status: { in: ["PENDING", "SCHEDULED", "QUEUED"] },
      metaMessageId: null,
    },
    data: {
      status: "PROCESSING",
      attemptCount: { increment: 1 },
    },
  });

  if (claim.count === 0) {
    const existing = await prisma.scheduledMessage.findUnique({
      where: { id: params.scheduledMessageId },
      select: { status: true },
    });
    return {
      claimed: false,
      status: existing?.status ?? "CANCELLED",
    };
  }

  const scheduled = await prisma.scheduledMessage.findUnique({
    where: { id: params.scheduledMessageId },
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
      template: {
        include: { variables: true },
      },
    },
  });

  async function markPermanentFailure(
    code: string,
    message: string
  ): Promise<{ claimed: true; status: "FAILED"; error: string }> {
    await prisma.scheduledMessage.update({
      where: { id: params.scheduledMessageId },
      data: {
        status: "FAILED",
        errorCode: code,
        errorMessage: message,
        failedAt: new Date(),
      },
    });
    if (params.throwOnRetryable) {
      throw new UnrecoverableError(message);
    }
    return { claimed: true, status: "FAILED", error: message };
  }

  if (!scheduled || !scheduled.contact || scheduled.contact.deletedAt) {
    return markPermanentFailure(
      "CONTACT_NOT_FOUND",
      "Target contact no longer exists."
    );
  }

  const consentStatus = scheduled.contact.consents[0]?.status;
  if (consentStatus === "OPTED_OUT") {
    return markPermanentFailure(
      "OPTED_OUT",
      "Contact opted out from WhatsApp messaging."
    );
  }

  let accountId = scheduled.whatsappAccountId;
  if (!accountId) {
    const fallback = await prisma.whatsAppAccount.findFirst({
      where: {
        organizationId: scheduled.organizationId,
        status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    accountId = fallback?.id ?? null;
  }

  if (!accountId) {
    return markPermanentFailure(
      "NOT_CONFIGURED",
      "No active WhatsApp Business Account is configured for this message."
    );
  }

  let delivery;
  if (scheduled.messageType === "TEMPLATE") {
    if (!scheduled.template) {
      return markPermanentFailure(
        "TEMPLATE_MISSING",
        "Referenced WhatsApp template no longer exists."
      );
    }
    if (scheduled.template.status !== "APPROVED") {
      return markPermanentFailure(
        "TEMPLATE_UNAPPROVED",
        `Template "${scheduled.template.name}" is ${scheduled.template.status} and must be APPROVED by Meta.`
      );
    }
    if (
      scheduled.template.whatsappAccountId &&
      scheduled.template.whatsappAccountId !== accountId
    ) {
      return markPermanentFailure(
        "ACCOUNT_MISMATCH",
        "Selected WhatsApp account does not own the selected template."
      );
    }
    if (
      scheduled.template.category === "MARKETING" &&
      consentStatus !== "OPTED_IN"
    ) {
      return markPermanentFailure(
        "CONSENT_REQUIRED",
        "Marketing template messages require explicit WhatsApp OPTED_IN consent."
      );
    }

    const rawMap = (scheduled.variableMappings ?? {}) as Record<string, string>;
    const varKeys = scheduled.template.variables.map((v) => v.key);
    const mappingsArr = Object.entries(rawMap).map(([variableKey, sourceField]) => ({
      variableKey,
      sourceField,
      defaultValue:
        scheduled.template?.variables.find(
          (v) => v.key.replace(/[{}]/g, "") === variableKey.replace(/[{}]/g, "")
        )?.sampleValue ?? undefined,
    }));

    const paramsList = resolveRecipientTemplateParameters(
      varKeys,
      mappingsArr,
      scheduled.contact
    );

    delivery = await sendWhatsAppTemplateMessage({
      organizationId: scheduled.organizationId,
      whatsappAccountId: accountId,
      toNormalizedPhone: scheduled.contact.normalizedPhoneNumber,
      templateName: scheduled.template.name,
      languageCode: scheduled.template.language,
      bodyParameters: paramsList.length > 0 ? paramsList : undefined,
    });
  } else {
    // SESSION_REPLY enforces active 24h customer service window
    const latestConv = await prisma.conversation.findFirst({
      where: {
        organizationId: scheduled.organizationId,
        contactId: scheduled.contactId!,
      },
      orderBy: { lastIncomingMessageAt: "desc" },
      select: { lastIncomingMessageAt: true },
    });

    if (!isServiceWindowActive(latestConv?.lastIncomingMessageAt ?? null)) {
      return markPermanentFailure(
        "WINDOW_EXPIRED",
        "24-hour customer service window closed; use an approved template instead."
      );
    }

    delivery = await sendWhatsAppTextMessage({
      organizationId: scheduled.organizationId,
      whatsappAccountId: accountId,
      toNormalizedPhone: scheduled.contact.normalizedPhoneNumber,
      body: scheduled.content,
    });
  }

  if (delivery.configured && !delivery.error && delivery.metaMessageId) {
    const now = new Date();
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: {
        status: "SENT",
        sentAt: now,
        processedAt: now,
        metaMessageId: delivery.metaMessageId,
        errorCode: null,
        errorMessage: null,
      },
    });
    await recordOutboundMessageUsage({
      organizationId: scheduled.organizationId,
      idempotencyKey: `sch:${scheduled.id}`,
    });
    return {
      claimed: true,
      status: "SENT",
      metaMessageId: delivery.metaMessageId,
    };
  }

  if (delivery.retryable && params.throwOnRetryable && !params.isFinalAttempt) {
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: {
        status: "QUEUED",
        errorCode: delivery.errorCode ?? "TRANSIENT",
        errorMessage: delivery.error ?? "Transient Meta API failure; retrying.",
      },
    });
    throw new Error(delivery.error ?? "Transient scheduled dispatch failure");
  }

  return markPermanentFailure(
    delivery.errorCode ?? "PROVIDER_ERROR",
    delivery.error ?? "Meta Cloud API did not confirm delivery."
  );
}
