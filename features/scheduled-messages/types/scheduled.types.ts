import type { ScheduledMessage } from "@/types/modules";

export type ScheduledMessageStatusCode =
  | "DRAFT"
  | "PENDING"
  | "SCHEDULED"
  | "QUEUED"
  | "PROCESSING"
  | "SENT"
  | "DELIVERED"
  | "READ"
  | "FAILED"
  | "CANCELLED";

export type ScheduledMessageTypeCode = "TEMPLATE" | "SESSION_REPLY";

export interface ScheduledMessageDTO {
  id: string;
  organizationId: string;
  whatsappAccountId: string | null;
  whatsappAccountLabel: string | null;
  contactId: string | null;
  groupId: string | null;
  recipientName: string;
  phoneNumber: string;
  messageType: ScheduledMessageTypeCode;
  templateId: string | null;
  templateName: string | null;
  content: string;
  variableMappings: Record<string, string>;
  scheduledAt: string;
  scheduledDate: string;
  scheduledTime: string;
  timezone: string;
  status: ScheduledMessageStatusCode;
  idempotencyKey: string | null;
  metaMessageId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  attemptCount: number;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
  internalNotes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledReadiness {
  metaConfigured: boolean;
  redisConfigured: boolean;
  canScheduleLive: boolean;
  reason: string | null;
}

export interface PaginatedScheduledMessagesResult {
  items: ScheduledMessageDTO[];
  uiItems: ScheduledMessage[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  kpis: {
    total: number;
    scheduled: number;
    sentOrDelivered: number;
    failed: number;
    cancelled: number;
  };
  readiness: ScheduledReadiness;
}
