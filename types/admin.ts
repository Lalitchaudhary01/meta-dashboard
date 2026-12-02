// --- Team & RBAC ---
export type MemberStatus =
  | "Active"
  | "Invited"
  | "Pending"
  | "Suspended"
  | "Inactive";

export type DepartmentName =
  | "Support"
  | "Sales"
  | "Marketing"
  | "Operations"
  | "Engineering";

export interface TeamMember {
  id: string;
  userId?: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  department: DepartmentName;
  assignedConversations: number;
  status: MemberStatus;
  lastActive: string;
  joinedDate: string;
  isCurrentUser?: boolean;
  invitationMessage?: string;
  activities: {
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }[];
}

export interface WorkspaceRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  updatedAt: string;
}

// --- Activity Logs ---
export type ActivityCategory =
  | "Authentication"
  | "Contacts"
  | "Campaigns"
  | "Templates"
  | "Conversations"
  | "Team Management"
  | "Permissions"
  | "Integrations"
  | "API"
  | "Settings";

export interface AuditLogEntry {
  id: string;
  activity: string;
  user: string;
  category: ActivityCategory;
  module: string;
  action: "Created" | "Updated" | "Deleted" | "Sent" | "Logged In" | "Failed";
  timestamp: string;
  dateIso: string;
  demoIpAddress: string;
  status: "Success" | "Warning" | "Failed";
  affectedResource: string;
  isSecurityEvent?: boolean;
  changes?: {
    field: string;
    before: string;
    after: string;
  }[];
  metadata: Record<string, string>;
}

// --- WhatsApp Accounts ---
export type WhatsAppAccountConnectionStatus =
  | "Connected"
  | "Not Connected"
  | "Pending Setup"
  | "Requires Attention"
  | "Disconnected";

export interface WhatsAppBusinessAccount {
  id: string;
  businessName: string;
  portfolioId: string;
  wabaId: string;
  phoneNumber: string;
  phoneNumberId: string;
  displayName: string;
  qualityRating: "High (Green)" | "Medium (Yellow)" | "Unrated";
  accountStatus: "Active" | "Sandbox" | "Unverified";
  messagingLimit: string;
  connectionStatus: WhatsAppAccountConnectionStatus;
  lastSynced: string;
  templateSyncStatus: string;
  webhookStatus: string;
  apiHealth: string;
  recentEvents: {
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }[];
}

// --- Integrations ---
export type IntegrationCategory =
  | "Messaging"
  | "CRM"
  | "Marketing"
  | "Analytics"
  | "Productivity"
  | "Developer Tools";

export type IntegrationStatus =
  | "Connected"
  | "Not Connected"
  | "Coming Soon"
  | "Requires Attention";

export interface WorkspaceIntegration {
  id: string;
  name: string;
  description: string;
  category: IntegrationCategory;
  status: IntegrationStatus;
  lastSynced: string;
  requiredPermissions: string[];
  requirements: string[];
  configFields: {
    key: string;
    label: string;
    placeholder: string;
    masked?: boolean;
    value: string;
  }[];
  recentEvents: {
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }[];
}

// --- API & Webhooks ---
export type ApiKeyStatus = "Active" | "Revoked" | "Expired";

export interface DeveloperApiKey {
  id: string;
  name: string;
  prefix: string;
  description: string;
  permissions: string[];
  createdBy: string;
  createdAt: string;
  lastUsed: string;
  expiresAt: string;
  status: ApiKeyStatus;
}

export type WebhookEventType =
  | "message.received"
  | "message.sent"
  | "message.delivered"
  | "message.read"
  | "message.failed"
  | "contact.created"
  | "contact.updated"
  | "campaign.created"
  | "campaign.completed";

export interface WebhookDeliveryLog {
  id: string;
  event: WebhookEventType;
  statusCode: number;
  durationMs: number;
  retryCount: number;
  error?: string;
  timestamp: string;
}

export interface DeveloperWebhook {
  id: string;
  name: string;
  endpointUrl: string;
  events: WebhookEventType[];
  secretPlaceholder: string;
  enabled: boolean;
  lastDelivery: string;
  successRate: number;
  createdAt: string;
  deliveries: WebhookDeliveryLog[];
}

export interface ApiRequestLog {
  id: string;
  requestId: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  endpoint: string;
  status: number;
  durationMs: number;
  timestamp: string;
  dateIso: string;
  errorDetails?: string;
}

