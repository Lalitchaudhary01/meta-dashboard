import type {
  CampaignRecipientStatus,
  MessageStatus,
  Prisma,
  ScheduledMessageStatus,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  isValidCampaignRecipientTransition,
  recalculateCampaignAnalyticsAndState,
} from "@/server/queue/campaign-execution.service";
import { isValidScheduledStatusTransition } from "@/server/queue/scheduled-execution.service";
import { dispatchWorkflowTriggerEvent } from "@/server/queue/workflow-execution.service";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import { invalidateAnalyticsCache } from "@/features/analytics/services/analytics.server.service";
import { recordInboundMessageUsage } from "@/features/billing/services/usage-enforcement.service";
import { getWhatsAppEnvStatus } from "../meta/meta-whatsapp.config";
import { mapInboundWebhookMessage } from "../meta/meta-whatsapp.mapper";
import type {
  MetaWebhookInboundMessage,
  MetaWebhookStatusEvent,
} from "../meta/meta-whatsapp.types";
import { normalizePhoneE164 } from "./whatsapp-api.service";

const STATUS_RANK: Record<MessageStatus, number> = {
  QUEUED: 1,
  PROCESSING: 2,
  SENT: 3,
  DELIVERED: 4,
  READ: 5,
  FAILED: 6,
};

export function isValidMessageStatusTransition(
  current: MessageStatus,
  next: MessageStatus
): boolean {
  if (current === next) return false;
  if (current === "FAILED" || current === "READ") return false;
  if (next === "FAILED") {
    return current !== "DELIVERED";
  }
  return STATUS_RANK[next] > STATUS_RANK[current];
}

export function parseProviderUnixTimestamp(ts?: string): Date {
  const num = Number(ts);
  if (Number.isFinite(num) && num > 0) {
    return new Date(num * 1000);
  }
  return new Date();
}

export function splitCountryAndPhone(
  rawFromDigits: string,
  defaultCountryCode = "+91"
): { countryCode: string; phone: string; normalized: string } {
  const digits = rawFromDigits.replace(/[^\d]/g, "");
  if (!digits) {
    return { countryCode: defaultCountryCode, phone: "", normalized: "" };
  }
  const normalized = `+${digits}`;
  const defaultCodeDigits = defaultCountryCode.replace(/[^\d]/g, "");
  if (
    defaultCodeDigits &&
    digits.startsWith(defaultCodeDigits) &&
    digits.length > defaultCodeDigits.length + 6
  ) {
    return {
      countryCode: `+${defaultCodeDigits}`,
      phone: digits.slice(defaultCodeDigits.length),
      normalized,
    };
  }
  if (digits.length > 10) {
    const codeLen = digits.length - 10;
    return {
      countryCode: `+${digits.slice(0, codeLen)}`,
      phone: digits.slice(codeLen),
      normalized,
    };
  }
  return {
    countryCode: defaultCountryCode,
    phone: digits,
    normalized: normalizePhoneE164(defaultCountryCode, digits),
  };
}

export async function resolveWhatsAppAccountFromWebhook(params: {
  wabaId: string;
  phoneNumberId?: string;
}) {
  if (params.phoneNumberId) {
    const phoneMatch = await prisma.whatsAppPhoneNumber.findFirst({
      where: { phoneNumberId: params.phoneNumberId },
      include: { whatsappAccount: true },
    });
    if (phoneMatch) {
      return phoneMatch.whatsappAccount;
    }
  }

  return prisma.whatsAppAccount.findFirst({
    where: { wabaId: params.wabaId },
  });
}

/**
 * Resolves the owning organization (and optional WhatsAppAccount) for an incoming
 * webhook entry, falling back to the active workspace organization when the event
 * matches the environment-configured WABA or Phone Number ID before UI onboarding.
 */
