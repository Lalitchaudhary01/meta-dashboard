import type { AnalyticsRangePreset } from "@/types/modules";
import type {
  ExportFormatCode,
  ReportTypeCode,
} from "../constants/analytics.constants";

export interface AnalyticsRangeInput {
  preset: AnalyticsRangePreset;
  custom?: { from: string; to: string };
}

export interface ResolvedDateBounds {
  preset: AnalyticsRangePreset;
  label: string;
  timezone: string;
  fromDateKey: string;
  toDateKey: string;
  fromUtc: Date;
  toUtc: Date;
  prevFromUtc: Date;
  prevToUtc: Date;
}

export interface KpiComparisonMetric {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  previousValue?: number;
  changePercent?: number;
  helperText: string;
}

export interface DashboardKpisDTO {
  totalContacts: number;
  totalMessagesSent: number;
  messagesDelivered: number;
  messagesRead: number;
  messagesFailed: number;
  messagesPending: number;
  sentOnlyCount: number;
  deliveryRate: number;
  readRate: number;
  failureRate: number;
  activeConversations: number;
  campaignsCompleted: number;
  activeCampaigns: number;
  scheduledMessages: number;
  activeAutomations: number;
  previous: {
    totalMessagesSent: number;
    messagesDelivered: number;
    messagesRead: number;
    messagesFailed: number;
  };
}

export interface DailyMessagePointDTO {
  date: string;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  incoming: number;
  outgoing: number;
}

export interface HourlyActivityPointDTO {
  hour: string;
  incoming: number;
  outgoing: number;
  total: number;
}

export interface MessageStatusBreakdownDTO {
  status: "PENDING" | "SENT" | "DELIVERED" | "READ" | "FAILED";
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface MessageTypeBreakdownDTO {
  type: string;
  count: number;
  percentage: number;
}

export interface ProviderErrorBreakdownDTO {
  errorCode: string;
  errorMessage: string;
  count: number;
  percentage: number;
}

export interface TopTemplateMetricDTO {
  id: string;
  name: string;
  category: string;
  language: string;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  readRate: number;
}

export interface MessageAnalyticsDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  totals: {
    totalMessages: number;
    incomingCount: number;
    outgoingCount: number;
    pendingCount: number;
    sentOnlyCount: number;
    totalSent: number;
    deliveredOnlyCount: number;
    deliveredTotal: number;
    readTotal: number;
    failedTotal: number;
    deliveryRate: number;
    readRate: number;
    failureRate: number;
  };
  statusDistribution: MessageStatusBreakdownDTO[];
  dailyVolume: DailyMessagePointDTO[];
  hourlyActivity: HourlyActivityPointDTO[];
  typeBreakdown: MessageTypeBreakdownDTO[];
  providerErrors: ProviderErrorBreakdownDTO[];
  topTemplates: TopTemplateMetricDTO[];
}

export interface CampaignPerformanceRowDTO {
  id: string;
  name: string;
  status: string;
  category: string;
  templateName: string | null;
  audienceSize: number;
  queuedRecipients: number;
  pendingRecipients: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedCount: number;
  deliveryRate: number;
  readRate: number;
  failureRate: number;
  createdAt: string;
  completedAt: string | null;
}

export interface CampaignRecipientReportRowDTO {
  id: string;
  campaignId: string;
  campaignName: string;
  contactId: string;
  contactName: string;
  phoneNumber: string;
  status: string;
  attemptCount: number;
  metaMessageId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  updatedAt: string;
}

export interface CampaignTrendPointDTO {
  date: string;
  campaignsCount: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
}

export interface CampaignAnalyticsReportDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  summary: {
    totalCampaigns: number;
    completedCampaigns: number;
    activeCampaigns: number;
    audienceSize: number;
    queuedRecipients: number;
    sentCount: number;
    deliveredCount: number;
    readCount: number;
    failedCount: number;
    skippedCount: number;
    deliveryRate: number;
    readRate: number;
    failureRate: number;
  };
  campaigns: CampaignPerformanceRowDTO[];
  bestPerforming: CampaignPerformanceRowDTO[];
  performanceOverTime: CampaignTrendPointDTO[];
  selectedCampaign: CampaignPerformanceRowDTO | null;
  recipients: {
    items: CampaignRecipientReportRowDTO[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export interface ContactBreakdownRowDTO {
  label: string;
  count: number;
  color?: string;
}

export interface ContactGrowthSeriesPointDTO {
  date: string;
  newContacts: number;
  cumulativeTotal: number;
  optedIn: number;
}

export interface ContactAnalyticsDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  canViewPersonalContacts: boolean;
  totals: {
    totalContacts: number;
    newContactsInRange: number;
    optedInContacts: number;
    optedOutContacts: number;
    pendingConsentContacts: number;
    invalidPhoneNumbers: number;
  };
  byLeadStatus: ContactBreakdownRowDTO[];
  byGroup: ContactBreakdownRowDTO[];
  byTag: ContactBreakdownRowDTO[];
  growthSeries: ContactGrowthSeriesPointDTO[];
}

export interface ConversationAnalyticsDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  totals: {
    totalConversations: number;
    openConversations: number;
    closedConversations: number;
    archivedConversations: number;
    unassignedConversations: number;
    avgResponseMinutes: number | null;
    avgResolutionMinutes: number | null;
    measuredResponseSamples: number;
    measuredResolutionSamples: number;
  };
  responseTimeMethod: string;
  statusBreakdown: Array<{ status: string; count: number; color: string }>;
  resolutionTrend: Array<{ date: string; opened: number; resolved: number }>;
}

export interface AgentPerformanceRowDTO {
  agentId: string;
  name: string;
  email: string;
  roleName: string;
  assignedConversations: number;
  openConversations: number;
  resolvedConversations: number;
  outboundMessagesSent: number;
  avgResponseMinutes: number | null;
  resolutionRate: number;
}

export interface TeamPerformanceReportDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  conversationSummary: ConversationAnalyticsDTO["totals"];
  responseTimeMethod: string;
  resolutionTrend: ConversationAnalyticsDTO["resolutionTrend"];
  agents: AgentPerformanceRowDTO[];
}

export interface WorkflowUsageMetricDTO {
  workflowId: string;
  name: string;
  status: string;
  triggerType: string;
  executions: number;
  successCount: number;
  failedCount: number;
  skippedCount: number;
  successRate: number;
}

export interface AutomationExecutionTrendDTO {
  date: string;
  total: number;
  success: number;
  failed: number;
  skipped: number;
}

export interface AutomationFailureReasonDTO {
  reason: string;
  count: number;
  percentage: number;
}

export interface AutomationAnalyticsDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  totals: {
    totalWorkflows: number;
    activeWorkflows: number;
    pausedWorkflows: number;
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    skippedExecutions: number;
    runningOrWaitingExecutions: number;
    successRate: number;
  };
  mostUsedWorkflows: WorkflowUsageMetricDTO[];
  executionTrends: AutomationExecutionTrendDTO[];
  commonFailureReasons: AutomationFailureReasonDTO[];
}

export interface DashboardAnalyticsDTO {
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  kpis: DashboardKpisDTO;
  messages: MessageAnalyticsDTO;
  campaigns: Pick<
    CampaignAnalyticsReportDTO,
    "campaigns" | "bestPerforming" | "summary"
  >;
  contacts: ContactAnalyticsDTO;
  conversations: ConversationAnalyticsDTO;
  automation: AutomationAnalyticsDTO;
}

export interface ReportTableColumnDTO {
  key: string;
  label: string;
}

export interface PaginatedReportDataDTO {
  reportType: ReportTypeCode;
  bounds: {
    label: string;
    timezone: string;
    fromIso: string;
    toIso: string;
  };
  columns: ReportTableColumnDTO[];
  rows: Array<Record<string, string | number | null>>;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  restricted?: boolean;
  restrictionNotice?: string;
}

export interface ExportReportResultDTO {
  fileName: string;
  mimeType: string;
  format: ExportFormatCode;
  content: string;
  rowCount: number;
  truncated: boolean;
}
