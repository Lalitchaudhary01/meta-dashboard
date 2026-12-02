import {
  ANALYTICS_DAILY_VOLUME,
  ANALYTICS_KPIS_BY_RANGE,
  CONTACT_GROWTH_SERIES,
  DEMO_AGENT_PERFORMANCE,
  MESSAGE_CATEGORY_BREAKDOWN,
  MESSAGE_ERROR_BREAKDOWN,
  PEAK_MESSAGING_HOURS,
  TEAM_RESOLUTION_TRENDS,
} from "@/config/modules-demo-data";
import type {
  AnalyticsRangePreset,
  AnalyticsRangeSelection,
  ScheduledMessage,
} from "@/types/modules";

const RANGE_LABELS: Record<AnalyticsRangePreset, string> = {
  today: "Today",
  last_7_days: "Last 7 Days",
  last_30_days: "Last 30 Days",
  last_90_days: "Last 90 Days",
  custom: "Custom Range",
};

export function getAnalyticsRangeLabel(selection: AnalyticsRangeSelection): string {
  if (selection.preset === "custom" && selection.custom) {
    return `${selection.custom.from} → ${selection.custom.to}`;
  }
  return RANGE_LABELS[selection.preset];
}

export function getAnalyticsSnapshot(selection: AnalyticsRangeSelection) {
  const kpis = ANALYTICS_KPIS_BY_RANGE[selection.preset];
  const dailyVolume = ANALYTICS_DAILY_VOLUME[selection.preset];

  const totalSent = dailyVolume.reduce((acc, p) => acc + p.sent, 0);
  const totalDelivered = dailyVolume.reduce((acc, p) => acc + p.delivered, 0);
  const totalRead = dailyVolume.reduce((acc, p) => acc + p.read, 0);
  const totalFailed = dailyVolume.reduce((acc, p) => acc + p.failed, 0);
  const totalIncoming = dailyVolume.reduce((acc, p) => acc + p.incoming, 0);
  const totalOutgoing = dailyVolume.reduce((acc, p) => acc + p.outgoing, 0);

  return {
    rangeLabel: getAnalyticsRangeLabel(selection),
    kpis,
    dailyVolume,
    totals: {
      sent: totalSent,
      delivered: totalDelivered,
      read: totalRead,
      failed: totalFailed,
      incoming: totalIncoming,
      outgoing: totalOutgoing,
      deliveryRate: totalSent > 0 ? (totalDelivered / totalSent) * 100 : 0,
      readRate: totalDelivered > 0 ? (totalRead / totalDelivered) * 100 : 0,
      failedRate: totalSent > 0 ? (totalFailed / totalSent) * 100 : 0,
      responseRate:
        totalOutgoing > 0 ? Math.min(100, (totalIncoming / totalOutgoing) * 100) : 0,
      avgResponseMinutes: 4.9,
    },
    categories: MESSAGE_CATEGORY_BREAKDOWN,
    peakHours: PEAK_MESSAGING_HOURS,
    contactGrowth: CONTACT_GROWTH_SERIES,
    errors: MESSAGE_ERROR_BREAKDOWN,
    agents: DEMO_AGENT_PERFORMANCE,
    resolutionTrends: TEAM_RESOLUTION_TRENDS,
  };
}

export function buildScheduledMessagesCsv(
  messages: readonly ScheduledMessage[]
): string {
  const header = [
    "Recipient",
    "Phone",
    "Type",
    "Date",
    "Time",
    "Timezone",
    "Status",
    "Created By",
    "Preview",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = messages.map((m) =>
    [
      esc(m.recipientName),
      esc(m.phoneNumber),
      esc(m.messageType),
      esc(m.scheduledDate),
      esc(m.scheduledTime),
      esc(m.timezone),
      esc(m.status),
      esc(m.createdBy),
      esc(m.messagePreview),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function buildMessageReportCsv(
  dailyVolume: ReturnType<typeof getAnalyticsSnapshot>["dailyVolume"]
): string {
  const header = ["Date", "Incoming", "Outgoing", "Sent", "Delivered", "Read", "Failed"].join(",");
  const rows = dailyVolume.map((row) =>
    [
      row.date,
      row.incoming,
      row.outgoing,
      row.sent,
      row.delivered,
      row.read,
      row.failed,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

