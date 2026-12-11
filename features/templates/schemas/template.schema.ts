import { z } from "zod";
import { isSafePublicHttpsUrl } from "@/lib/security/url-safety";
import { TEMPLATE_LIMITS } from "../constants/template.constants";
import { extractTemplateVariables } from "../services/template.client.service";

const rawCategorySchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]));

const rawHeaderTypeSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(z.enum(["NONE", "TEXT", "IMAGE", "VIDEO", "DOCUMENT"]));

const rawButtonTypeSchema = z
  .string()
  .trim()
  .transform((val) => {
    const up = val.toUpperCase();
    if (up === "PHONE") return "PHONE_NUMBER";
    return up;
  })
  .pipe(z.enum(["QUICK_REPLY", "URL", "PHONE_NUMBER"]));

export const templateButtonInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    type: rawButtonTypeSchema,
    label: z
      .string()
      .trim()
      .min(1, "Button label is required")
      .max(
        TEMPLATE_LIMITS.BUTTON_LABEL_MAX,
        `Button label cannot exceed ${TEMPLATE_LIMITS.BUTTON_LABEL_MAX} characters`
      ),
    value: z.string().trim().max(500).optional(),
  })
  .superRefine((btn, ctx) => {
    if (btn.type === "URL") {
      let validPublicUrl = false;
      try {
        const parsed = new URL(btn.value ?? "");
        validPublicUrl =
          (parsed.protocol === "https:" || parsed.protocol === "http:") &&
          isSafePublicHttpsUrl(btn.value!.replace(/^http:/i, "https:"));
      } catch {
        validPublicUrl = false;
      }
      if (!btn.value || !validPublicUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["value"],
          message: `URL button "${btn.label}" requires a valid public http(s):// URL`,
        });
      }
    }
    if (btn.type === "PHONE_NUMBER") {
      const digits = (btn.value ?? "").replace(/[^\d]/g, "");
      if (digits.length < 7 || digits.length > 15) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["value"],
          message: `Phone button "${btn.label}" requires a valid phone number`,
        });
      }
    }
  });

export const templateNameSchema = z
  .string()
  .trim()
  .min(
    TEMPLATE_LIMITS.NAME_MIN,
    `Template name must be at least ${TEMPLATE_LIMITS.NAME_MIN} characters`
  )
  .max(TEMPLATE_LIMITS.NAME_MAX, "Template name cannot exceed 64 characters")
  .regex(
    /^[a-z0-9_]+$/,
    "Use lowercase letters, numbers, and underscores only (Meta naming rule)"
  );

