import { z } from "zod";

export const MAX_CSV_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_CSV_IMPORT_ROWS = 2000;

export const leadStatusEnum = z.enum([
  "new",
  "qualified",
  "negotiation",
  "customer",
  "inactive",
]);

export const optInStatusEnum = z.enum(["opted_in", "pending", "opted_out"]);

export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name is too long"),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Use format like +1 or +91"),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()-]{7,16}$/, "Enter a valid 7-15 digit phone number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .or(z.literal("")),
  company: z.string().trim().max(80, "Company name is too long"),
  city: z.string().trim().max(60, "City name is too long"),
  country: z.string().trim().max(60, "Country name is too long"),
  tagsText: z.string().trim(),
  groupIds: z.array(z.string()),
  optInStatus: optInStatusEnum,
  optInSource: z
    .string()
    .trim()
    .min(2, "Specify opt-in source or collection channel"),
  notes: z.string().trim().max(500, "Notes cannot exceed 500 characters"),
});

export const createContactInputSchema = contactFormSchema.extend({
  leadStatus: leadStatusEnum.optional(),
});

export const updateContactInputSchema = contactFormSchema.partial().extend({
  id: z.string().uuid("Invalid contact ID"),
  leadStatus: leadStatusEnum.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
});

export const deleteContactSchema = z.object({
  id: z.string().uuid("Invalid contact ID"),
});

export const bulkDeleteContactsSchema = z.object({
  contactIds: z.array(z.string().uuid("Invalid contact ID")).min(1).max(500),
});

export const getContactByIdSchema = z.object({
  id: z.string().uuid("Invalid contact ID"),
});

export const getContactsQuerySchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(8),
  search: z.string().trim().max(120).optional().default(""),
  groupId: z.string().trim().optional().default("all"),
  tag: z.string().trim().optional().default("all"),
  optInStatus: z.enum(["all", "opted_in", "pending", "opted_out"]).default("all"),
  leadStatus: z
    .enum(["all", "new", "qualified", "negotiation", "customer", "inactive"])
    .default("all"),
  sortBy: z
    .enum(["createdAt", "name", "lastInteractionAt", "optInStatus", "leadStatus"])
    .default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export const importContactRowSchema = z.object({
  name: z.string().trim().min(2, "Name required").max(80),
  countryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Invalid country code"),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()-]{7,16}$/, "Invalid phone number"),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .optional()
    .or(z.literal("")),
  company: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(60).optional().default(""),
  country: z.string().trim().max(60).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(40)).optional().default([]),
});

export const importContactsInputSchema = z.object({
  fileName: z.string().trim().min(1).max(120),
  fileSizeBytes: z
    .number()
    .int()
    .min(1)
    .max(MAX_CSV_IMPORT_BYTES, "CSV file exceeds 2 MB limit")
    .optional(),
  optInDefault: z.enum(["opted_in", "pending"]).default("pending"),
  rows: z
    .array(importContactRowSchema)
    .min(1, "At least one valid row is required")
    .max(MAX_CSV_IMPORT_ROWS, `Maximum ${MAX_CSV_IMPORT_ROWS} rows per import`),
});

export const exportContactsInputSchema = z.object({
  contactIds: z.array(z.string().uuid()).optional(),
  search: z.string().trim().max(120).optional(),
  groupId: z.string().trim().optional(),
  tag: z.string().trim().optional(),
  optInStatus: z.enum(["all", "opted_in", "pending", "opted_out"]).optional(),
  leadStatus: z
    .enum(["all", "new", "qualified", "negotiation", "customer", "inactive"])
    .optional(),
});

export const addContactNoteSchema = z.object({
  contactId: z.string().uuid("Invalid contact ID"),
  content: z.string().trim().min(2).max(500),
});

export const bulkAssignTagSchema = z.object({
  contactIds: z.array(z.string().uuid()).min(1).max(500),
  tagName: z.string().trim().min(1).max(40),
  color: z.string().trim().optional(),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;
export type CreateContactActionInput = z.infer<typeof createContactInputSchema>;
export type UpdateContactActionInput = z.infer<typeof updateContactInputSchema>;
export type GetContactsQueryInput = z.infer<typeof getContactsQuerySchema>;
export type ImportContactsActionInput = z.infer<typeof importContactsInputSchema>;
export type ExportContactsActionInput = z.infer<typeof exportContactsInputSchema>;
