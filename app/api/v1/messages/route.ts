import { NextRequest } from "next/server";
import { z } from "zod";

import { mapZodFieldErrors } from "@/lib/auth";
import { openOrCreateConversationForSession } from "@/features/conversations/services/conversation.server.service";
import { validateWhatsAppMediaAttachment } from "@/lib/security/url-safety";
import {
  sendMediaMessageForSession,
  sendTemplateMessageForSession,
  sendTextMessageForSession,
} from "@/features/whatsapp-messaging/services/message.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

const restSendMessageSchema = z
  .object({
    conversationId: z.string().uuid().optional(),
    contactId: z.string().uuid().optional(),
    whatsappAccountId: z.string().uuid().optional(),
    type: z
      .enum(["TEXT", "TEMPLATE", "IMAGE", "VIDEO", "AUDIO", "DOCUMENT"])
      .default("TEXT"),
    text: z.string().trim().max(4096).optional(),
    templateId: z.string().uuid().optional(),
    bodyParameters: z.array(z.string().trim().max(1024)).max(20).optional(),
    renderedText: z.string().trim().max(4096).optional(),
    mediaUrl: z.string().trim().url().optional(),
    mediaId: z.string().trim().min(1).optional(),
    fileName: z.string().trim().min(1).max(200).optional(),
    mimeType: z.string().trim().min(3).max(120).optional(),
    fileSize: z.number().int().positive().max(100 * 1024 * 1024).optional(),
    caption: z.string().trim().max(1024).optional(),
    replyToMessageId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.conversationId && !data.contactId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["conversationId"],
        message: "Provide either conversationId or contactId.",
      });
    }
    if (data.type === "TEXT" && !data.text?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "Text content is required for TEXT messages.",
      });
    }
    if (data.type === "TEMPLATE" && !data.templateId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["templateId"],
        message: "templateId is required for TEMPLATE messages.",
      });
    }
    if (
      data.type === "IMAGE" ||
      data.type === "VIDEO" ||
      data.type === "AUDIO" ||
      data.type === "DOCUMENT"
    ) {
      if (!data.mediaUrl && !data.mediaId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mediaUrl"],
          message: "Provide a public HTTPS mediaUrl or Meta mediaId.",
        });
      }
      if (!data.fileName || !data.mimeType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fileName"],
          message: "fileName and mimeType are required for media messages.",
        });
      } else {
        const mediaCheck = validateWhatsAppMediaAttachment({
          fileName: data.fileName,
          mimeType: data.mimeType,
          mediaUrl: data.mediaUrl,
        });
        if (!mediaCheck.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["mediaUrl"],
            message: mediaCheck.reason ?? "Invalid media attachment.",
          });
        }
      }
    }
  });

export async function POST(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "messages.send",
    endpointLabel: "/api/v1/messages",
    parseJsonBody: true,
    handler: async ({ requestId, sessionContext, body }) => {
      const parsed = restSendMessageSchema.safeParse(body);
      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Invalid WhatsApp message payload.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const data = parsed.data;
      let targetConversationId = data.conversationId;
      if (!targetConversationId && data.contactId) {
        const opened = await openOrCreateConversationForSession(sessionContext, {
          contactId: data.contactId,
          whatsappAccountId: data.whatsappAccountId,
        });
        targetConversationId = opened.conversationId;
      }

      if (!targetConversationId) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "CONVERSATION_REQUIRED",
          message: "Could not resolve target conversation.",
        });
      }

      if (data.type === "TEMPLATE") {
        const dispatch = await sendTemplateMessageForSession(sessionContext, {
          conversationId: targetConversationId,
          templateId: data.templateId!,
          bodyParameters: data.bodyParameters,
          renderedText: data.renderedText,
          replyToMessageId: data.replyToMessageId,
        });
        return apiJsonSuccess({ requestId, status: 202, data: dispatch });
      }

      if (
        data.type === "IMAGE" ||
        data.type === "VIDEO" ||
        data.type === "AUDIO" ||
        data.type === "DOCUMENT"
      ) {
        const dispatch = await sendMediaMessageForSession(sessionContext, {
          conversationId: targetConversationId,
          mediaType: data.type,
          fileName: data.fileName!,
          mimeType: data.mimeType!,
          fileSize: data.fileSize ?? 1024,
          mediaUrl: data.mediaUrl,
          mediaId: data.mediaId,
          caption: data.caption,
          replyToMessageId: data.replyToMessageId,
        });
        return apiJsonSuccess({ requestId, status: 202, data: dispatch });
      }

      const dispatch = await sendTextMessageForSession(sessionContext, {
        conversationId: targetConversationId,
        text: data.text!,
        replyToMessageId: data.replyToMessageId,
      });
      return apiJsonSuccess({ requestId, status: 202, data: dispatch });
    },
  });
}
