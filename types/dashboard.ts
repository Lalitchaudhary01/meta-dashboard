export type DateRangePreset =
  | "today"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "custom";

export interface CustomDateRange {
  from: string;
  to: string;
}

export interface DateRangeSelection {
  preset: DateRangePreset;
  custom?: CustomDateRange;
}

export type KpiIconName =
  | "users"
  | "send"
  | "check-check"
  | "eye"
  | "message-circle"
  | "alert-circle";

export type KpiTone = "neutral" | "success" | "danger";

export interface KpiMetric {
  id: string;
  label: string;
  value: number;
  growth: number;
  icon: KpiIconName;
  tone: KpiTone;
  helperText: string;
}

export interface MessagingActivityPoint {
  date: string;
  sent: number;
  delivered: number;
  read: number;
}

export interface CampaignPerformanceSummary {
  totalCreated: number;
  completed: number;
  running: number;
  scheduled: number;
}

export type CampaignStatus = "Completed" | "Running" | "Scheduled" | "Failed";

export interface RecentCampaignRow {
  id: string;
  name: string;
  audience: string;
  sent: number;
  delivered: number;
  read: number;
  status: CampaignStatus;
  createdDate: string;
}

export type ActivityType =
  | "whatsapp"
  | "campaign"
  | "contacts"
  | "template"
  | "team";

export type ActivityStatus = "Pending" | "Active" | "Completed" | "Approved" | "Sent";

export interface ActivityTimelineItem {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  timestamp: string;
  status?: ActivityStatus;
}

export interface WhatsAppConnectionState {
  connected: boolean;
  statusLabel: "Not Connected" | "Connected";
  phoneNumber: string;
  apiStatus: string;
  businessName: string;
}

export interface DashboardOverviewData {
  isDemoData: boolean;
  rangeLabel: string;
  lastUpdatedLabel: string;
  kpis: readonly KpiMetric[];
  activitySeries: readonly MessagingActivityPoint[];
  campaignPerformance: CampaignPerformanceSummary;
  recentCampaigns: readonly RecentCampaignRow[];
  recentActivity: readonly ActivityTimelineItem[];
  whatsappConnection: WhatsAppConnectionState;
}

