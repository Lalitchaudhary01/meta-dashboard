import type { ManagedTemplate, TemplateButton, TemplateStatus } from "@/types/modules";

export type TemplateCategoryCode = "MARKETING" | "UTILITY" | "AUTHENTICATION";
export type TemplateStatusCode =
  | "DRAFT"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "PAUSED"
  | "DISABLED";
export type TemplateHeaderTypeCode =
  | "NONE"
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "DOCUMENT";
export type TemplateButtonTypeCode = "QUICK_REPLY" | "URL" | "PHONE_NUMBER";

export interface TemplateButtonDTO {
  id: string;
  type: TemplateButtonTypeCode;
  label: string;
  value?: string;
}

export interface TemplateVariableDTO {
  key: string;
  sampleValue: string;
}

export interface TemplateDTO {
  id: string;
  organizationId: string;
  whatsappAccountId: string | null;
  metaTemplateId: string | null;
  name: string;
  category: TemplateCategoryCode;
  language: string;
  headerType: TemplateHeaderTypeCode;
  headerContent: string | null;
  body: string;
  footer: string | null;
  buttons: TemplateButtonDTO[];
  variables: TemplateVariableDTO[];
  sampleValues: Record<string, string>;
  status: TemplateStatusCode;
  metaApprovalStatus: TemplateStatusCode | null;
  rejectionReason: string | null;
  estimatedCostPerMessageUsd: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateMetaEnvironmentInfo {
  isConfigured: boolean;
  hasAccessToken: boolean;
  hasWabaAccount: boolean;
  apiVersionValid: boolean;
  missingVariables: string[];
  reason: string | null;
}

export interface PaginatedTemplatesResult {
  items: TemplateDTO[];
  managedItems: ManagedTemplate[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  statusCounts: {
    total: number;
    draft: number;
    pending: number;
    approved: number;
    rejected: number;
    paused: number;
    disabled: number;
  };
  environment: TemplateMetaEnvironmentInfo;
}

export interface TemplateCategoryInfo {
  code: TemplateCategoryCode;
  label: string;
  description: string;
  estimatedCostUsd: number;
  count: number;
}

export function normalizeButtonToUi(btn: TemplateButtonDTO): TemplateButton {
  return {
    id: btn.id,
    type:
      btn.type === "URL"
        ? "url"
        : btn.type === "PHONE_NUMBER"
          ? "phone"
          : "quick_reply",
    label: btn.label,
    value: btn.value,
  };
}

export function normalizeStatusToUi(status: TemplateStatusCode): TemplateStatus {
  return (status.charAt(0) + status.slice(1).toLowerCase()) as TemplateStatus;
}
