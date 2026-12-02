import type {
  TemplateCategoryCode,
  TemplateHeaderTypeCode,
  TemplateStatusCode,
} from "../types/template.types";

export const TEMPLATE_CATEGORIES: ReadonlyArray<{
  code: TemplateCategoryCode;
  label: string;
  description: string;
  estimatedCostUsd: number;
}> = [
  {
    code: "UTILITY",
    label: "Utility",
    description:
      "Order confirmations, shipping alerts, billing updates, and account notifications.",
    estimatedCostUsd: 0.012,
  },
  {
    code: "MARKETING",
    label: "Marketing",
    description:
      "Promotions, product announcements, re-engagement offers, and newsletters.",
    estimatedCostUsd: 0.045,
  },
  {
    code: "AUTHENTICATION",
    label: "Authentication",
    description:
      "One-time passcodes (OTP), login verification, and account recovery.",
    estimatedCostUsd: 0.008,
  },
];

export const TEMPLATE_LANGUAGES: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  { code: "en_US", label: "English (US)" },
  { code: "en_GB", label: "English (UK)" },
  { code: "en_IN", label: "English (IN)" },
  { code: "es", label: "Spanish" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "pt_BR", label: "Portuguese (BR)" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
];

export const TEMPLATE_STATUSES: ReadonlyArray<{
  code: TemplateStatusCode;
  label: string;
}> = [
  { code: "DRAFT", label: "Draft" },
  { code: "PENDING", label: "Pending" },
  { code: "APPROVED", label: "Approved" },
  { code: "REJECTED", label: "Rejected" },
  { code: "PAUSED", label: "Paused" },
  { code: "DISABLED", label: "Disabled" },
];

export const TEMPLATE_HEADER_TYPES: ReadonlyArray<{
  code: TemplateHeaderTypeCode;
  label: string;
}> = [
  { code: "NONE", label: "No Header" },
  { code: "TEXT", label: "Text" },
  { code: "IMAGE", label: "Image" },
  { code: "VIDEO", label: "Video" },
  { code: "DOCUMENT", label: "Document" },
];

export const TEMPLATE_LIMITS = {
  NAME_MIN: 3,
  NAME_MAX: 64,
  HEADER_TEXT_MAX: 60,
  BODY_MIN: 10,
  BODY_MAX: 1024,
  FOOTER_MAX: 60,
  MAX_BUTTONS: 3,
  MAX_URL_BUTTONS: 2,
  MAX_PHONE_BUTTONS: 1,
  BUTTON_LABEL_MAX: 25,
} as const;
