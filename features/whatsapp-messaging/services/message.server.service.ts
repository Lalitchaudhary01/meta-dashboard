import { MessageType } from "@prisma/client";

import { isServiceWindowActive } from "@/features/inbox/services/service-window.helpers";
import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";
import { processOutboundMessageJob } from "@/server/queue/processors";
import { assertCanSendOutboundMessage } from "@/features/billing/services/usage-enforcement.service";
import {
  createQueuedOutboundMessageRecord,
  findConversationForMessaging,
  findFallbackWhatsAppAccountId,
  findMessageByIdForOrg,
  listMessageHistoryByConversation,
  resetFailedMessageToQueued,
} from "../repositories/message.repository";
import type {
  GetMessageHistoryInput,
  SendLocationMessageInput,
  SendMediaMessageInput,
  SendTemplateMessageInput,
  SendTextMessageInput,
} from "../schemas/messaging.schema";
import type {
  MessageHistoryItem,
  OutboundDispatchResult,
  PaginatedMessageHistoryResult,
} from "../types/messaging.types";

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(d);
}

async function dispatchOrEnqueueMessage(
  messageId: string,
  conversationId: string,
  idempotencySuffix = ""
): Promise<OutboundDispatchResult> {
  if (isRedisConfigured()) {
    const enq = await enqueueIdempotentJob(
      QUEUE_NAMES.OUTBOUND_MESSAGES,
      "send-whatsapp-message",
      { messageId },
      `msg:${messageId}${idempotencySuffix}`
    );

    if (enq.enqueued) {
      const fresh = await prisma.message.findUniqueOrThrow({
        where: { id: messageId },
        select: {
          id: true,
          status: true,
          metaMessageId: true,
          errorCode: true,
          errorMessage: true,
        },
      });
      return {
        id: fresh.id,
        conversationId,
        status: fresh.status,
        metaMessageId: fresh.metaMessageId,
        errorCode: fresh.errorCode,
        errorMessage: fresh.errorMessage,
        dispatchedVia: "redis_queue",
        queueStatusMessage: "Queued for BullMQ outbound worker dispatch.",
      };
    }
  }

  // No Redis configured -> invoke worker processor synchronously (never marks SENT without real Meta ID).
  await processOutboundMessageJob({
    messageId,
    isFinalAttempt: true,
    throwOnRetryable: false,
  });

  const refreshed = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
    select: {
      id: true,
      status: true,
      metaMessageId: true,
      errorCode: true,
      errorMessage: true,
    },
  });

  return {
    id: refreshed.id,
    conversationId,
    status: refreshed.status,
    metaMessageId: refreshed.metaMessageId,
    errorCode: refreshed.errorCode,
    errorMessage: refreshed.errorMessage,
    dispatchedVia: "direct_sync",
  };
}

export async function sendTextMessageForSession(
  ctx: AuthSessionContext,
  input: SendTextMessageInput
): Promise<OutboundDispatchResult> {
  const conv = await findConversationForMessaging(
    ctx.organizationId,
    input.conversationId
  );
  if (!conv) {
    throw new Error("Conversation not found in active workspace.");
  }

  if (!isServiceWindowActive(conv.lastIncomingMessageAt)) {
    throw new Error(
      "24-hour customer service window has expired. Send a Meta-approved template message to re-open the conversation."
    );
  }

  await assertCanSendOutboundMessage(ctx.organizationId, 1);

  const whatsappAccountId =
    conv.whatsappAccountId ??
    (await findFallbackWhatsAppAccountId(ctx.organizationId));

  const created = await createQueuedOutboundMessageRecord({
    organizationId: ctx.organizationId,
    conversationId: conv.id,
    contactId: conv.contactId,
    whatsappAccountId,
    type: MessageType.TEXT,
    content: input.text.trim(),
    interactivePayload:
      typeof input.previewUrl === "boolean"
        ? { previewUrl: input.previewUrl }
        : undefined,
    replyToMessageId: input.replyToMessageId,
  });

  const dispatch = await dispatchOrEnqueueMessage(created.id, conv.id);

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Messaging",
    action: "SENT",
    entityType: "Message",
    entityId: created.id,
    description: `Outbound WhatsApp text message (${dispatch.status})`,
  });

  return dispatch;
}