export const templateBodySchema = z
  .string()
  .trim()
  .min(
    TEMPLATE_LIMITS.BODY_MIN,
    `Message body must be at least ${TEMPLATE_LIMITS.BODY_MIN} characters`
  )
  .max(
    TEMPLATE_LIMITS.BODY_MAX,
    `WhatsApp template body max ${TEMPLATE_LIMITS.BODY_MAX} characters`
  )
  .superRefine((body, ctx) => {
    if (/\{\{0+\}\}/.test(body)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Variables must start at {{1}} ({{0}} is not allowed by Meta)",
      });
      return;
    }
    const vars = extractTemplateVariables(body).map(Number);
    for (let i = 0; i < vars.length; i += 1) {
      if (vars[i] !== i + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Template variables must be sequential starting from {{1}} (missing {{${i + 1}}})`,
        });
        break;
      }
    }
  });

export const createTemplateSchema = z
  .object({
    name: templateNameSchema,
    category: rawCategorySchema,
    language: z.string().trim().min(2, "Select a language").max(40),
    headerType: rawHeaderTypeSchema.default("NONE"),
    headerText: z
      .string()
      .trim()
      .max(
        TEMPLATE_LIMITS.HEADER_TEXT_MAX,
        `Text header max ${TEMPLATE_LIMITS.HEADER_TEXT_MAX} characters`
      )
      .optional()
      .default(""),
    body: templateBodySchema,
    footer: z
      .string()
      .trim()
      .max(
        TEMPLATE_LIMITS.FOOTER_MAX,
        `Footer max ${TEMPLATE_LIMITS.FOOTER_MAX} characters`
      )
      .optional()
      .default(""),
    buttons: z
      .array(templateButtonInputSchema)
      .max(TEMPLATE_LIMITS.MAX_BUTTONS, "At most 3 buttons are allowed")
      .optional()
      .default([]),
    sampleValues: z.record(z.string(), z.string().trim().max(250)).optional().default({}),
    whatsappAccountId: z.string().uuid().optional().nullable(),
    submitAfterCreate: z.boolean().optional().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.headerType === "TEXT" && !val.headerText.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["headerText"],
        message: "Header text is required when header type is TEXT",
      });
    }
    const urlCount = val.buttons.filter((b) => b.type === "URL").length;
    const phoneCount = val.buttons.filter((b) => b.type === "PHONE_NUMBER").length;
    if (urlCount > TEMPLATE_LIMITS.MAX_URL_BUTTONS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buttons"],
        message: "At most 2 URL buttons are permitted by Meta WhatsApp templates",
      });
    }
    if (phoneCount > TEMPLATE_LIMITS.MAX_PHONE_BUTTONS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buttons"],
        message: "At most 1 phone number button is permitted",
      });
    }
  });

export const updateTemplateSchema = z
  .object({
    id: z.string().uuid("Invalid template ID"),
    name: templateNameSchema.optional(),
    category: rawCategorySchema.optional(),
    language: z.string().trim().min(2).max(40).optional(),
    headerType: rawHeaderTypeSchema.optional(),
    headerText: z
      .string()
      .trim()
      .max(TEMPLATE_LIMITS.HEADER_TEXT_MAX)
      .optional(),
    body: templateBodySchema.optional(),
    footer: z.string().trim().max(TEMPLATE_LIMITS.FOOTER_MAX).optional(),
    buttons: z
      .array(templateButtonInputSchema)
      .max(TEMPLATE_LIMITS.MAX_BUTTONS)
      .optional(),
    sampleValues: z.record(z.string(), z.string().trim().max(250)).optional(),
    whatsappAccountId: z.string().uuid().optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.headerType === "TEXT" && val.headerText !== undefined && !val.headerText.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["headerText"],
        message: "Header text is required when header type is TEXT",
      });
    }
  });

export const templateIdSchema = z.object({
  id: z.string().uuid("Invalid template ID"),
});

export const submitTemplateSchema = z.object({
  id: z.string().uuid("Invalid template ID"),
  whatsappAccountId: z.string().uuid().optional(),
});

export const syncTemplateStatusSchema = z.object({
  templateId: z.string().uuid().optional(),
  whatsappAccountId: z.string().uuid().optional(),
});

export const getTemplatesQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  category: z
    .enum(["ALL", "MARKETING", "UTILITY", "AUTHENTICATION"])
    .optional()
    .default("ALL"),
  language: z.string().trim().max(40).optional().default("ALL"),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "PENDING",
      "APPROVED",
      "REJECTED",
      "PAUSED",
      "DISABLED",
    ])
    .optional()
    .default("ALL"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(10),
});

// UI Wizard form schema preserving form ergonomics while enforcing Meta naming & limits
export const templateWizardSchema = z.object({
  name: templateNameSchema,
  category: z.enum(["Marketing", "Utility", "Authentication"]),
  language: z.string().trim().min(2, "Select a language"),
  headerType: z.enum(["none", "text", "image", "video", "document"]),
  headerText: z
    .string()
    .trim()
    .max(
      TEMPLATE_LIMITS.HEADER_TEXT_MAX,
      `Text header max ${TEMPLATE_LIMITS.HEADER_TEXT_MAX} characters`
    ),
  body: templateBodySchema,
  footer: z
    .string()
    .trim()
    .max(
      TEMPLATE_LIMITS.FOOTER_MAX,
      `Footer max ${TEMPLATE_LIMITS.FOOTER_MAX} characters`
    ),
});

export type TemplateWizardValues = z.infer<typeof templateWizardSchema>;
export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type GetTemplatesQueryInput = z.infer<typeof getTemplatesQuerySchema>;
