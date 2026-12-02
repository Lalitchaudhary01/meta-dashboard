import { z } from "zod";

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

export type ScheduledMessageFormValues = z.infer<typeof scheduledMessageSchema>;

