export type OptInStatus = "opted_in" | "pending" | "opted_out";

export type LeadStatus =
  | "new"
  | "qualified"
  | "negotiation"
  | "customer"
  | "inactive";

export interface ContactNote {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface ContactActivityItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: "message" | "campaign" | "group" | "opt_in" | "note";
}

export interface Contact {
  id: string;
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  company: string;
  city: string;
  country: string;
  tags: string[];
  groupIds: string[];
  optInStatus: OptInStatus;
  optInSource: string;
  optInUpdatedAt: string;
  leadStatus: LeadStatus;
  createdAt: string;
  lastInteractionAt: string;
  notes: ContactNote[];
  activities: ContactActivityItem[];
}

export type GroupType = "static" | "dynamic";

export type SegmentCombinator = "AND" | "OR";

export type SegmentField =
  | "name"
  | "city"
  | "country"
  | "company"
  | "tags"
  | "createdAt"
  | "lastInteractionAt"
  | "optInStatus";

export type SegmentOperator =
  | "contains"
  | "equals"
  | "not_equals"
  | "before"
  | "after";

export interface SegmentCondition {
  id: string;
  field: SegmentField;
  operator: SegmentOperator;
  value: string;
}

export interface SegmentDefinition {
  combinator: SegmentCombinator;
  conditions: SegmentCondition[];
}

export interface GroupActivityItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
}

export interface ContactGroup {
  id: string;
  name: string;
  description: string;
  color: string;
  type: GroupType;
  memberIds: string[];
  segment?: SegmentDefinition;
  tags: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  growthPercent: number;
  activities: GroupActivityItem[];
}

export type ConversationFilter =
  | "all"
  | "unread"
  | "assigned_to_me"
  | "unassigned"
  | "closed";

export type ConversationStatus = "open" | "closed" | "archived";

export type ConversationPriority = "high" | "normal" | "low";

export type MessageDirection = "inbound" | "outbound";

export type MessageDeliveryStatus =
  | "queued"
  | "processing"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export type MessageAttachmentType = "image" | "video" | "document" | "audio";

export interface MessageAttachment {
  type: MessageAttachmentType;
  fileName: string;
  fileSize: string;
  caption?: string;
  mediaUrl?: string;
}

export interface ConversationLabelTag {
  id: string;
  label: string;
  color: string;
}

export interface ConversationInternalNote {
  id: string;
  authorId?: string | null;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface InboxMessage {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  messageType?:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "document"
    | "location"
    | "interactive"
    | "template";
  senderName: string;
  text: string;
  timestamp: string;
  dateLabel: string;
  status?: MessageDeliveryStatus;
  metaMessageId?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  attachment?: MessageAttachment;
  templateName?: string;
  replyTo?: {
    id: string;
    senderName: string;
    snippet: string;
  };
}

export interface Conversation {
  id: string;
  contactId: string;
  whatsappAccountId?: string | null;
  assignedToId?: string | null;
  status: ConversationStatus;
  priority: ConversationPriority;
  assignedTo: string | null;
  unreadCount: number;
  isOnline: boolean;
  lastSeenLabel: string;
  /** ISO timestamp of last customer-initiated message for 24h service window calculation. */
  lastCustomerMessageAt: string;
  serviceWindowExpiresAt?: string | null;
  lastMessagePreview: string;
  lastMessageTimeLabel: string;
  labels?: ConversationLabelTag[];
  internalNotes?: ConversationInternalNote[];
  messages: InboxMessage[];
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: "Marketing" | "Utility" | "Authentication";
  language: string;
  headerType: "none" | "text" | "image" | "video" | "document";
  headerText?: string;
  body: string;
  footer?: string;
  ctaLabel?: string;
  variables: string[];
  estimatedCostPerMessageUsd: number;
}

export type CampaignCategory = "Promotional" | "Utility" | "Onboarding" | "Retention";

export type CampaignStatus =
  | "Draft"
  | "Scheduled"
  | "Queued"
  | "Processing"
  | "Running"
  | "Paused"
  | "Completed"
  | "Partially Failed"
  | "Failed"
  | "Cancelled";

export type CampaignRecipientStatus =
  | "Pending"
  | "Queued"
  | "Processing"
  | "Sent"
  | "Delivered"
  | "Read"
  | "Failed"
  | "Skipped";

export interface CampaignRecipient {
  id?: string;
  contactId: string;
  name: string;
  phone: string;
  status: CampaignRecipientStatus;
  attemptCount?: number;
  metaMessageId?: string | null;
  errorCode?: string | null;
  failureReason?: string;
  updatedAt: string;
}

export interface CampaignActivityItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  category: CampaignCategory;
  internalNotes: string;
  whatsappAccountId?: string | null;
  audienceLabel: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  templateId: string;
  variableMappings: Record<string, string>;
  variableFallbacks?: Record<string, string>;
  totalTargeted: number;
  eligibleCount: number;
  excludedOptOutCount: number;
  invalidPhoneCount: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  status: CampaignStatus;
  scheduledAt?: string;
  timezone: string;
  createdAt: string;
  recipients: CampaignRecipient[];
  activities: CampaignActivityItem[];
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: "success" | "info" | "warning" | "danger";
}

export interface CsvImportParsedRow {
  rowIndex: number;
  raw: Record<string, string>;
}

export interface CsvImportValidatedRow {
  rowIndex: number;
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  company: string;
  city: string;
  country: string;
  tags: string[];
  status: "valid" | "invalid" | "duplicate";
  reason?: string;
}

