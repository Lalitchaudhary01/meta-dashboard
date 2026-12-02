import { z } from "zod";

export const campaignDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Campaign name must be at least 3 characters")
    .max(80, "Campaign name is too long"),
  description: z
    .string()
    .trim()
    .min(6, "Provide a brief campaign description")
    .max(240, "Description is too long"),
  category: z.enum(["Promotional", "Utility", "Onboarding", "Retention"]),
  internalNotes: z.string().trim().max(400),
});

export const campaignScheduleSchema = z
  .object({
    mode: z.enum(["now", "later"]),
    date: z.string(),
    time: z.string(),
    timezone: z.string().min(1),
    confirmedPolicy: z.boolean().refine((val) => val === true, {
      message: "Confirm WhatsApp opt-in and template policy compliance",
    }),
  })
  .refine(
    (data) =>
      data.mode === "now" ||
      (data.date.trim().length > 0 && data.time.trim().length > 0),
    {
      message: "Select both date and time for scheduled delivery",
      path: ["date"],
    }
  );

const rawCampaignCategorySchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.enum(["PROMOTIONAL", "UTILITY", "ONBOARDING", "RETENTION"]));

export const audienceFiltersSchema = z
  .object({
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
    leadStatus: z.string().trim().max(40).optional(),
    country: z.string().trim().max(60).optional(),
  })
  .optional()
  .default({ tags: [] });

export const variableMappingEntrySchema = z.object({
  variableKey: z.string().trim().min(1).max(20),
  sourceField: z.string().trim().max(240),
  defaultValue: z.string().trim().max(240).optional(),
});

export const createCampaignInputSchema = z.object({
  name: campaignDetailsSchema.shape.name,
  description: z.string().trim().max(240).optional().default(""),
  category: rawCampaignCategorySchema,
  internalNotes: z.string().trim().max(400).optional().default(""),
  whatsappAccountId: z.string().uuid("Select a valid WhatsApp account").nullable().optional(),
  templateId: z.string().uuid("Select a valid WhatsApp template"),
  selectedContactIds: z.array(z.string().uuid()).max(5000).optional().default([]),
  selectedGroupIds: z.array(z.string().uuid()).max(200).optional().default([]),
  audienceFilters: audienceFiltersSchema,
  variableMappings: z.record(z.string(), z.string()).optional().default({}),
  variableFallbacks: z.record(z.string(), z.string()).optional().default({}),
  mode: z.enum(["now", "later", "draft"]).optional().default("draft"),
  scheduledAt: z.string().optional(),
  timezone: z.string().trim().min(1).max(60).optional().default("Asia/Kolkata"),
});

export const updateCampaignInputSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID"),
  name: campaignDetailsSchema.shape.name.optional(),
  description: z.string().trim().max(240).optional(),
  category: rawCampaignCategorySchema.optional(),
  internalNotes: z.string().trim().max(400).optional(),
  whatsappAccountId: z.string().uuid().nullable().optional(),
  templateId: z.string().uuid().optional(),
  selectedContactIds: z.array(z.string().uuid()).max(5000).optional(),
  selectedGroupIds: z.array(z.string().uuid()).max(200).optional(),
  audienceFilters: audienceFiltersSchema.optional(),
  variableMappings: z.record(z.string(), z.string()).optional(),
  variableFallbacks: z.record(z.string(), z.string()).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  scheduledAt: z.string().nullable().optional(),
});

export const campaignIdSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID"),
});

export const previewCampaignAudienceSchema = z.object({
  category: rawCampaignCategorySchema.optional().default("PROMOTIONAL"),
  selectedContactIds: z.array(z.string().uuid()).max(5000).optional().default([]),
  selectedGroupIds: z.array(z.string().uuid()).max(200).optional().default([]),
  audienceFilters: audienceFiltersSchema,
});

export const validateCampaignInputSchema = z.object({
  campaignId: z.string().uuid().optional(),
  category: rawCampaignCategorySchema.optional(),
  whatsappAccountId: z.string().uuid().nullable().optional(),
  templateId: z.string().uuid().optional(),
  selectedContactIds: z.array(z.string().uuid()).max(5000).optional().default([]),
  selectedGroupIds: z.array(z.string().uuid()).max(200).optional().default([]),
  audienceFilters: audienceFiltersSchema,
  variableMappings: z.record(z.string(), z.string()).optional().default({}),
  variableFallbacks: z.record(z.string(), z.string()).optional().default({}),
  mode: z.enum(["now", "later", "draft"]).optional().default("now"),
  scheduledAt: z.string().optional(),
  timezone: z.string().trim().min(1).optional().default("Asia/Kolkata"),
});

export const scheduleCampaignInputSchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID"),
  scheduledAt: z.string().trim().min(4, "Provide a scheduled date and time"),
  timezone: z.string().trim().min(1).max(60).default("Asia/Kolkata"),
});

export const getCampaignsQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "SCHEDULED",
      "QUEUED",
      "PROCESSING",
      "RUNNING",
      "PAUSED",
      "COMPLETED",
      "PARTIALLY_FAILED",
      "FAILED",
      "CANCELLED",
    ])
    .optional()
    .default("ALL"),
  category: z
    .enum(["ALL", "PROMOTIONAL", "UTILITY", "ONBOARDING", "RETENTION"])
    .optional()
    .default("ALL"),
  sortBy: z
    .enum(["createdAt", "name", "scheduledAt", "status"])
    .optional()
    .default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(10),
});

export const getCampaignRecipientsQuerySchema = z.object({
  campaignId: z.string().uuid("Invalid campaign ID"),
  status: z
    .enum([
      "ALL",
      "PENDING",
      "QUEUED",
      "PROCESSING",
      "SENT",
      "DELIVERED",
      "READ",
      "FAILED",
      "SKIPPED",
    ])
    .optional()
    .default("ALL"),
  search: z.string().trim().max(120).optional().default(""),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(20),
});

export type CampaignDetailsValues = z.infer<typeof campaignDetailsSchema>;
export type CampaignScheduleValues = z.infer<typeof campaignScheduleSchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignInputSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignInputSchema>;
export type GetCampaignsQueryInput = z.infer<typeof getCampaignsQuerySchema>;
export type GetCampaignRecipientsQueryInput = z.infer<
  typeof getCampaignRecipientsQuerySchema
>;
