import { z } from "zod";
import { validateWhatsAppMediaAttachment } from "@/lib/security/url-safety";

export const sendTextMessageSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  text: z
    .string()
    .trim()
    .min(1, "Enter a message before sending")
    .max(4096, "WhatsApp text messages cannot exceed 4,096 characters"),
  replyToMessageId: z.string().uuid().optional(),
  previewUrl: z.boolean().optional(),
});

export const sendTemplateMessageSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  templateId: z.string().uuid("Select a valid Meta-approved template"),
  bodyParameters: z.array(z.string().trim().max(1024)).max(20).optional(),
  renderedText: z.string().trim().max(4096).optional(),
  replyToMessageId: z.string().uuid().optional(),
});

export const sendMediaMessageSchema = z
  .object({
    conversationId: z.string().uuid("Invalid conversation ID"),
    mediaType: z.enum(["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"]),
    fileName: z.string().trim().min(1, "File name is required").max(200),
    mimeType: z.string().trim().min(3).max(120),
    fileSize: z.number().int().positive().max(100 * 1024 * 1024),
    mediaUrl: z
      .string()
      .trim()
      .url("Provide an HTTPS media URL for Meta Cloud API delivery")
      .optional(),
    mediaId: z.string().trim().min(1).optional(),
    storageKey: z.string().trim().min(1).optional(),
    caption: z.string().trim().max(1024).optional(),
    replyToMessageId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    const check = validateWhatsAppMediaAttachment({
      fileName: data.fileName,
      mimeType: data.mimeType,
      mediaUrl: data.mediaUrl,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fileName"],
        message: check.reason ?? "Unsupported or unsafe media attachment.",
      });
    }
  });

export const sendLocationMessageSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  name: z.string().trim().max(160).optional(),
  address: z.string().trim().max(300).optional(),
  replyToMessageId: z.string().uuid().optional(),
});

export const getMessageHistorySchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  limit: z.number().int().min(1).max(100).optional().default(50),
  cursor: z.string().uuid().optional(),
});

export const retryMessageSchema = z.object({
  messageId: z.string().uuid("Invalid message ID"),
});

export type SendTextMessageInput = z.infer<typeof sendTextMessageSchema>;
export type SendTemplateMessageInput = z.infer<typeof sendTemplateMessageSchema>;
export type SendMediaMessageInput = z.infer<typeof sendMediaMessageSchema>;
export type SendLocationMessageInput = z.infer<typeof sendLocationMessageSchema>;
export type GetMessageHistoryInput = z.infer<typeof getMessageHistorySchema>;
export type RetryMessageInput = z.infer<typeof retryMessageSchema>;