export async function resolveWebhookTargetAccount(params: {
  wabaId?: string;
  phoneNumberId?: string;
}): Promise<{ organizationId: string; whatsappAccountId?: string } | null> {
  if (params.wabaId || params.phoneNumberId) {
    const account = await resolveWhatsAppAccountFromWebhook({
      wabaId: params.wabaId ?? "",
      phoneNumberId: params.phoneNumberId,
    });
    if (account) {
      return {
        organizationId: account.organizationId,
        whatsappAccountId: account.id,
      };
    }
  }

  const envWabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const envPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const matchesEnvWaba = Boolean(envWabaId && params.wabaId === envWabaId);
  const matchesEnvPhone = Boolean(
    envPhoneNumberId && params.phoneNumberId === envPhoneNumberId
  );

  if (!matchesEnvWaba && !matchesEnvPhone) {
    return null;
  }

  const org =
    (await prisma.organization.findFirst({
      where: { slug: "connectflow-dev", status: "ACTIVE" },
      select: { id: true },
    })) ??
    (await prisma.organization.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }));

  return org ? { organizationId: org.id } : null;
}

export async function processInboundWebhookMessage(params: {
  organizationId: string;
  whatsappAccountId?: string;
  eventId?: string;
  contactName?: string;
  message: MetaWebhookInboundMessage;
}) {
  const existing = await prisma.message.findFirst({
    where: {
      organizationId: params.organizationId,
      metaMessageId: params.message.id,
    },
    select: { id: true, conversationId: true },
  });
  if (existing) {
    if (params.eventId) {
      await prisma.webhookEvent.updateMany({
        where: { id: params.eventId, processedAt: null },
        data: { processedAt: new Date() },
      });
    }
    return { duplicate: true, messageId: existing.id };
  }

  const envStatus = getWhatsAppEnvStatus();
  const parsedPhone = splitCountryAndPhone(
    params.message.from,
    envStatus.defaultCountryCode
  );
  if (!parsedPhone.normalized) {
    throw new Error("Inbound webhook message lacks a valid sender phone number.");
  }

  const providerTime = parseProviderUnixTimestamp(params.message.timestamp);
  const mapped = mapInboundWebhookMessage(params.message);
  const serviceWindowExpiresAt = new Date(
    providerTime.getTime() + 24 * 60 * 60 * 1000
  );

  const result = await prisma.$transaction(async (tx) => {
    let contact = await tx.contact.findFirst({
      where: {
        organizationId: params.organizationId,
        normalizedPhoneNumber: parsedPhone.normalized,
        deletedAt: null,
      },
    });

    if (!contact) {
      const displayName =
        params.contactName?.trim() || parsedPhone.normalized;
      const parts = displayName.split(/\s+/);
      contact = await tx.contact.create({
        data: {
          organizationId: params.organizationId,
          firstName: parts[0] ?? displayName,
          lastName: parts.slice(1).join(" ") || null,
          fullName: displayName,
          countryCode: parsedPhone.countryCode,
          phoneNumber: parsedPhone.phone,
          normalizedPhoneNumber: parsedPhone.normalized,
          source: "Inbound WhatsApp",
          status: "NEW",
          lastInteractionAt: providerTime,
        },
      });
      await tx.contactConsent.create({
        data: {
          contactId: contact.id,
          channel: "WHATSAPP",
          purpose: "customer_service_and_messaging",
          status: "OPTED_IN",
          source: "Inbound WhatsApp Message",
          consentedAt: providerTime,
        },
      });
    } else {
      await tx.contact.update({
        where: { id: contact.id },
        data: { lastInteractionAt: providerTime },
      });
    }

    let conversation = await tx.conversation.findFirst({
      where: {
        organizationId: params.organizationId,
        contactId: contact.id,
      },
    });

    let conversationCreated = false;
    if (!conversation) {
      conversationCreated = true;
      conversation = await tx.conversation.create({
        data: {
          organizationId: params.organizationId,
          whatsappAccountId: params.whatsappAccountId,
          contactId: contact.id,
          status: "OPEN",
          unreadCount: 1,
          lastMessagePreview: mapped.content.slice(0, 140),
          lastMessageAt: providerTime,
          lastIncomingMessageAt: providerTime,
          serviceWindowExpiresAt,
        },
      });
    } else {
      await tx.conversation.update({
        where: { id: conversation.id },
        data: {
          whatsappAccountId:
            conversation.whatsappAccountId ?? params.whatsappAccountId,
          status: conversation.status === "CLOSED" ? "OPEN" : conversation.status,
          unreadCount: { increment: 1 },
          lastMessagePreview: mapped.content.slice(0, 140),
          lastMessageAt: providerTime,
          lastIncomingMessageAt: providerTime,
          serviceWindowExpiresAt,
        },
      });
    }

    const msg = await tx.message.create({
      data: {
        organizationId: params.organizationId,
        conversationId: conversation.id,
        contactId: contact.id,
        whatsappAccountId: params.whatsappAccountId,
        direction: "INBOUND",
        type: mapped.type,
        content: mapped.content,
        interactivePayload: mapped.interactivePayload as Prisma.InputJsonValue | undefined,
        metaMessageId: params.message.id,
        status: "DELIVERED",
        deliveredAt: providerTime,
        createdAt: providerTime,
      },
    });

    if (mapped.attachment) {
      await tx.messageAttachment.create({
        data: {
          messageId: msg.id,
          fileName: mapped.attachment.fileName,
          mimeType: mapped.attachment.mimeType,
          fileSize: BigInt(0),
          storageKey: mapped.attachment.storageKey,
          mediaType: mapped.attachment.mediaType,
          caption: mapped.attachment.caption,
        },
      });
    }

    await tx.messageStatusEvent.create({
      data: {
        messageId: msg.id,
        status: "DELIVERED",
        rawTimestamp: providerTime,
      },
    });

    if (params.eventId) {
      await tx.webhookEvent.updateMany({
        where: { id: params.eventId },
        data: { processedAt: new Date() },
      });
    }

    return {
      messageId: msg.id,
      conversationId: conversation.id,
      conversationCreated,
      contactId: contact.id,
      content: mapped.content,
    };
  });

  if (result.conversationCreated) {
    void dispatchConnectFlowEvent({
      organizationId: params.organizationId,
      eventType: "conversation.created",
      externalEventId: `conv:${result.conversationId}:created`,
      data: {
        conversationId: result.conversationId,
        contactId: result.contactId,
      },
    }).catch(() => {});
  }

  void dispatchConnectFlowEvent({
    organizationId: params.organizationId,
    eventType: "message.received",
    externalEventId: `inbound:${params.message.id}`,
    data: {
      messageId: result.messageId,
      conversationId: result.conversationId,
      contactId: result.contactId,
      content: result.content,
      providerMessageId: params.message.id,
    },
  }).catch(() => {});

  void dispatchWorkflowTriggerEvent({
    organizationId: params.organizationId,
    triggerType: "INBOUND_MESSAGE_RECEIVED",
    triggerEventId: `inbound:${params.message.id}`,
    contactId: result.contactId,
    conversationId: result.conversationId,
    messageContent: result.content,
  }).catch(() => {});

  invalidateAnalyticsCache(params.organizationId);
  void recordInboundMessageUsage({
    organizationId: params.organizationId,
    idempotencyKey: `in:${result.messageId}`,
  }).catch(() => {});

  return {
    duplicate: false,
    messageId: result.messageId,
    conversationId: result.conversationId,
  };
}

