import type { AuthSessionContext } from "@/lib/auth";
import {
  sendMediaMessageForSession,
  sendTemplateMessageForSession,
  sendTextMessageForSession,
} from "@/features/whatsapp-messaging/services/message.server.service";

export async function createOutboundMessage(params: {
  ctx: AuthSessionContext;
  conversationId: string;
  type: "TEXT" | "IMAGE" | "VIDEO" | "AUDIO" | "DOCUMENT" | "TEMPLATE";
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
  if (params.type === "TEMPLATE") {
    if (!params.templateId) {
      throw new Error("Template selection is required for template messages.");
    }
    return sendTemplateMessageForSession(params.ctx, {
      conversationId: params.conversationId,
      templateId: params.templateId,
      renderedText: params.text,
      replyToMessageId: params.replyToMessageId,
    });
  }

  if (params.attachment) {
    return sendMediaMessageForSession(params.ctx, {
      conversationId: params.conversationId,
      mediaType: params.attachment.mediaType,
      fileName: params.attachment.fileName,
      mimeType: params.attachment.mimeType,
      fileSize: params.attachment.fileSize,
      mediaUrl: params.attachment.storageKey.startsWith("http")
        ? params.attachment.storageKey
        : undefined,
      storageKey: params.attachment.storageKey,
      caption: params.attachment.caption ?? params.text,
      replyToMessageId: params.replyToMessageId,
    });
  }

  return sendTextMessageForSession(params.ctx, {
    conversationId: params.conversationId,
    text: params.text,
    replyToMessageId: params.replyToMessageId,
  });
}
