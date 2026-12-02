import { z } from "zod";

export const getConversationsSchema = z.object({
  status: z.enum(["ALL", "OPEN", "CLOSED", "ARCHIVED"]).optional().default("ALL"),
  assignment: z.string().trim().optional().default("ALL"),
  search: z.string().trim().max(120).optional().default(""),
  whatsappAccountId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).optional().default(50),
  cursor: z.string().uuid().optional(),
});

export const getConversationByIdSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
});

export const assignConversationSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  assignedToUserId: z.string().uuid("Invalid user ID").nullable(),
});

export const updateConversationStatusSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  status: z.enum(["OPEN", "CLOSED", "ARCHIVED"]).optional(),
  priority: z.enum(["HIGH", "NORMAL", "LOW"]).optional(),
});

export const markConversationReadSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  unreadCount: z.number().int().min(0).max(999).default(0),
});

export const addInternalNoteSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  content: z
    .string()
    .trim()
    .min(2, "Note must be at least 2 characters")
    .max(1000, "Note cannot exceed 1,000 characters"),
});

export const manageConversationLabelSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID"),
  label: z.string().trim().min(1).max(40),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .default("#0F766E"),
  operation: z.enum(["add", "remove"]).default("add"),
});

export const openOrCreateConversationSchema = z.object({
  contactId: z.string().uuid("Invalid contact ID"),
  whatsappAccountId: z.string().uuid("Invalid WhatsApp account ID").optional(),
});

export type GetConversationsInput = z.infer<typeof getConversationsSchema>;
export type AssignConversationInput = z.infer<typeof assignConversationSchema>;
export type UpdateConversationStatusInput = z.infer<typeof updateConversationStatusSchema>;
export type MarkConversationReadInput = z.infer<typeof markConversationReadSchema>;
export type AddInternalNoteInput = z.infer<typeof addInternalNoteSchema>;
export type ManageConversationLabelInput = z.infer<typeof manageConversationLabelSchema>;
export type OpenOrCreateConversationInput = z.infer<typeof openOrCreateConversationSchema>;
