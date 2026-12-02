import { MessageType } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/server/integrations/meta-whatsapp.service";
import { isServiceWindowActive } from "./service-window.helpers";

export async function createOutboundMessage(params: {
  organizationId: string;
  userId: string;
  conversationId: string;
  type: MessageType;
  text: string;
  templateId?: string;
  replyToMessageId?: string;
  attachment?: {
    fileName: string;
    mimeType: string;
    fileSize: number;
    storageKey: string;
    mediaType: "IMAGE" | "VIDEO" | "AUDIO" | "DOCUMENT";
    caption?: string;
  };
}) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    include: { contact: true },
  });

  if (!conversation) {
    throw new Error("Conversation not found in active workspace.");
  }

  const windowOpen = isServiceWindowActive(conversation.lastIncomingMessageAt);
  if (params.type !== "TEMPLATE" && !windowOpen) {
    throw new Error(
      "24-hour customer service window has expired. Send an approved template message to re-open the conversation."
    );
  }

  let templateRecord: { name: string; language: string } | null = null;
  if (params.type === "TEMPLATE") {
    if (!params.templateId) {
      throw new Error("Template selection is required for template messages.");
    }
    const tpl = await prisma.messageTemplate.findFirst({
      where: {
        id: params.templateId,
        organizationId: params.organizationId,
      },
      select: { name: true, language: true, status: true },
    });
    if (!tpl) {
      throw new Error("Selected template was not found.");
    }
    if (tpl.status !== "APPROVED") {
      throw new Error(
        "Only Meta-approved templates can be dispatched outside the 24h session window."
      );
    }
    templateRecord = { name: tpl.name, language: tpl.language };
  }

  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        organizationId: params.organizationId,
        conversationId: conversation.id,
        contactId: conversation.contactId,
        whatsappAccountId: conversation.whatsappAccountId,
        direction: "OUTBOUND",
        type: params.type,
        content: params.text.trim(),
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

    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessagePreview: params.text.trim().slice(0, 140),
        lastMessageAt: new Date(),
      },
    });

    return msg;
  });

  if (conversation.whatsappAccountId) {
    const delivery =
      params.type === "TEMPLATE" && templateRecord
        ? await sendWhatsAppTemplateMessage({
            organizationId: params.organizationId,
            whatsappAccountId: conversation.whatsappAccountId,
            toNormalizedPhone: conversation.contact.normalizedPhoneNumber,
            templateName: templateRecord.name,
            languageCode: templateRecord.language,
          })
        : await sendWhatsAppTextMessage({
            organizationId: params.organizationId,
            whatsappAccountId: conversation.whatsappAccountId,
            toNormalizedPhone: conversation.contact.normalizedPhoneNumber,
            body: params.text.trim(),
          });

    if (delivery.configured && !delivery.error) {
      await prisma.message.update({
        where: { id: created.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          metaMessageId: delivery.metaMessageId,
        },
      });
    } else if (delivery.error) {
      await prisma.message.update({
        where: { id: created.id },
        data: {
          status: "FAILED",
          errorMessage: delivery.error,
        },
      });
    }
  }

  return created;
}

