import type { Campaign } from "@/types/crm";

export type CampaignCategoryCode =
  | "PROMOTIONAL"
  | "UTILITY"
  | "ONBOARDING"
  | "RETENTION";

export type CampaignStatusCode =
  | "DRAFT"
  | "SCHEDULED"
  | "QUEUED"
  | "PROCESSING"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "PARTIALLY_FAILED"
  | "FAILED"
  | "CANCELLED";

export type CampaignRecipientStatusCode =
  | "PENDING"
  | "QUEUED"
  | "PROCESSING"
  | "SENT"
  | "DELIVERED"
  | "READ"
  | "FAILED"
  | "SKIPPED";

export interface CampaignAudienceFilters {
  tags?: string[];
  leadStatus?: string;
  country?: string;
}

export interface CampaignVariableMappingItem {
  variableKey: string;
  sourceField: string;
  defaultValue?: string | null;
}

export interface CampaignRecipientDTO {
  id: string;
  campaignId: string;
  contactId: string;
  name: string;
  phone: string;
  status: CampaignRecipientStatusCode;
  templateVariables: string[];
  metaMessageId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  attemptCount: number;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  skippedAt: string | null;
  updatedAt: string;
}

export interface CampaignAnalyticsDTO {
  totalTargeted: number;
  pendingCount: number;
  queuedCount: number;
  processingCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedCount: number;
  deliveryRate: number;
  readRate: number;
}

export interface CampaignDTO {
  id: string;
  organizationId: string;
  whatsappAccountId: string | null;
  whatsappAccountLabel: string | null;
  name: string;
  description: string;
  internalNotes: string;
  category: CampaignCategoryCode;
  templateId: string | null;
  templateName: string | null;
  templateStatus: string | null;
  status: CampaignStatusCode;
  audienceSummary: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  audienceFilters: CampaignAudienceFilters;
  variableMappings: CampaignVariableMappingItem[];
  timezone: string;
  scheduledAt: string | null;
  startedAt: string | null;
  pausedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  analytics: CampaignAnalyticsDTO;
  events: Array<{
    id: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
}

export interface CampaignRuntimeReadiness {
  metaConfigured: boolean;
  redisConfigured: boolean;
  canDispatch: boolean;
  reason: string | null;
}

export interface PaginatedCampaignsResult {
  items: CampaignDTO[];
  uiItems: Campaign[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  kpis: {
    total: number;
    active: number;
    scheduled: number;
    completed: number;
    failed: number;
  };
  readiness: CampaignRuntimeReadiness;
}

export interface AudiencePreviewResult {
  totalMatched: number;
  eligibleCount: number;
  invalidPhoneCount: number;
  optedOutCount: number;
  missingConsentCount: number;
  sampleRecipients: Array<{
    id: string;
    name: string;
    phone: string;
    company?: string;
    city?: string;
    country?: string;
    email?: string;
  }>;
}

export interface CampaignValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  eligibleCount: number;
  readiness: CampaignRuntimeReadiness;
}
