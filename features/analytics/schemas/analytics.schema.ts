import { z } from "zod";
import {
  EXPORT_FORMATS,
  REPORT_TYPES,
} from "../constants/analytics.constants";

export const dateRangePresetSchema = z.enum([
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "this_month",
  "last_month",
  "last_90_days",
  "custom",
]);

export const customRangeSchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  })
  .refine((d) => d.from <= d.to, {
    message: "End date must be on or after start date.",
    path: ["to"],
  });

export const analyticsRangeQuerySchema = z
  .object({
    preset: dateRangePresetSchema.default("last_30_days"),
    custom: customRangeSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.preset === "custom" && !val.custom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["custom"],
        message: "Provide from and to dates for custom date range.",
      });
    }
  });

export const campaignAnalyticsQuerySchema = z.object({
  preset: dateRangePresetSchema.default("last_30_days"),
  custom: customRangeSchema.optional(),
  campaignId: z.string().uuid().optional(),
  recipientPage: z.number().int().min(1).max(1000).default(1),
  recipientPageSize: z.number().int().min(1).max(100).default(20),
});

export const getReportDataQuerySchema = z.object({
  reportType: z.enum(REPORT_TYPES),
  preset: dateRangePresetSchema.default("last_30_days"),
  custom: customRangeSchema.optional(),
  search: z.string().trim().max(120).optional().default(""),
  sortBy: z.string().trim().max(64).optional().default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(20),
  campaignId: z.string().uuid().optional(),
});

export const exportReportInputSchema = z.object({
  reportType: z.enum(REPORT_TYPES),
  format: z.enum(EXPORT_FORMATS).default("csv"),
  preset: dateRangePresetSchema.default("last_30_days"),
  custom: customRangeSchema.optional(),
  search: z.string().trim().max(120).optional().default(""),
  sortBy: z.string().trim().max(64).optional().default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  campaignId: z.string().uuid().optional(),
  maxRows: z.number().int().min(1).max(5000).optional().default(5000),
});

export type AnalyticsRangeQueryInput = z.infer<typeof analyticsRangeQuerySchema>;
export type CampaignAnalyticsQueryInput = z.infer<
  typeof campaignAnalyticsQuerySchema
>;
export type GetReportDataQueryInput = z.infer<typeof getReportDataQuerySchema>;
export type ExportReportInput = z.infer<typeof exportReportInputSchema>;
