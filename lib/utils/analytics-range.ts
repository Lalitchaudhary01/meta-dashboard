import type {
  AnalyticsRangePreset,
  AnalyticsRangeSelection,
} from "@/types/modules";

const RANGE_LABELS: Record<AnalyticsRangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  last_7_days: "Last 7 Days",
  last_30_days: "Last 30 Days",
  this_month: "This Month",
  last_month: "Last Month",
  last_90_days: "Last 90 Days",
  custom: "Custom Range",
};

export function getAnalyticsRangeLabel(
  selection: AnalyticsRangeSelection
): string {
  if (selection.preset === "custom" && selection.custom) {
    return `${selection.custom.from} → ${selection.custom.to}`;
  }
  return RANGE_LABELS[selection.preset] ?? "Last 30 Days";
}