export async function sendTemplateMessageForSession(
  ctx: AuthSessionContext,
  input: SendTemplateMessageInput
): Promise<OutboundDispatchResult> {
  const conv = await findConversationForMessaging(
    ctx.organizationId,
    input.conversationId
  );
  if (!conv) {
    throw new Error("Conversation not found in active workspace.");
  }

  const tpl = await prisma.messageTemplate.findFirst({
    where: { id: input.templateId, organizationId: ctx.organizationId },
    select: { id: true, name: true, language: true, body: true, status: true },
  });
  if (!tpl) {
    throw new Error("Selected template was not found in active workspace.");
  }
  if (tpl.status !== "APPROVED") {
    throw new Error(
      "Only Meta-approved templates can be sent via WhatsApp Cloud API."
    );
  }

  await assertCanSendOutboundMessage(ctx.organizationId, 1);

  const whatsappAccountId =
    conv.whatsappAccountId ??
    (await findFallbackWhatsAppAccountId(ctx.organizationId));

  const displayContent = input.renderedText?.trim() || tpl.body;
  const created = await createQueuedOutboundMessageRecord({
    organizationId: ctx.organizationId,
    conversationId: conv.id,
    contactId: conv.contactId,
    whatsappAccountId,
    type: MessageType.TEMPLATE,
    content: displayContent,
    templateId: tpl.id,
    interactivePayload: input.bodyParameters
      ? { bodyParameters: input.bodyParameters }
      : undefined,
    replyToMessageId: input.replyToMessageId,
  });

  const dispatch = await dispatchOrEnqueueMessage(created.id, conv.id);

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Messaging",
    action: "SENT",
    entityType: "Message",
    entityId: created.id,
    description: `Outbound WhatsApp template "${tpl.name}" (${dispatch.status})`,
  });

  return dispatch;
}

export async function sendMediaMessageForSession(
  ctx: AuthSessionContext,
  input: SendMediaMessageInput
): Promise<OutboundDispatchResult> {
  if (!input.mediaUrl && !input.mediaId && !input.storageKey) {
    throw new Error("Provide a public HTTPS media URL or Meta Media ID.");
  }

  const conv = await findConversationForMessaging(
    ctx.organizationId,
    input.conversationId
  );
  if (!conv) {
    throw new Error("Conversation not found in active workspace.");
  }

  if (!isServiceWindowActive(conv.lastIncomingMessageAt)) {
    throw new Error(
      "24-hour customer service window has expired. Send a Meta-approved template message first."
    );
  }

  const whatsappAccountId =
    conv.whatsappAccountId ??
    (await findFallbackWhatsAppAccountId(ctx.organizationId));

  const storageKey =
    input.mediaUrl ?? input.storageKey ?? `meta-media://${input.mediaId}`;
  const contentSummary =
    input.caption?.trim() || `[${input.mediaType}] ${input.fileName}`;

  const created = await createQueuedOutboundMessageRecord({
    organizationId: ctx.organizationId,
    conversationId: conv.id,
    contactId: conv.contactId,
    whatsappAccountId,
    type: input.mediaType as MessageType,
    content: contentSummary,
    interactivePayload: {
      mediaUrl: input.mediaUrl,
      mediaId: input.mediaId,
    },
    replyToMessageId: input.replyToMessageId,
    attachment: {
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      storageKey,
      mediaType: input.mediaType,
      caption: input.caption,
    },
  });

  const dispatch = await dispatchOrEnqueueMessage(created.id, conv.id);

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Messaging",
    action: "SENT",
    entityType: "Message",
    entityId: created.id,
    description: `Outbound WhatsApp ${input.mediaType.toLowerCase()} message (${dispatch.status})`,
  });

  return dispatch;
}

export async function sendLocationMessageForSession(
  ctx: AuthSessionContext,
  input: SendLocationMessageInput
): Promise<OutboundDispatchResult> {
  const conv = await findConversationForMessaging(
    ctx.organizationId,
    input.conversationId
  );
  if (!conv) {
    throw new Error("Conversation not found in active workspace.");
  }

  if (!isServiceWindowActive(conv.lastIncomingMessageAt)) {
    throw new Error(
      "24-hour customer service window has expired. Send a Meta-approved template message first."
    );
  }

  const whatsappAccountId =
    conv.whatsappAccountId ??
    (await findFallbackWhatsAppAccountId(ctx.organizationId));

  const label = input.name
    ? `${input.name} (${input.latitude}, ${input.longitude})`
    : `Location (${input.latitude}, ${input.longitude})`;

  const created = await createQueuedOutboundMessageRecord({
    organizationId: ctx.organizationId,
    conversationId: conv.id,
    contactId: conv.contactId,
    whatsappAccountId,
    type: MessageType.LOCATION,
    content: label,
    interactivePayload: {
      latitude: input.latitude,
      longitude: input.longitude,
      name: input.name,
      address: input.address,
    },
    replyToMessageId: input.replyToMessageId,
  });

  return dispatchOrEnqueueMessage(created.id, conv.id);
}

