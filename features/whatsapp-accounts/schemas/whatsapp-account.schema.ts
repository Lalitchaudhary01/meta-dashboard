import { z } from "zod";

export const whatsappSetupSchema = z.object({
  portfolioId: z.string().trim().min(4, "Enter a demo Business Portfolio ID"),
  wabaId: z.string().trim().min(4, "Enter a demo WABA ID"),
  businessName: z.string().trim().min(2, "Enter a business display name"),
  countryCode: z.string().trim().regex(/^\+\d{1,4}$/, "Use format like +1"),
  phoneNumber: z.string().trim().regex(/^[\d\s()-]{7,15}$/, "Enter valid phone"),
  displayName: z.string().trim().min(2, "Enter display name"),
  phoneNumberId: z.string().trim().min(4, "Enter demo Phone Number ID"),
});

export type WhatsAppSetupValues = z.infer<typeof whatsappSetupSchema>;

