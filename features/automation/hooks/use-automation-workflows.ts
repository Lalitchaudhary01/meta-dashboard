"use client";

import { useCallback, useEffect, useState } from "react";

import { activateWorkflowAction } from "../actions/activate-workflow.action";
import { createWorkflowAction } from "../actions/create-workflow.action";
import { deactivateWorkflowAction } from "../actions/deactivate-workflow.action";
import { deleteWorkflowAction } from "../actions/delete-workflow.action";
import { getWorkflowByIdAction } from "../actions/get-workflow-by-id.action";
import { getWorkflowExecutionByIdAction } from "../actions/get-workflow-execution-by-id.action";
import { getWorkflowExecutionsAction } from "../actions/get-workflow-executions.action";
import { getWorkflowsAction } from "../actions/get-workflows.action";
import { testWorkflowAction } from "../actions/test-workflow.action";
import { updateWorkflowAction } from "../actions/update-workflow.action";
import type {
  CreateWorkflowInput,
  GetWorkflowExecutionsQueryInput,
  GetWorkflowsQueryInput,
  UpdateWorkflowInput,
} from "../schemas/automation.schema";
import type {
  PaginatedWorkflowsResult,
  WorkflowDTO,
  WorkflowExecutionDTO,
  WorkflowReadiness,
} from "../types/automation.types";

const DEFAULT_READINESS: WorkflowReadiness = {
  redisConfigured: false,
  metaConfigured: false,
  canActivateLive: false,
  reason: null,
};

export function useAutomationWorkflows(
  initialQuery?: Partial<GetWorkflowsQueryInput>
) {
  const [query, setQuery] = useState<GetWorkflowsQueryInput>({
    search: initialQuery?.search ?? "",
    status: initialQuery?.status ?? "ALL",
    page: initialQuery?.page ?? 1,
    pageSize: initialQuery?.pageSize ?? 20,
  });

  const [execQuery, setExecQuery] = useState<GetWorkflowExecutionsQueryInput>({
    workflowId: undefined,
    status: "ALL",
    page: 1,
    pageSize: 15,
  });

  const [data, setData] = useState<PaginatedWorkflowsResult>({
    items: [],
    uiItems: [],
    executionLogs: [],
    page: 1,
    pageSize: 20,
    totalCount: 0,
    totalPages: 1,
    kpis: { total: 0, active: 0, paused: 0, totalExecutions: 0 },
    readiness: DEFAULT_READINESS,
  });

  const [executionsData, setExecutionsData] = useState<{
    items: WorkflowExecutionDTO[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  }>({
    items: [],
    page: 1,
    pageSize: 15,
    totalCount: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getWorkflowsAction(query),
      getWorkflowExecutionsAction(execQuery),
    ])
      .then(([wfRes, execRes]) => {
        if (!active) return;
        if (wfRes.success && wfRes.data) {
          setData(wfRes.data);
          setError(null);
        } else {
          setError(wfRes.error ?? "Failed to load workflows");
        }
        if (execRes.success && execRes.data) {
          setExecutionsData(execRes.data);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load workflows"
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, execQuery, reloadNonce]);

  const createWorkflow = useCallback(
    async (input: CreateWorkflowInput) => {
      const res = await createWorkflowAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const updateWorkflow = useCallback(
    async (input: UpdateWorkflowInput) => {
      const res = await updateWorkflowAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const deleteWorkflow = useCallback(
    async (workflowId: string) => {
      const res = await deleteWorkflowAction({ workflowId });
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const activateWorkflow = useCallback(
    async (workflowId: string) => {
      const res = await activateWorkflowAction({ workflowId });
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const deactivateWorkflow = useCallback(
    async (workflowId: string) => {
      const res = await deactivateWorkflowAction({ workflowId });
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const testWorkflow = useCallback(
    async (input: {
      workflowId: string;
      contactId?: string;
      messageContent?: string;
      persistDryRunLog?: boolean;
    }) => {
      const res = await testWorkflowAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const getWorkflowById = useCallback(
    async (workflowId: string): Promise<WorkflowDTO | null> => {
      const res = await getWorkflowByIdAction({ workflowId });
      return res.success && res.data ? res.data.workflow : null;
    },
    []
  );

  const getExecutionById = useCallback(
    async (executionId: string): Promise<WorkflowExecutionDTO | null> => {
      const res = await getWorkflowExecutionByIdAction({ executionId });
      return res.success && res.data ? res.data : null;
    },
    []
  );

  return {
    workflows: data.items,
    uiWorkflows: data.uiItems,
    executionLogs: data.executionLogs,
    executions: executionsData.items,
    executionsPage: executionsData.page,
    executionsTotalCount: executionsData.totalCount,
    executionsTotalPages: executionsData.totalPages,
    page: data.page,
    pageSize: data.pageSize,
    totalCount: data.totalCount,
    totalPages: data.totalPages,
    kpis: data.kpis,
    readiness: data.readiness,
    query,
    setQuery,
    execQuery,
    setExecQuery,
    loading,
    error,
    refresh,
    createWorkflow,
    updateWorkflow,
    deleteWorkflow,
    activateWorkflow,
    deactivateWorkflow,
    testWorkflow,
    getWorkflowById,
    getExecutionById,
  };
}
