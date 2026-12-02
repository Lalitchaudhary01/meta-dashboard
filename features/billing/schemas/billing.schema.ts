import { z } from "zod";

export const billingInfoSchema = z.object({
  billingContact: z.string().trim().min(2, "Billing contact name is required"),
  billingEmail: z.string().trim().email("Enter a valid billing email"),
  businessName: z.string().trim().min(2, "Business name is required"),
  billingAddress: z.string().trim().min(5, "Billing address is required"),
  country: z.string().trim().min(2, "Country is required"),
  currency: z.string().trim().min(3, "Currency is required"),
});

export const usageAlertsSchema = z.object({
  monthlyMessageThreshold: z
    .number()
    .min(1000, "Threshold must be at least 1,000 messages")
    .max(10000000, "Threshold is too high"),
  warningPercent: z
    .number()
    .min(10, "Minimum warning is 10%")
    .max(99, "Maximum warning is 99%"),
  emailAlerts: z.boolean(),
  inAppAlerts: z.boolean(),
});

export type BillingInfoFormValues = z.infer<typeof billingInfoSchema>;
export type UsageAlertsFormValues = z.infer<typeof usageAlertsSchema>;

