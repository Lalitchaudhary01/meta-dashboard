import type {
  CampaignAnalyticsDTO,
  CampaignCategoryCode,
} from "../types/campaign.types";

const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export interface AudienceCandidateContact {
  id: string;
  fullName: string;
  firstName?: string | null;
  countryCode: string;
  phoneNumber: string;
  normalizedPhoneNumber: string;
  email?: string | null;
  company?: string | null;
  country?: string | null;
  city?: string | null;
  leadStatus: string;
  tags: string[];
  optInStatus: "opted_in" | "pending" | "opted_out";
}

export function isValidE164Normalized(normalizedPhone: string): boolean {
  return E164_REGEX.test(normalizedPhone.trim());
}

export function categoryRequiresMarketingConsent(
  category: CampaignCategoryCode
): boolean {
  return category !== "UTILITY";
}

/**
 * Pure audience evaluator:
 * - Deduplicates contacts by contact id & normalized phone number
 * - Excludes invalid E.164 phones
 * - Always excludes OPTED_OUT contacts
 * - Excludes PENDING/missing consent when campaign requires marketing opt-in
 */
export function evaluateCampaignAudience<T extends AudienceCandidateContact>(
  candidates: readonly T[],
  category: CampaignCategoryCode
): {
  totalMatched: number;
  eligible: T[];
  invalidPhone: T[];
  optedOut: T[];
  missingConsent: T[];
  deduplicatedCount: number;
} {
  const seenContactIds = new Set<string>();
  const seenPhones = new Set<string>();
  const eligible: T[] = [];
  const invalidPhone: T[] = [];
  const optedOut: T[] = [];
  const missingConsent: T[] = [];
  let deduplicatedCount = 0;

  const requireOptIn = categoryRequiresMarketingConsent(category);

  for (const contact of candidates) {
    if (seenContactIds.has(contact.id)) {
      continue;
    }
    seenContactIds.add(contact.id);

    if (!isValidE164Normalized(contact.normalizedPhoneNumber)) {
      invalidPhone.push(contact);
      continue;
    }

    if (seenPhones.has(contact.normalizedPhoneNumber)) {
      deduplicatedCount += 1;
      continue;
    }
    seenPhones.add(contact.normalizedPhoneNumber);

    if (contact.optInStatus === "opted_out") {
      optedOut.push(contact);
      continue;
    }

    if (requireOptIn && contact.optInStatus !== "opted_in") {
      missingConsent.push(contact);
      continue;
    }

    eligible.push(contact);
  }

  return {
    totalMatched:
      eligible.length +
      invalidPhone.length +
      optedOut.length +
      missingConsent.length +
      deduplicatedCount,
    eligible,
    invalidPhone,
    optedOut,
    missingConsent,
    deduplicatedCount,
  };
}

/**
 * Resolves ordered template body parameters for a single recipient, supporting
 * contact attribute tokens ({{contact.name}}, {{contact.company}}, etc.) and fallback defaults.
 */
export function resolveRecipientTemplateParameters(
  variableKeys: readonly string[],
  mappings: Array<{
    variableKey: string;
    sourceField: string;
    defaultValue?: string | null;
  }>,
  contact: {
    fullName: string;
    firstName?: string | null;
    company?: string | null;
    city?: string | null;
    country?: string | null;
    email?: string | null;
    normalizedPhoneNumber?: string;
  }
): string[] {
  const sortedKeys = [...variableKeys]
    .map((k) => k.replace(/[{}]/g, ""))
    .filter(Boolean)
    .sort((a, b) => Number(a) - Number(b));

  const mapByKey = new Map(
    mappings.map((m) => [m.variableKey.replace(/[{}]/g, ""), m])
  );

  const firstName =
    contact.firstName?.trim() || contact.fullName.trim().split(/\s+/)[0] || "";

  return sortedKeys.map((key) => {
    const mapping = mapByKey.get(key);
    const expr = mapping?.sourceField?.trim() ?? "";
    const fallback = mapping?.defaultValue?.trim() ?? "";

    if (!expr) {
      return fallback;
    }

    const tokenLower = expr.toLowerCase();
    let resolved = expr;

    if (tokenLower === "{{contact.name}}" || tokenLower === "{{contact.fullname}}") {
      resolved = contact.fullName;
    } else if (tokenLower === "{{contact.firstname}}") {
      resolved = firstName;
    } else if (tokenLower === "{{contact.company}}") {
      resolved = contact.company ?? "";
    } else if (tokenLower === "{{contact.city}}") {
      resolved = contact.city ?? "";
    } else if (tokenLower === "{{contact.country}}") {
      resolved = contact.country ?? "";
    } else if (tokenLower === "{{contact.email}}") {
      resolved = contact.email ?? "";
    } else if (tokenLower === "{{contact.phone}}") {
      resolved = contact.normalizedPhoneNumber ?? "";
    }

    return resolved.trim() || fallback;
  });
}

export function validateScheduleDateTime(
  scheduledAtInput: string,
  nowMs = Date.now()
): { valid: boolean; date?: Date; error?: string } {
  const parsed = new Date(scheduledAtInput);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, error: "Invalid schedule date/time format." };
  }
  // Allow 30s tolerance for clock skew while rejecting past dates
  if (parsed.getTime() < nowMs - 30_000) {
    return {
      valid: false,
      error: "Scheduled date and time cannot be in the past.",
    };
  }
  return { valid: true, date: parsed };
}

export function isTemplateCompatibleWithAccount(
  templateAccountId: string | null | undefined,
  campaignAccountId: string | null | undefined
): boolean {
  if (!campaignAccountId) return true;
  if (!templateAccountId) return true;
  return templateAccountId === campaignAccountId;
}

export function calculateCampaignAnalyticsMetrics(counts: {
  totalTargeted: number;
  pendingCount: number;
  queuedCount: number;
  processingCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedCount: number;
}): CampaignAnalyticsDTO {
  const deliveryRate =
    counts.sentCount > 0
      ? Math.round((counts.deliveredCount / counts.sentCount) * 100)
      : 0;
  const readRate =
    counts.deliveredCount > 0
      ? Math.round((counts.readCount / counts.deliveredCount) * 100)
      : 0;

  return {
    ...counts,
    deliveryRate,
    readRate,
  };
}
