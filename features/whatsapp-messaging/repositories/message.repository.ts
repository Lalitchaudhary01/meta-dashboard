import { MessageType, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

const messageHistoryInclude = {
  template: { select: { name: true } },
  attachments: true,
  statusEvents: { orderBy: { createdAt: "asc" as const } },
  replyTo: { select: { id: true, content: true, direction: true } },
} satisfies Prisma.MessageInclude;

export type MessageHistoryRow = Prisma.MessageGetPayload<{
  include: typeof messageHistoryInclude;
}>;

export async function findConversationForMessaging(
  organizationId: string,
  conversationId: string
) {
  return prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    include: {
      contact: {
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          normalizedPhoneNumber: true,
        },
      },
    },
  });
}

export async function findFallbackWhatsAppAccountId(organizationId: string) {
  const account = await prisma.whatsAppAccount.findFirst({
    where: {
      organizationId,
      status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return account?.id ?? null;
}

export async function createQueuedOutboundMessageRecord(params: {
  organizationId: string;
  conversationId: string;
  contactId: string;
  whatsappAccountId: string | null;
  type: MessageType;
  content: string;
  interactivePayload?: Record<string, unknown>;
  templateId?: string | null;
  replyToMessageId?: string | null;
  attachment?: {
    fileName: string;
    mimeType: string;
    fileSize: number;
    storageKey: string;
    mediaType: "IMAGE" | "VIDEO" | "AUDIO" | "DOCUMENT";
    caption?: string;
  };
}) {
  return prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        organizationId: params.organizationId,
        conversationId: params.conversationId,
        contactId: params.contactId,
        whatsappAccountId: params.whatsappAccountId,
        direction: "OUTBOUND",
        type: params.type,
        content: params.content,
        interactivePayload: params.interactivePayload
          ? (params.interactivePayload as object)
          : undefined,
        templateId: params.templateId ?? null,
        replyToMessageId: params.replyToMessageId ?? null,
        status: "QUEUED",
      },
    });

    if (params.attachment) {
      await tx.messageAttachment.create({
        data: {
          messageId: msg.id,
          fileName: params.attachment.fileName,
          mimeType: params.attachment.mimeType,
          fileSize: BigInt(params.attachment.fileSize),
          storageKey: params.attachment.storageKey,
          mediaType: params.attachment.mediaType,
          caption: params.attachment.caption,
        },
      });
    }

    await tx.messageStatusEvent.create({
      data: {
        messageId: msg.id,
        status: "QUEUED",
        rawTimestamp: new Date(),
      },
    });

    await tx.conversation.update({
      where: { id: params.conversationId },
      data: {
        ...(params.whatsappAccountId ? { whatsappAccountId: params.whatsappAccountId } : {}),
        lastMessagePreview: params.content.slice(0, 140),
        lastMessageAt: new Date(),
      },
    });

    return msg;
  });
}

export async function findMessageByIdForOrg(
  organizationId: string,
  messageId: string
) {
  return prisma.message.findFirst({
    where: { id: messageId, organizationId },
    include: {
      conversation: {
        select: { id: true, lastIncomingMessageAt: true },
      },
    },
  });
}

export async function resetFailedMessageToQueued(messageId: string) {
  return prisma.$transaction([
    prisma.message.update({
      where: { id: messageId },
      data: {
        status: "QUEUED",
        errorCode: null,
        errorMessage: null,
      },
    }),
    prisma.messageStatusEvent.create({
      data: {
        messageId,
        status: "QUEUED",
        rawTimestamp: new Date(),
      },
    }),
  ]);
}

export async function listMessageHistoryByConversation(params: {
  organizationId: string;
  conversationId: string;
  limit: number;
  cursor?: string;
}): Promise<{
  conversation: { id: string; contactName: string } | null;
  rows: MessageHistoryRow[];
  totalCount: number;
}> {
  const conv = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    include: { contact: { select: { fullName: true } } },
  });

  if (!conv) {
    return { conversation: null, rows: [], totalCount: 0 };
  }

  const [rows, totalCount] = await Promise.all([
    prisma.message.findMany({
      where: {
        organizationId: params.organizationId,
        conversationId: params.conversationId,
      },
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: "desc" },
      include: messageHistoryInclude,
    }),
    prisma.message.count({
      where: {
        organizationId: params.organizationId,
        conversationId: params.conversationId,
      },
    }),
  ]);

  return {
    conversation: { id: conv.id, contactName: conv.contact.fullName },
    rows,
    totalCount,
  };
}
