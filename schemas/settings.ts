import { z } from "zod";

export const workspaceProfileSchema = z.object({
  workspaceName: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters")
    .max(60, "Workspace name is too long"),
  companyLegalName: z
    .string()
    .trim()
    .min(2, "Company legal name is required")
    .max(100),
  companyEmail: z.string().trim().email("Enter a valid company email"),
  companyPhone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(24),
  websiteUrl: z
    .string()
    .trim()
    .url("Enter a valid website URL (including https://)"),
  businessDescription: z.string().trim().max(400),
});

export const businessInfoSchema = z.object({
  address: z.string().trim().min(4, "Enter business street address").max(160),
  country: z.string().trim().min(2, "Select or enter a country"),
  state: z.string().trim().min(2, "Enter state / province"),
  city: z.string().trim().min(2, "Enter city"),
  postalCode: z.string().trim().min(3, "Enter postal / ZIP code").max(20),
  timezone: z.string().trim().min(2, "Select business timezone"),
  defaultCountryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Use dialing code format like +1 or +91"),
});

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

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(6, "Enter your current demo password (min 6 chars)"),
    newPassword: z
      .string()
      .min(10, "New password must be at least 10 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/\d/, "Include at least one number"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((vals) => vals.newPassword === vals.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const updateEmailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

export const twoFactorCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit demo verification code (e.g. 482910)"),
});

export type WorkspaceProfileFormValues = z.infer<typeof workspaceProfileSchema>;
export type BusinessInfoFormValues = z.infer<typeof businessInfoSchema>;
export type BillingInfoFormValues = z.infer<typeof billingInfoSchema>;
export type UsageAlertsFormValues = z.infer<typeof usageAlertsSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type UpdateEmailFormValues = z.infer<typeof updateEmailSchema>;
export type TwoFactorCodeFormValues = z.infer<typeof twoFactorCodeSchema>;