export async function applyMetaStatusWebhookUpdate(params: {
  organizationId: string;
  eventId?: string;
  statusEvent: MetaWebhookStatusEvent;
}): Promise<{
  updated: boolean;
  messageId?: string;
  campaignRecipientId?: string;
  scheduledMessageId?: string;
}> {
  const statusMap: Record<string, MessageStatus | undefined> = {
    sent: "SENT",
    delivered: "DELIVERED",
    read: "READ",
    failed: "FAILED",
  };
  const nextStatus = statusMap[params.statusEvent.status.toLowerCase()];
  if (!nextStatus) {
    return { updated: false };
  }

  const eventTime = parseProviderUnixTimestamp(params.statusEvent.timestamp);
  const firstError = params.statusEvent.errors?.[0];
  const errCode =
    firstError?.code !== undefined ? String(firstError.code) : undefined;
  const errTitleOrMsg = firstError?.title ?? firstError?.message;
  const errDetails = firstError?.error_data?.details;
  const errMessage =
    errTitleOrMsg && errDetails && errDetails !== errTitleOrMsg
      ? `${errTitleOrMsg}: ${errDetails}`
      : errDetails ?? errTitleOrMsg;

  const [message, campaignRecipient, scheduledMessage, scheduledRecipient] =
    await Promise.all([
      prisma.message.findFirst({
        where: {
          organizationId: params.organizationId,
          metaMessageId: params.statusEvent.id,
        },
      }),
      prisma.campaignRecipient.findFirst({
        where: {
          metaMessageId: params.statusEvent.id,
          campaign: { organizationId: params.organizationId },
        },
      }),
      prisma.scheduledMessage.findFirst({
        where: {
          organizationId: params.organizationId,
          metaMessageId: params.statusEvent.id,
        },
      }),
      prisma.scheduledMessageRecipient.findFirst({
        where: {
          metaMessageId: params.statusEvent.id,
          scheduledMessage: { organizationId: params.organizationId },
        },
      }),
    ]);

  let updatedAny = false;
  const statusToWebhookEvent: Partial<
    Record<
      MessageStatus,
      "message.sent" | "message.delivered" | "message.read" | "message.failed"
    >
  > = {
    SENT: "message.sent",
    DELIVERED: "message.delivered",
    READ: "message.read",
    FAILED: "message.failed",
  };
  const whEvent = statusToWebhookEvent[nextStatus];

  if (message && isValidMessageStatusTransition(message.status, nextStatus)) {
    await prisma.$transaction([
      prisma.message.update({
        where: { id: message.id },
        data: {
          status: nextStatus,
          sentAt:
            nextStatus === "SENT" && !message.sentAt ? eventTime : message.sentAt,
          deliveredAt:
            nextStatus === "DELIVERED" ? eventTime : message.deliveredAt,
          readAt: nextStatus === "READ" ? eventTime : message.readAt,
          errorCode: errCode ?? message.errorCode,
          errorMessage: errMessage ?? message.errorMessage,
        },
      }),
      prisma.messageStatusEvent.create({
        data: {
          messageId: message.id,
          status: nextStatus,
          rawTimestamp: eventTime,
          errorCode: errCode,
          errorMessage: errMessage,
        },
      }),
    ]);
    updatedAny = true;

    if (whEvent) {
      void dispatchConnectFlowEvent({
        organizationId: params.organizationId,
        eventType: whEvent,
        externalEventId: `msg:${message.id}:${whEvent}:${params.statusEvent.id}`,
        data: {
          messageId: message.id,
          conversationId: message.conversationId,
          contactId: message.contactId,
          metaMessageId: params.statusEvent.id,
          status: nextStatus,
          errorCode: errCode ?? null,
          errorMessage: errMessage ?? null,
          timestamp: eventTime.toISOString(),
        },
      }).catch(() => {});
    }
  }

  if (campaignRecipient) {
    const nextRecipientStatus = nextStatus as CampaignRecipientStatus;
    if (
      isValidCampaignRecipientTransition(
        campaignRecipient.status,
        nextRecipientStatus
      )
    ) {
      await prisma.campaignRecipient.update({
        where: { id: campaignRecipient.id },
        data: {
          status: nextRecipientStatus,
          sentAt:
            nextRecipientStatus === "SENT" && !campaignRecipient.sentAt
              ? eventTime
              : campaignRecipient.sentAt,
          deliveredAt:
            nextRecipientStatus === "DELIVERED"
              ? eventTime
              : campaignRecipient.deliveredAt,
          readAt:
            nextRecipientStatus === "READ" ? eventTime : campaignRecipient.readAt,
          failedAt:
            nextRecipientStatus === "FAILED"
              ? eventTime
              : campaignRecipient.failedAt,
          errorCode: errCode ?? campaignRecipient.errorCode,
          errorMessage: errMessage ?? campaignRecipient.errorMessage,
        },
      });
      await recalculateCampaignAnalyticsAndState(campaignRecipient.campaignId);
      updatedAny = true;
    }
  }

  if (scheduledMessage) {
    const nextScheduledStatus = nextStatus as ScheduledMessageStatus;
    if (
      isValidScheduledStatusTransition(
        scheduledMessage.status,
        nextScheduledStatus
      )
    ) {
      await prisma.scheduledMessage.update({
        where: { id: scheduledMessage.id },
        data: {
          status: nextScheduledStatus,
          sentAt:
            nextScheduledStatus === "SENT" && !scheduledMessage.sentAt
              ? eventTime
              : scheduledMessage.sentAt,
          deliveredAt:
            nextScheduledStatus === "DELIVERED"
              ? eventTime
              : scheduledMessage.deliveredAt,
          readAt:
            nextScheduledStatus === "READ"
              ? eventTime
              : scheduledMessage.readAt,
          failedAt:
            nextScheduledStatus === "FAILED"
              ? eventTime
              : scheduledMessage.failedAt,
          errorCode: errCode ?? scheduledMessage.errorCode,
          errorMessage: errMessage ?? scheduledMessage.errorMessage,
        },
      });
      updatedAny = true;
    }
  }

  if (
    scheduledRecipient &&
    isValidMessageStatusTransition(scheduledRecipient.status, nextStatus)
  ) {
    await prisma.scheduledMessageRecipient.update({
      where: { id: scheduledRecipient.id },
      data: {
        status: nextStatus,
        sentAt:
          nextStatus === "SENT" && !scheduledRecipient.sentAt
            ? eventTime
            : scheduledRecipient.sentAt,
        deliveredAt:
          nextStatus === "DELIVERED" ? eventTime : scheduledRecipient.deliveredAt,
        readAt: nextStatus === "READ" ? eventTime : scheduledRecipient.readAt,
        failedAt:
          nextStatus === "FAILED" ? eventTime : scheduledRecipient.failedAt,
        errorCode: errCode ?? scheduledRecipient.errorCode,
        errorMessage: errMessage ?? scheduledRecipient.errorMessage,
      },
    });
    updatedAny = true;

    if (whEvent) {
      void dispatchConnectFlowEvent({
        organizationId: params.organizationId,
        eventType: whEvent,
        externalEventId: `sch_rec:${scheduledRecipient.id}:${whEvent}:${params.statusEvent.id}`,
        data: {
          scheduledMessageId: scheduledRecipient.scheduledMessageId,
          contactId: scheduledRecipient.contactId,
          metaMessageId: params.statusEvent.id,
          status: nextStatus,
          errorCode: errCode ?? null,
          errorMessage: errMessage ?? null,
          timestamp: eventTime.toISOString(),
        },
      }).catch(() => {});
    }
  }

  if (params.eventId) {
    await prisma.webhookEvent.updateMany({
      where: { id: params.eventId, processedAt: null },
      data: { processedAt: new Date() },
    });
  }

  if (updatedAny) {
    invalidateAnalyticsCache(params.organizationId);
  }

  return {
    updated: updatedAny,
    messageId: message?.id,
    campaignRecipientId: campaignRecipient?.id,
    scheduledMessageId: scheduledMessage?.id,
  };
}
