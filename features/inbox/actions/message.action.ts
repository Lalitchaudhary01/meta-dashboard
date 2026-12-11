"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { validateWhatsAppMediaAttachment } from "@/lib/security/url-safety";
import {
  sendMediaMessageForSession,
  sendTemplateMessageForSession,
  sendTextMessageForSession,
} from "@/features/whatsapp-messaging/services/message.server.service";

const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  type: z
    .enum(["TEXT", "IMAGE", "VIDEO", "AUDIO", "DOCUMENT", "TEMPLATE"])
    .default("TEXT"),
  text: z.string().trim().min(1, "Enter a message").max(4096),
  templateId: z.string().uuid().optional(),
  replyToMessageId: z.string().uuid().optional(),
  attachment: z
    .object({
      fileName: z.string().trim().min(1).max(200),
      mimeType: z.string().trim().min(3).max(120),
      fileSize: z.number().int().positive().max(25 * 1024 * 1024),
      storageKey: z.string().trim().min(1),
      mediaType: z.enum(["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"]),
      caption: z.string().trim().max(1024).optional(),
    })
    .superRefine((att, ctx) => {
      const check = validateWhatsAppMediaAttachment({
        fileName: att.fileName,
        mimeType: att.mimeType,
        mediaUrl: att.storageKey.startsWith("http") ? att.storageKey : undefined,
      });
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.reason ?? "Invalid attachment",
        });
      }
    })
    .optional(),
});

export async function sendMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendMessageSchema,
    input,
    rateLimitKey: "inbox:send",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      if (parsed.type === "TEMPLATE") {
        if (!parsed.templateId) {
          throw new Error("Template selection is required.");
        }
        return sendTemplateMessageForSession(ctx, {
          conversationId: parsed.conversationId,
          templateId: parsed.templateId,
          renderedText: parsed.text,
          replyToMessageId: parsed.replyToMessageId,
        });
      }

      if (parsed.attachment) {
        return sendMediaMessageForSession(ctx, {
          conversationId: parsed.conversationId,
          mediaType: parsed.attachment.mediaType,
          fileName: parsed.attachment.fileName,
          mimeType: parsed.attachment.mimeType,
          fileSize: parsed.attachment.fileSize,
          mediaUrl: parsed.attachment.storageKey.startsWith("http")
            ? parsed.attachment.storageKey
            : undefined,
          storageKey: parsed.attachment.storageKey,
          caption: parsed.attachment.caption ?? parsed.text,
          replyToMessageId: parsed.replyToMessageId,
        });
      }

      return sendTextMessageForSession(ctx, {
        conversationId: parsed.conversationId,
        text: parsed.text,
        replyToMessageId: parsed.replyToMessageId,
      });
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
