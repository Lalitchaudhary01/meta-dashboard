export const ANALYTICS_CACHE_TTL_MS = 30_000;
export const EXPORT_MAX_ROWS = 5_000;
export const ANALYTICS_MAX_CUSTOM_DAYS = 366;

export const REPORT_TYPES = [
  "MESSAGES",
  "CAMPAIGNS",
  "CONTACTS",
  "TEAM",
  "AUTOMATION",
] as const;

export type ReportTypeCode = (typeof REPORT_TYPES)[number];

export const EXPORT_FORMATS = ["csv", "excel"] as const;
export type ExportFormatCode = (typeof EXPORT_FORMATS)[number];

export const RESPONSE_TIME_METHODOLOGY =
  "Average First Response Time measures the elapsed minutes between the first customer INBOUND message and the earliest subsequent OUTBOUND agent/system reply per conversation within the active range (returns N/A if no inbound-to-outbound reply pair exists). Average Resolution Time measures (updatedAt - createdAt) in minutes across CLOSED/ARCHIVED conversations updated in range.";

export const MESSAGE_STATUS_DEFINITIONS = {
  PENDING: "Queued locally or awaiting worker dispatch (QUEUED).",
  SENT: "Accepted by Meta Cloud API; delivery to recipient device not yet confirmed.",
  DELIVERED: "Confirmed delivered receipt (DELIVERED or READ) from Meta webhook.",
  READ: "Confirmed customer read receipt (READ) from Meta webhook.",
  FAILED: "Rejected or failed delivery (FAILED) with Meta error diagnostics.",
} as const;
