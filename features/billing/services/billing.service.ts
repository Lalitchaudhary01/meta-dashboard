import type { BillingUsageHistoryEntry } from "@/types/settings";

export function buildUsageHistoryCsv(
  rows: readonly BillingUsageHistoryEntry[]
): string {
  const header = [
    "Date",
    "Message Category",
    "Messages Sent (Demo)",
    "Delivered (Demo)",
    "Estimated Cost USD (Illustrative)",
    "Status",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((row) =>
    [
      esc(row.date),
      esc(row.category),
      String(row.messagesSent),
      String(row.delivered),
      row.estimatedCostUsd.toFixed(2),
      esc(row.status),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

