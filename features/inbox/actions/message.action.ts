"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { createOutboundMessage } from "../services/message.server.service";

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
    .optional(),
});

export async function sendMessageAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendMessageSchema,
    input,
    rateLimitKey: "inbox:send",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      const msg = await createOutboundMessage({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        conversationId: parsed.conversationId,
        type: parsed.type,
        text: parsed.text,
        templateId: parsed.templateId,
        replyToMessageId: parsed.replyToMessageId,
        attachment: parsed.attachment,
      });

      await recordActivityLog(ctx, {
        module: "WhatsApp Inbox",
        category: "Conversations",
        action: "SENT",
        entityType: "Message",
        entityId: msg.id,
        description: `Queued outbound ${parsed.type.toLowerCase()} message`,
      });

      revalidatePath("/dashboard/inbox");
      return { id: msg.id, status: msg.status };
    },
  });
}

