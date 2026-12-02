import type {
  CampaignCategoryCode,
  CampaignRecipientStatusCode,
  CampaignStatusCode,
} from "../types/campaign.types";

export const CAMPAIGN_CATEGORIES: ReadonlyArray<{
  code: CampaignCategoryCode;
  label: string;
  requiresMarketingConsent: boolean;
}> = [
  { code: "PROMOTIONAL", label: "Promotional", requiresMarketingConsent: true },
  { code: "UTILITY", label: "Utility", requiresMarketingConsent: false },
  { code: "ONBOARDING", label: "Onboarding", requiresMarketingConsent: true },
  { code: "RETENTION", label: "Retention", requiresMarketingConsent: true },
];

export const CAMPAIGN_STATUS_LIST: readonly CampaignStatusCode[] = [
  "DRAFT",
  "SCHEDULED",
  "QUEUED",
  "PROCESSING",
  "RUNNING",
  "PAUSED",
  "COMPLETED",
  "PARTIALLY_FAILED",
  "FAILED",
  "CANCELLED",
];

export const CAMPAIGN_RECIPIENT_STATUS_LIST: readonly CampaignRecipientStatusCode[] =
  [
    "PENDING",
    "QUEUED",
    "PROCESSING",
    "SENT",
    "DELIVERED",
    "READ",
    "FAILED",
    "SKIPPED",
  ];

export const CONTACT_VARIABLE_FIELD_OPTIONS: ReadonlyArray<{
  token: string;
  label: string;
}> = [
  { token: "{{contact.name}}", label: "Contact Full Name" },
  { token: "{{contact.firstName}}", label: "Contact First Name" },
  { token: "{{contact.company}}", label: "Contact Company" },
  { token: "{{contact.city}}", label: "Contact City" },
  { token: "{{contact.country}}", label: "Contact Country" },
  { token: "{{contact.email}}", label: "Contact Email" },
  { token: "{{contact.phone}}", label: "Contact Phone" },
];

export const CAMPAIGN_TIMEZONES: readonly string[] = [
  "Asia/Kolkata",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Singapore",
  "UTC",
];
