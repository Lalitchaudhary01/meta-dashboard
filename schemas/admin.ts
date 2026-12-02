import { z } from "zod";

export const inviteMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Name is too long"),
  email: z.string().trim().email("Enter a valid work email address"),
  roleId: z.string().min(1, "Select a role"),
  department: z.enum([
    "Support",
    "Sales",
    "Marketing",
    "Operations",
    "Engineering",
  ]),
  invitationMessage: z.string().trim().max(300),
});

export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(40, "Role name is too long")
    .refine(
      (val) => val.toLowerCase() !== "super admin",
      "Super Admin role is not permitted in workspace RBAC"
    ),
  description: z
    .string()
    .trim()
    .min(6, "Provide a brief role description")
    .max(200),
});

export const whatsappSetupSchema = z.object({
  portfolioId: z.string().trim().min(4, "Enter a demo Business Portfolio ID"),
  wabaId: z.string().trim().min(4, "Enter a demo WABA ID"),
  businessName: z.string().trim().min(2, "Enter a business display name"),
  countryCode: z.string().trim().regex(/^\+\d{1,4}$/, "Use format like +1"),
  phoneNumber: z.string().trim().regex(/^[\d\s()-]{7,15}$/, "Enter valid phone"),
  displayName: z.string().trim().min(2, "Enter display name"),
  phoneNumberId: z.string().trim().min(4, "Enter demo Phone Number ID"),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(3, "Key name must be at least 3 characters"),
  expiration: z.enum(["30_days", "90_days", "1_year", "never"]),
  description: z.string().trim().max(200),
  permissions: z.array(z.string()).min(1, "Select at least one permission"),
});

export const webhookFormSchema = z.object({
  name: z.string().trim().min(3, "Webhook name must be at least 3 characters"),
  endpointUrl: z
    .string()
    .trim()
    .url("Enter a valid https:// endpoint URL")
    .refine((u) => u.startsWith("https://"), "Endpoint URL must use HTTPS"),
  enabled: z.boolean(),
});

export type InviteMemberValues = z.infer<typeof inviteMemberSchema>;
export type CreateRoleValues = z.infer<typeof createRoleSchema>;
export type WhatsAppSetupValues = z.infer<typeof whatsappSetupSchema>;
export type CreateApiKeyValues = z.infer<typeof createApiKeySchema>;
export type WebhookFormValues = z.infer<typeof webhookFormSchema>;

