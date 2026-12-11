import { z } from "zod";

const gstinRegex =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const billingInfoSchema = z.object({
  billingContact: z.string().trim().min(2, "Billing contact name is required"),
  billingEmail: z.string().trim().email("Enter a valid billing email"),
  businessName: z.string().trim().min(2, "Business name is required"),
  legalName: z.string().trim().max(160).optional().default(""),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => v === "" || gstinRegex.test(v),
      "Enter a valid 15-character Indian GSTIN (e.g. 27ABCDE1234F1Z5)"
    )
    .optional()
    .default(""),
  billingAddress: z.string().trim().min(5, "Billing address is required"),
  city: z.string().trim().max(80).optional().default(""),
  state: z.string().trim().max(80).optional().default(""),
  country: z.string().trim().min(2, "Country is required"),
  postalCode: z.string().trim().max(20).optional().default(""),
  pinCode: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[1-9][0-9]{5}$/.test(v), "Enter a valid 6-digit PIN code")
    .optional()
    .default(""),
  currency: z.string().trim().min(3, "Currency is required"),
  taxRatePercent: z.number().min(0).max(50).optional().default(18),
});

export const usageAlertsSchema = z.object({
  monthlyMessageThreshold: z
    .number()
    .min(100, "Threshold must be at least 100 messages")
    .max(50_000_000, "Threshold is too high"),
  warningPercent: z
    .number()
    .min(10, "Minimum warning is 10%")
    .max(99, "Maximum warning is 99%"),
  emailAlerts: z.boolean(),
  inAppAlerts: z.boolean(),
});

export const planTierSchema = z.enum([
  "FREE",
  "STARTER",
  "GROWTH",
  "BUSINESS",
  "ENTERPRISE",
]);

export const billingIntervalSchema = z.enum(["MONTHLY", "ANNUAL"]);

export const createCheckoutSessionSchema = z.object({
  planCode: planTierSchema,
  billingInterval: billingIntervalSchema.default("MONTHLY"),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

export const changePlanSchema = z.object({
  targetPlanCode: planTierSchema,
  billingInterval: billingIntervalSchema.default("MONTHLY"),
});

export const cancelSubscriptionSchema = z.object({
  immediate: z.boolean().optional().default(false),
  reason: z.string().trim().max(300).optional().default("Requested by workspace admin"),
});

export const paginationQuerySchema = z.object({
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(20),
});

export const usageHistoryQuerySchema = z.object({
  periodKey: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Use YYYY-MM period format")
    .optional(),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

export const invoiceIdSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID"),
});

export type BillingInfoFormValues = z.infer<typeof billingInfoSchema>;
export type UsageAlertsFormValues = z.infer<typeof usageAlertsSchema>;
export type CreateCheckoutSessionInput = z.infer<
  typeof createCheckoutSessionSchema
>;
export type ChangePlanInput = z.infer<typeof changePlanSchema>;
export type CancelSubscriptionInput = z.infer<typeof cancelSubscriptionSchema>;
