import type { ConnectFlowWebhookEventId } from "../constants/webhook-events";

export type ApiKeyHealthStatus = "ACTIVE" | "REVOKED" | "EXPIRED";

export interface ApiKeySummaryDTO {
  id: string;
  name: string;
  description: string;
  keyPrefix: string;
  permissions: string[];
  createdBy: string;
  usageCount: number;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: ApiKeyHealthStatus;
}

export interface ApiKeyUsageDTO {
  keyId: string;
  name: string;
  keyPrefix: string;
  usageCount: number;
  lastUsedAt: string | null;
  last24hRequests: number;
  last30dRequests: number;
  errorCount30d: number;
  recentLogs: ApiRequestLogDTO[];
}

export interface ApiRequestLogDTO {
  id: string;
  apiKeyId: string | null;
  requestId: string;
  method: string;
  endpoint: string;
  statusCode: number;
  durationMs: number;
  errorDetails: string | null;
  createdAt: string;
}

export interface ApiUsageStatisticsDTO {
  totalKeys: number;
  activeKeys: number;
  revokedKeys: number;
  expiredKeys: number;
  totalRequests30d: number;
  successfulRequests30d: number;
  failedRequests30d: number;
  averageLatencyMs: number;
  webhookEndpointsTotal: number;
  webhookEndpointsEnabled: number;
  webhookDeliveries30d: number;
  webhookDeliverySuccessRate: number;
  deadLetterDeliveries: number;
  monthlyQuotaLimit: number;
  monthlyQuotaUsed: number;
}

export interface WebhookEndpointSummaryDTO {
  id: string;
  name: string;
  endpointUrl: string;
  secretMasked: string;
  subscribedEvents: ConnectFlowWebhookEventId[];
  enabled: boolean;
  consecutiveFailures: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastStatusCode: number | null;
  autoDisabledAt: string | null;
  successRate: number;
  totalDeliveries: number;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookDeliveryDTO {
  id: string;
  deliveryId: string | null;
  webhookId: string;
  webhookName: string;
  endpointUrl: string;
  eventId: string;
  eventType: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  responseCode: number | null;
  responseSnippet: string | null;
  durationMs: number | null;
  attemptCount: number;
  errorMessage: string | null;
  isDeadLetter: boolean;
  nextRetryAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  payload?: Record<string, unknown>;
}
