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

export type WorkspaceProfileFormValues = z.infer<typeof workspaceProfileSchema>;
export type BusinessInfoFormValues = z.infer<typeof businessInfoSchema>;

