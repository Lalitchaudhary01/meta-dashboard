import type { Contact, LeadStatus, OptInStatus } from "@/types/crm";

export type ContactSortField =
  | "createdAt"
  | "name"
  | "lastInteractionAt"
  | "optInStatus"
  | "leadStatus";

export interface GetContactsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  groupId?: string;
  tag?: string;
  optInStatus?: OptInStatus | "all";
  leadStatus?: LeadStatus | "all";
  sortBy?: ContactSortField;
  sortDir?: "asc" | "desc";
}

export interface PaginatedContactsResult {
  items: Contact[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: {
    total: number;
    active: number;
    optedIn: number;
    recentNew: number;
  };
}

export interface ImportContactsSummary {
  batchId: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  failedRows: number;
  errors: Array<{ rowIndex: number; reason: string }>;
}

export interface ExportContactsResult {
  fileName: string;
  csvContent: string;
  count: number;
}

