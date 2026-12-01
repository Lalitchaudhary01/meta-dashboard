import type {
  ActivityTimelineItem,
  CampaignPerformanceSummary,
  DashboardOverviewData,
  DateRangePreset,
  DateRangeSelection,
  KpiMetric,
  MessagingActivityPoint,
  RecentCampaignRow,
  WhatsAppConnectionState,
} from "@/types/dashboard";

export const DATE_RANGE_OPTIONS: ReadonlyArray<{
  value: DateRangePreset;
  label: string;
}> = [
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "this_month", label: "This month" },
  { value: "custom", label: "Custom range" },
];

/**
 * Default baseline demo metrics matching the Overview specification.
 * Clearly marked as demonstration data until Meta WhatsApp Cloud API is connected.
 */
const BASE_KPIS: readonly KpiMetric[] = [
  {
    id: "total-contacts",
    label: "Total Contacts",
    value: 2450,
    growth: 12.5,
    icon: "users",
    tone: "success",
    helperText: "Demo opted-in directory",
  },
  {
    id: "messages-sent",
    label: "Messages Sent",
    value: 12840,
    growth: 18.2,
    icon: "send",
    tone: "success",
    helperText: "Outbound templates & replies",
  },
  {
    id: "messages-delivered",
    label: "Messages Delivered",
    value: 11920,
    growth: 14.8,
    icon: "check-check",
    tone: "success",
    helperText: "92.8% delivery rate",
  },
  {
    id: "messages-read",
    label: "Messages Read",
    value: 9840,
    growth: 9.4,
    icon: "eye",
    tone: "success",
    helperText: "82.5% read rate",
  },
  {
    id: "active-conversations",
    label: "Active Conversations",
    value: 186,
    growth: 6.2,
    icon: "message-circle",
    tone: "success",
    helperText: "Open 24h service windows",
  },
  {
    id: "failed-messages",
    label: "Failed Messages",
    value: 42,
    growth: -3.1,
    icon: "alert-circle",
    tone: "danger",
    helperText: "0.33% bounce rate",
  },
];

const ACTIVITY_SERIES_BY_PRESET: Record<
  DateRangePreset,
  readonly MessagingActivityPoint[]
> = {
  today: [
    { date: "08:00", sent: 140, delivered: 132, read: 98 },
    { date: "10:00", sent: 290, delivered: 274, read: 215 },
    { date: "12:00", sent: 420, delivered: 396, read: 330 },
    { date: "14:00", sent: 360, delivered: 342, read: 288 },
    { date: "16:00", sent: 510, delivered: 484, read: 405 },
    { date: "18:00", sent: 390, delivered: 368, read: 310 },
  ],
  last_7_days: [
    { date: "Nov 25", sent: 1480, delivered: 1390, read: 1120 },
    { date: "Nov 26", sent: 1690, delivered: 1580, read: 1290 },
    { date: "Nov 27", sent: 1540, delivered: 1440, read: 1170 },
    { date: "Nov 28", sent: 1920, delivered: 1795, read: 1490 },
    { date: "Nov 29", sent: 2140, delivered: 1990, read: 1660 },
    { date: "Nov 30", sent: 1890, delivered: 1755, read: 1445 },
    { date: "Dec 01", sent: 2180, delivered: 1970, read: 1665 },
  ],
  last_30_days: [
    { date: "Nov 02", sent: 980, delivered: 910, read: 740 },
    { date: "Nov 06", sent: 1240, delivered: 1150, read: 940 },
    { date: "Nov 10", sent: 1420, delivered: 1320, read: 1090 },
    { date: "Nov 14", sent: 1360, delivered: 1265, read: 1030 },
    { date: "Nov 18", sent: 1680, delivered: 1560, read: 1280 },
    { date: "Nov 22", sent: 1820, delivered: 1695, read: 1410 },
    { date: "Nov 26", sent: 2050, delivered: 1910, read: 1590 },
    { date: "Nov 30", sent: 2290, delivered: 2110, read: 1760 },
  ],
  this_month: [
    { date: "Week 1", sent: 2640, delivered: 2450, read: 1980 },
    { date: "Week 2", sent: 3120, delivered: 2890, read: 2380 },
    { date: "Week 3", sent: 3480, delivered: 3240, read: 2690 },
    { date: "Week 4", sent: 3600, delivered: 3340, read: 2790 },
  ],
  custom: [
    { date: "Day 1", sent: 1320, delivered: 1240, read: 1010 },
    { date: "Day 2", sent: 1590, delivered: 1480, read: 1210 },
    { date: "Day 3", sent: 1740, delivered: 1625, read: 1350 },
    { date: "Day 4", sent: 1680, delivered: 1560, read: 1290 },
    { date: "Day 5", sent: 2010, delivered: 1875, read: 1550 },
    { date: "Day 6", sent: 2240, delivered: 2090, read: 1730 },
  ],
};

