import type {
  AutomationWorkflow,
  WorkflowExecutionLog,
  WorkflowNodeItem,
} from "@/types/modules";

export type WorkflowStatusCode = "ACTIVE" | "PAUSED" | "DRAFT" | "ERROR";
export type WorkflowExecutionStatusCode =
  | "RUNNING"
  | "WAITING"
  | "PAUSED"
  | "CANCELLED"
  | "SUCCESS"
  | "FAILED"
  | "SKIPPED";

export interface WorkflowDTO {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  triggerType: string;
  status: WorkflowStatusCode;
  errorMessage: string | null;
  executionsCount: number;
  successCount: number;
  failureCount: number;
  successRate: number;
  nodes: WorkflowNodeItem[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowExecutionStepDTO {
  id: string;
  nodeId: string;
  stepOrder: number;
  status: WorkflowExecutionStatusCode;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface WorkflowExecutionDTO {
  id: string;
  workflowId: string;
  workflowName: string;
  contactId: string | null;
  contactName: string;
  triggerType: string;
  status: WorkflowExecutionStatusCode;
  depth: number;
  currentStepIndex: number;
  isDryRun: boolean;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
  steps?: WorkflowExecutionStepDTO[];
}

export interface WorkflowReadiness {
  redisConfigured: boolean;
  metaConfigured: boolean;
  canActivateLive: boolean;
  reason: string | null;
}

export interface PaginatedWorkflowsResult {
  items: WorkflowDTO[];
  uiItems: AutomationWorkflow[];
  executionLogs: WorkflowExecutionLog[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  kpis: {
    total: number;
    active: number;
    paused: number;
    totalExecutions: number;
  };
  readiness: WorkflowReadiness;
}
