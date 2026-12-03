import { z } from "zod";
import { isValidIanaTimezone } from "../services/timezone.helpers";

export const scheduledMessageSchema = z
  .object({
    recipientType: z.enum(["contact", "group"]),
    contactId: z.string(),
    groupId: z.string(),
    messageType: z.enum(["Template", "Session Reply"]),
    templateId: z.string(),
    customBody: z.string().trim().max(1024),
    scheduleMode: z.enum(["once", "later"]),
    scheduledDate: z.string().min(1, "Select a delivery date"),
    scheduledTime: z.string().min(1, "Select a delivery time"),
    timezone: z.string().min(1, "Select a timezone"),
    internalNotes: z.string().trim().max(300),
  })
  .refine(
    (data) =>
      data.recipientType === "contact"
        ? data.contactId.length > 0
        : data.groupId.length > 0,
    {
      message: "Select a recipient contact or group",
      path: ["contactId"],
    }
  )
  .refine(
    (data) =>
      data.messageType === "Template"
        ? data.templateId.length > 0
        : data.customBody.length >= 2,
    {
      message: "Select an approved template or enter a message body",
      path: ["customBody"],
    }
  );

export const createScheduledMessageInputSchema = z
  .object({
    whatsappAccountId: z.string().uuid("Invalid WhatsApp account ID").nullable().optional(),
    contactId: z.string().uuid("Select a valid contact"),
    messageType: z.enum(["TEMPLATE", "SESSION_REPLY"]),
    templateId: z.string().uuid("Select a valid template").nullable().optional(),
    content: z.string().trim().max(4096).optional().default(""),
    variableMappings: z.record(z.string(), z.string()).optional().default({}),
    scheduledDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
    scheduledTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Use HH:mm time format"),
    timezone: z
      .string()
      .trim()
      .refine((tz) => isValidIanaTimezone(tz), "Invalid IANA timezone"),
    internalNotes: z.string().trim().max(400).optional().default(""),
    saveAsDraft: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.messageType === "TEMPLATE" && !val.templateId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["templateId"],
        message: "Select an approved WhatsApp template.",
      });
    }
    if (val.messageType === "SESSION_REPLY" && val.content.trim().length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["content"],
        message: "Enter message text for session reply.",
      });
    }
  });

export const updateScheduledMessageInputSchema = z.object({
  id: z.string().uuid("Invalid scheduled message ID"),
  whatsappAccountId: z.string().uuid().nullable().optional(),
  contactId: z.string().uuid().optional(),
  messageType: z.enum(["TEMPLATE", "SESSION_REPLY"]).optional(),
  templateId: z.string().uuid().nullable().optional(),
  content: z.string().trim().max(4096).optional(),
  variableMappings: z.record(z.string(), z.string()).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z
    .string()
    .trim()
    .refine((tz) => isValidIanaTimezone(tz), "Invalid IANA timezone")
    .optional(),
  internalNotes: z.string().trim().max(400).optional(),
  scheduleNow: z.boolean().optional(),
});

export const scheduledIdSchema = z.object({
  id: z.string().uuid("Invalid scheduled message ID"),
});

export const getScheduledMessagesQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "PENDING",
      "SCHEDULED",
      "QUEUED",
      "PROCESSING",
      "SENT",
      "DELIVERED",
      "READ",
      "FAILED",
      "CANCELLED",
    ])
    .optional()
    .default("ALL"),
  messageType: z
    .enum(["ALL", "TEMPLATE", "SESSION_REPLY"])
    .optional()
    .default("ALL"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(10),
});

export type ScheduledMessageFormValues = z.infer<typeof scheduledMessageSchema>;
export type CreateScheduledMessageInput = z.infer<
  typeof createScheduledMessageInputSchema
>;
export type UpdateScheduledMessageInput = z.infer<
  typeof updateScheduledMessageInputSchema
>;
export type GetScheduledMessagesQueryInput = z.infer<
  typeof getScheduledMessagesQuerySchema
>;