export async function retryFailedMessageForSession(
  ctx: AuthSessionContext,
  messageId: string
): Promise<OutboundDispatchResult> {
  const msg = await findMessageByIdForOrg(ctx.organizationId, messageId);
  if (!msg) {
    throw new Error("Message not found in active workspace.");
  }
  if (msg.direction !== "OUTBOUND") {
    throw new Error("Only outbound messages can be retried.");
  }
  if (msg.status !== "FAILED") {
    throw new Error("Only failed messages can be retried.");
  }

  if (
    msg.type !== "TEMPLATE" &&
    !isServiceWindowActive(msg.conversation.lastIncomingMessageAt)
  ) {
    throw new Error(
      "Cannot retry non-template message outside the 24-hour customer service window."
    );
  }

  await resetFailedMessageToQueued(msg.id);

  const dispatch = await dispatchOrEnqueueMessage(
    msg.id,
    msg.conversationId,
    `:retry:${Date.now()}`
  );

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Messaging",
    action: "SENT",
    entityType: "Message",
    entityId: msg.id,
    description: `Retried failed message (${dispatch.status})`,
  });

  return dispatch;
}

export async function getMessageHistoryForSession(
  ctx: AuthSessionContext,
  input: GetMessageHistoryInput
): Promise<PaginatedMessageHistoryResult> {
  const { conversation, rows, totalCount } =
    await listMessageHistoryByConversation({
      organizationId: ctx.organizationId,
      conversationId: input.conversationId,
      limit: input.limit,
      cursor: input.cursor,
    });

  if (!conversation) {
    throw new Error("Conversation not found in active workspace.");
  }

  const hasMore = rows.length > input.limit;
  const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  // Return chronological order for display inside page slice
  const chronological = [...pageRows].reverse();

  const items: MessageHistoryItem[] = chronological.map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    direction: m.direction === "INBOUND" ? "inbound" : "outbound",
    type: m.type,
    messageType: m.type.toLowerCase() as NonNullable<MessageHistoryItem["messageType"]>,
    senderName: m.direction === "INBOUND" ? conversation.contactName : "Workspace Agent",
    text: m.content,
    timestamp: formatDateTime(m.createdAt),
    dateLabel: formatShortDate(m.createdAt),
    status: m.status.toLowerCase() as NonNullable<MessageHistoryItem["status"]>,
    metaMessageId: m.metaMessageId,
    errorCode: m.errorCode,
    errorMessage: m.errorMessage,
    templateName: m.template?.name,
    attachment: m.attachments[0]
      ? {
          type:
            m.attachments[0].mediaType === "IMAGE"
              ? "image"
              : m.attachments[0].mediaType === "VIDEO"
                ? "video"
                : m.attachments[0].mediaType === "AUDIO"
                  ? "audio"
                  : "document",
          fileName: m.attachments[0].fileName,
          fileSize: `${Math.max(1, Math.round(Number(m.attachments[0].fileSize) / 1024))} KB`,
          caption: m.attachments[0].caption ?? undefined,
          mediaUrl: m.attachments[0].storageKey,
        }
      : undefined,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderName: m.replyTo.direction === "INBOUND" ? conversation.contactName : "Agent",
          snippet: m.replyTo.content.slice(0, 60),
        }
      : undefined,
    statusEvents: m.statusEvents.map((ev) => ({
      id: ev.id,
      status: ev.status,
      rawTimestamp: ev.rawTimestamp ? ev.rawTimestamp.toISOString() : null,
      errorCode: ev.errorCode,
      errorMessage: ev.errorMessage,
      createdAt: ev.createdAt.toISOString(),
    })),
  }));

  return {
    conversationId: conversation.id,
    items,
    nextCursor,
    totalCount,
  };
}
