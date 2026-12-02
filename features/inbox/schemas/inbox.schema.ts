import { z } from "zod";

export const inboxMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Enter a message before sending")
    .max(4096, "WhatsApp messages cannot exceed 4,096 characters"),
});

export const internalNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, "Note must be at least 2 characters")
    .max(500, "Note cannot exceed 500 characters"),
});

export type InboxMessageValues = z.infer<typeof inboxMessageSchema>;
export type InternalNoteValues = z.infer<typeof internalNoteSchema>;

