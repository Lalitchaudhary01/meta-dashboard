import { z } from "zod";

export const whatsappSetupSchema = z.object({
  portfolioId: z.string().trim().min(4, "Enter a valid Business Portfolio ID"),
  wabaId: z.string().trim().min(4, "Enter your Meta WABA ID"),
  businessName: z.string().trim().min(2, "Enter a business display name"),
  countryCode: z.string().trim().regex(/^\+\d{1,4}$/, "Use format like +91 or +1"),
  phoneNumber: z.string().trim().regex(/^[\d\s()-]{7,15}$/, "Enter a valid phone number"),
  displayName: z.string().trim().min(2, "Enter verified display name"),
  phoneNumberId: z.string().trim().min(4, "Enter your Meta Phone Number ID"),
});

export const createWhatsAppAccountSchema = whatsappSetupSchema.extend({
  accessToken: z
    .string()
    .trim()
    .min(10, "Access token looks too short")
    .optional()
    .or(z.literal("")),
  validateOnCreate: z.boolean().optional().default(true),
});

export const updateWhatsAppAccountSchema = z.object({
  id: z.string().uuid("Invalid account ID"),
  businessName: z.string().trim().min(2).max(100).optional(),
  displayName: z.string().trim().min(2).max(100).optional(),
  displayPhoneNumber: z.string().trim().min(7).max(24).optional(),
  phoneNumberId: z.string().trim().min(4).optional(),
  accessToken: z.string().trim().min(10).optional().or(z.literal("")),
  status: z
    .enum([
      "NOT_CONNECTED",
      "PENDING_SETUP",
      "CONNECTED",
      "REQUIRES_ATTENTION",
      "DISCONNECTED",
    ])
    .optional(),
});

export const deleteWhatsAppAccountSchema = z.object({
  id: z.string().uuid("Invalid account ID"),
});

export const getWhatsAppAccountByIdSchema = z.object({
  id: z.string().uuid("Invalid account ID"),
});

export const validateWhatsAppAccountSchema = z.object({
  id: z.string().uuid("Invalid account ID"),
});

export type WhatsAppSetupValues = z.infer<typeof whatsappSetupSchema>;
export type CreateWhatsAppAccountInput = z.infer<typeof createWhatsAppAccountSchema>;
export type UpdateWhatsAppAccountInput = z.infer<typeof updateWhatsAppAccountSchema>;
