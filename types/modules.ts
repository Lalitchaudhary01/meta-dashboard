import type { CampaignCategory, WhatsAppTemplate } from "@/types/crm";

export type TemplateStatus =
  | "Draft"
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Paused"
  | "Disabled";

export type TemplateHeaderType =
  | "none"
  | "text"
  | "image"
  | "video"
  | "document";

export type TemplateButtonType = "quick_reply" | "url" | "phone";

export interface TemplateButton {
  id: string;
  type: TemplateButtonType;
  label: string;
  value?: string;
}

export interface ManagedTemplate extends WhatsAppTemplate {
  headerType: TemplateHeaderType;
  status: TemplateStatus;
  metaTemplateId?: string | null;
  whatsappAccountId?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
  approvalNote: string;
  sampleValues: Record<string, string>;
  buttons: TemplateButton[];
  sentCount: number;
  deliveredCount: number;
  readCount: number;
}

// --- Automation & Workflows ---
export type WorkflowStatus = "Active" | "Paused" | "Draft" | "Error";

export type WorkflowNodeKind = "trigger" | "condition" | "action" | "delay";

export type WorkflowTriggerType =
  | "Incoming WhatsApp Message"
  | "New Contact Created"
  | "Contact Added to Group"
  | "Keyword Detected"
  | "Scheduled Time"
  | "Webhook Event";

export type WorkflowConditionType =
  | "Contact Tag"
  | "Contact Group"
  | "Message Contains Keyword"
  | "Business Hours"
  | "Customer Status"
  | "Opt-in Status";

export type WorkflowActionType =
  | "Send Template Message"
  | "Assign Conversation"
  | "Add Contact Tag"
  | "Remove Contact Tag"
  | "Add Internal Note"
  | "Wait / Delay"
  | "Send Notification";

export interface WorkflowNodeItem {
  id: string;
  kind: WorkflowNodeKind;
  title: string;
  subtype: string;
  configSummary: string;
  params: Record<string, string>;
}

export interface WorkflowExecutionLog {
  id: string;
  workflowId: string;
  workflowName: string;
  contactName: string;
  status: "Success" | "Failed" | "Skipped";
  detail: string;
  timestamp: string;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  description: string;
  triggerLabel: WorkflowTriggerType;
  status: WorkflowStatus;
  executions: number;
  successCount: number;
  failureCount: number;
  successRate: number;
  updatedAt: string;
  errorMessage?: string;
  nodes: WorkflowNodeItem[];
}

export interface WorkflowTemplatePreset {
  id: string;
  name: string;
  description: string;
  triggerLabel: WorkflowTriggerType;
  nodes: WorkflowNodeItem[];
}

// --- Scheduled Messages ---
export type ScheduledMessageStatus =
  | "Draft"
  | "Upcoming"
  | "Scheduled"
  | "Queued"
  | "Processing"
  | "Sent"
  | "Delivered"
  | "Read"
  | "Failed"
  | "Cancelled";

export interface ScheduledMessageActivity {
  id: string;
  title: string;
  description: string;
  timestamp: string;
}

export interface ScheduledMessage {
  id: string;
  recipientType: "contact" | "group";
  contactId?: string;
  groupId?: string;
  whatsappAccountId?: string;
  recipientName: string;
  phoneNumber: string;
  messageType: "Template" | "Session Reply";
  templateId?: string;
  templateName?: string;
  variableMappings: Record<string, string>;
  messagePreview: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  timezone: string;
  status: ScheduledMessageStatus;
  metaMessageId?: string;
  errorMessage?: string;
  attemptCount?: number;
  createdBy: string;
  internalNotes: string;
  activities: ScheduledMessageActivity[];
}

// --- Analytics & Reports ---
export type AnalyticsRangePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "last_month"
  | "last_90_days"
  | "custom";

export interface AnalyticsRangeSelection {
  preset: AnalyticsRangePreset;
  custom?: { from: string; to: string };
}

export interface AnalyticsKpiMetric {
  id: string;
  label: string;
  value: string;
  previousValue: string;
  changePercent: number;
  trend: number[];
}

export interface DailyVolumePoint {
  date: string;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  incoming: number;
  outgoing: number;
}

export interface CategoryBreakdownItem {
  category: "Marketing" | "Utility" | "Authentication" | "Service";
  count: number;
  color: string;
}

export interface PeakHourPoint {
  hour: string;
  messages: number;
}

export interface ContactGrowthPoint {
  period: string;
  total: number;
  newContacts: number;
  optedIn: number;
}

export interface ErrorBreakdownItem {
  code: string;
  reason: string;
  count: number;
  percentage: number;
}

export interface AgentPerformanceMetric {
  id: string;
  name: string;
  role: string;
  assigned: number;
  resolved: number;
  open: number;
  pending: number;
  avgResponseMinutes: number;
  resolutionRate: number;
}

export interface ResolutionTrendPoint {
  date: string;
  resolved: number;
  opened: number;
}

export interface CampaignCategoryStat {
  category: CampaignCategory;
  count: number;
}

