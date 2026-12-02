import { z } from "zod";

export const templateWizardSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Template name must be at least 3 characters")
    .max(64, "Template name is too long")
    .regex(
      /^[a-z0-9_]+$/,
      "Use lowercase letters, numbers, and underscores only (Meta naming rule)"
    ),
  category: z.enum(["Marketing", "Utility", "Authentication"]),
  language: z.string().min(2, "Select a language"),
  headerType: z.enum(["none", "text", "image", "video", "document"]),
  headerText: z.string().trim().max(60, "Text header max 60 characters"),
  body: z
    .string()
    .trim()
    .min(10, "Message body must be at least 10 characters")
    .max(1024, "WhatsApp template body max 1,024 characters"),
  footer: z.string().trim().max(60, "Footer max 60 characters"),
});

export type TemplateWizardValues = z.infer<typeof templateWizardSchema>;

