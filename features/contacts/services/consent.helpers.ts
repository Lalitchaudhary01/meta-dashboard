/**
 * Pure marketing consent filter & deduplication helper used by Campaigns and tests.
 */
export function filterEligibleMarketingRecipients<
  T extends {
    id: string;
    normalizedPhoneNumber: string;
    optInStatus: "opted_in" | "pending" | "opted_out";
  },
>(
  contacts: readonly T[]
): {
  eligible: T[];
  excludedOptOutCount: number;
  excludedPendingCount: number;
  deduplicatedCount: number;
} {
  const seenPhones = new Set<string>();
  const eligible: T[] = [];
  let excludedOptOutCount = 0;
  let excludedPendingCount = 0;
  let deduplicatedCount = 0;

  for (const contact of contacts) {
    if (seenPhones.has(contact.normalizedPhoneNumber)) {
      deduplicatedCount += 1;
      continue;
    }
    seenPhones.add(contact.normalizedPhoneNumber);

    if (contact.optInStatus === "opted_out") {
      excludedOptOutCount += 1;
      continue;
    }
    if (contact.optInStatus === "pending") {
      excludedPendingCount += 1;
      continue;
    }

    eligible.push(contact);
  }

  return {
    eligible,
    excludedOptOutCount,
    excludedPendingCount,
    deduplicatedCount,
  };
}

