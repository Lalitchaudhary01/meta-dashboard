import type { ScheduledMessageStatusCode } from "../types/scheduled.types";

export const SCHEDULED_STATUSES: readonly ScheduledMessageStatusCode[] = [
  "DRAFT",
  "SCHEDULED",
  "QUEUED",
  "PROCESSING",
  "SENT",
  "DELIVERED",
  "READ",
  "FAILED",
  "CANCELLED",
];

export const SCHEDULED_TIMEZONES: readonly string[] = [
  "Asia/Kolkata",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Singapore",
  "UTC",
];