const CAMPAIGN_PERFORMANCE: CampaignPerformanceSummary = {
  totalCreated: 24,
  completed: 18,
  running: 2,
  scheduled: 4,
};

const RECENT_CAMPAIGNS: readonly RecentCampaignRow[] = [
  {
    id: "cmp-01",
    name: "Winter VIP Early Access",
    audience: "High-LTV Customers",
    sent: 4250,
    delivered: 4110,
    read: 3620,
    status: "Completed",
    createdDate: "Nov 29, 2026",
  },
  {
    id: "cmp-02",
    name: "Abandoned Cart Reminder",
    audience: "Checkout Drop-offs",
    sent: 1840,
    delivered: 1735,
    read: 1410,
    status: "Running",
    createdDate: "Dec 01, 2026",
  },
  {
    id: "cmp-03",
    name: "December Product Launch",
    audience: "All Newsletter Opt-ins",
    sent: 0,
    delivered: 0,
    read: 0,
    status: "Scheduled",
    createdDate: "Dec 01, 2026",
  },
  {
    id: "cmp-04",
    name: "Renewal Payment Notice",
    audience: "Expiring Plans (7d)",
    sent: 620,
    delivered: 540,
    read: 418,
    status: "Failed",
    createdDate: "Nov 27, 2026",
  },
];

const RECENT_ACTIVITY: readonly ActivityTimelineItem[] = [
  {
    id: "act-01",
    type: "whatsapp",
    title: "New WhatsApp account setup initiated",
    description:
      "Awaiting Meta Business Manager verification and phone number linking.",
    timestamp: "14 mins ago",
    status: "Pending",
  },
  {
    id: "act-02",
    type: "campaign",
    title: "Campaign created",
    description:
      '"December Product Launch" queued for 3,200 opted-in subscribers.',
    timestamp: "2 hours ago",
    status: "Active",
  },
  {
    id: "act-03",
    type: "contacts",
    title: "150 contacts imported",
    description:
      "CSV import validated with opt-in consent tags and merged into VIP segment.",
    timestamp: "Yesterday at 4:40 PM",
    status: "Completed",
  },
  {
    id: "act-04",
    type: "template",
    title: "Message template approved",
    description:
      'Utility template "order_dispatch_update_v2" passed Meta review.',
    timestamp: "Nov 29 at 11:15 AM",
    status: "Approved",
  },
  {
    id: "act-05",
    type: "team",
    title: "Team member invited",
    description:
      "Invitation sent to priya.sharma@connectflow.io with Agent permissions.",
    timestamp: "Nov 28 at 3:05 PM",
    status: "Sent",
  },
];

const WHATSAPP_CONNECTION_DEFAULT: WhatsAppConnectionState = {
  connected: false,
  statusLabel: "Not Connected",
  phoneNumber: "Not configured",
  apiStatus: "Not configured",
  businessName: "Meta WhatsApp Cloud API",
};

const RANGE_SCALE_FACTOR: Record<DateRangePreset, number> = {
  today: 0.16,
  last_7_days: 0.68,
  last_30_days: 1,
  this_month: 0.85,
  custom: 0.74,
};

export function getRangeLabel(selection: DateRangeSelection): string {
  if (selection.preset === "custom" && selection.custom) {
    return `${selection.custom.from} → ${selection.custom.to}`;
  }
  return (
    DATE_RANGE_OPTIONS.find((option) => option.value === selection.preset)
      ?.label ?? "Last 30 days"
  );
}

/**
 * Returns typed demonstration data for the Overview page.
 * Keeps canonical exact numbers on the default "last_30_days" range as requested.
 */
export function getDemoDashboardOverview(
  selection: DateRangeSelection
): DashboardOverviewData {
  const scale = RANGE_SCALE_FACTOR[selection.preset];
  const isDefaultCanonical = selection.preset === "last_30_days";

  const kpis: readonly KpiMetric[] = isDefaultCanonical
    ? BASE_KPIS
    : BASE_KPIS.map((kpi) => {
        if (kpi.id === "total-contacts") {
          return kpi;
        }
        return {
          ...kpi,
          value: Math.max(1, Math.round(kpi.value * scale)),
        };
      });

  return {
    isDemoData: true,
    rangeLabel: getRangeLabel(selection),
    lastUpdatedLabel: "Demo snapshot",
    kpis,
    activitySeries: ACTIVITY_SERIES_BY_PRESET[selection.preset],
    campaignPerformance: CAMPAIGN_PERFORMANCE,
    recentCampaigns: RECENT_CAMPAIGNS,
    recentActivity: RECENT_ACTIVITY,
    whatsappConnection: WHATSAPP_CONNECTION_DEFAULT,
  };
}

