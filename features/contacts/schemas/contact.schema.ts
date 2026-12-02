import { z } from "zod";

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
  optInStatus: z.enum(["opted_in", "pending", "opted_out"]),
  optInSource: z
    .string()
    .trim()
    .min(2, "Specify opt-in source or collection channel"),
  notes: z.string().trim().max(500, "Notes cannot exceed 500 characters"),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;

