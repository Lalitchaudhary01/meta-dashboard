"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Edit3,
  Eye,
  History,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Workflow as WorkflowIcon,
} from "lucide-react";
import { WorkflowBuilder } from "./workflow-builder";
import { WorkflowDetailsDrawer } from "./workflow-details-drawer";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RECOMMENDED_WORKFLOW_TEMPLATES } from "@/config/modules-demo-data";
import { useCrmState } from "@/lib/crm-store";
import { useAutomationWorkflows } from "../hooks/use-automation-workflows";
import type {
  WorkflowExecutionDTO,
  WorkflowStatusCode,
} from "../types/automation.types";
import { useToast } from "@/providers/toast-provider";
import { formatNumber } from "@/lib/utils";
import type {
  AutomationWorkflow,
  WorkflowStatus,
  WorkflowTemplatePreset,
} from "@/types/modules";

const STATUS_TONE: Record<WorkflowStatus, StatusTone> = {
  Active: "success",
  Paused: "warning",
  Draft: "neutral",
  Error: "danger",
};

export function AutomationWorkspace() {
  const { templates } = useCrmState();
  const { toast } = useToast();
  const {
    uiWorkflows: workflows,
    executionLogs,
    executions,
    executionsPage,
    executionsTotalPages,
    setExecQuery,
    page,
    totalCount,
    totalPages,
    kpis: rawKpis,
    readiness,
    query,
    setQuery,
    loading,
    createWorkflow,
    updateWorkflow,
    deleteWorkflow,
    activateWorkflow,
    deactivateWorkflow,
    testWorkflow,
    getExecutionById,
  } = useAutomationWorkflows();

  const kpis = useMemo(
    () => ({
      total: rawKpis.total,
      active: rawKpis.active,
      paused: rawKpis.paused,
      executions: rawKpis.totalExecutions,
    }),
    [rawKpis]
  );

  const [builderTarget, setBuilderTarget] = useState<AutomationWorkflow | null>(
    null
  );
  const [isNewBuilder, setIsNewBuilder] = useState(false);
  const [drawerWorkflowId, setDrawerWorkflowId] = useState<string | null>(null);
  const [logsDialogOpen, setLogsDialogOpen] = useState(false);
  const [selectedExecution, setSelectedExecution] =
    useState<WorkflowExecutionDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AutomationWorkflow | null>(
    null
  );

  const filtered = workflows;

  const drawerWorkflow = useMemo(
    () => workflows.find((w) => w.id === drawerWorkflowId) ?? null,
    [workflows, drawerWorkflowId]
  );

  function openNewWorkflow(preset?: WorkflowTemplatePreset) {
    const base: AutomationWorkflow = preset
      ? {
          id: "new",
          name: preset.name,
          description: preset.description,
          triggerLabel: preset.triggerLabel,
          status: "Draft",
          executions: 0,
          successCount: 0,
          failureCount: 0,
          successRate: 0,
          updatedAt: "2026-12-02",
          nodes: preset.nodes.map((n) => ({ ...n })),
        }
      : {
          id: "new",
          name: "New WhatsApp Workflow",
          description: "Automated customer engagement sequence (Demo).",
          triggerLabel: "Incoming WhatsApp Message",
          status: "Draft",
          executions: 0,
          successCount: 0,
          failureCount: 0,
          successRate: 0,
          updatedAt: "2026-12-02",
          nodes: [
            {
              id: "init-trigger",
              kind: "trigger",
              title: "Incoming WhatsApp Message",
              subtype: "Incoming WhatsApp Message",
              configSummary: "Triggered when a customer sends a message",
              params: {},
            },
            {
              id: "init-cond",
              kind: "condition",
              title: "Verify Opt-in Status",
              subtype: "Opt-in Status",
              configSummary: "Opt-in Status = Opted In",
              params: { value: "opted_in" },
            },
          ],
        };
    setIsNewBuilder(true);
    setBuilderTarget(base);
  }

  if (builderTarget) {
    return (
      <WorkflowBuilder
        initialWorkflow={builderTarget}
        templates={templates}
        onBack={() => setBuilderTarget(null)}
        onSimulateRun={
          isNewBuilder
            ? undefined
            : async (id) => {
                const res = await testWorkflow({
                  workflowId: id,
                  persistDryRunLog: true,
                });
                if (res.success && res.data) {
                  toast({
                    title: `Dry-Run ${res.data.outcome}`,
                    description: `${res.data.steps.length} node(s) evaluated for ${res.data.contactName} without sending live messages.`,
                    tone: res.data.outcome === "SKIPPED" ? "warning" : "success",
                  });
                } else {
                  toast({
                    title: "Dry-run failed",
                    description: res.error,
                    tone: "danger",
                  });
                }
              }
        }
        onSave={async (saved) => {
          if (isNewBuilder) {
            const createRes = await createWorkflow({
              name: saved.name,
              description: saved.description,
              triggerType: saved.triggerLabel,
              nodes: saved.nodes,
            });
            if (!createRes.success || !createRes.data) {
              toast({
                title: "Create workflow failed",
                description: createRes.error,
                tone: "danger",
              });
              return;
            }
            const createdUi = createRes.data.ui;
            if (saved.status === "Active") {
              const actRes = await activateWorkflow(createdUi.id);
              if (!actRes.success) {
                setBuilderTarget(createdUi);
                setIsNewBuilder(false);
                toast({
                  title: "Saved as Draft",
                  description: actRes.error,
                  tone: "warning",
                });
                return;
              }
              setBuilderTarget({ ...createdUi, status: "Active" });
            } else {
              setBuilderTarget(createdUi);
            }
            setIsNewBuilder(false);
            toast({
              title: "Workflow saved",
              description: `"${createdUi.name}" persisted cleanly.`,
              tone: "success",
            });
          } else {
            const updateRes = await updateWorkflow({
              workflowId: saved.id,
              name: saved.name,
              description: saved.description,
              triggerType: saved.triggerLabel,
              nodes: saved.nodes,
            });
            if (!updateRes.success || !updateRes.data) {
              toast({
                title: "Update failed",
                description: updateRes.error,
                tone: "danger",
              });
              return;
            }
            let updatedUi = updateRes.data.ui;
            if (saved.status === "Active" && updatedUi.status !== "Active") {
              const actRes = await activateWorkflow(saved.id);
              if (!actRes.success) {
                setBuilderTarget(updatedUi);
                toast({
                  title: "Saved changes (activation blocked)",
                  description: actRes.error,
                  tone: "warning",
                });
                return;
              }
              updatedUi = { ...updatedUi, status: "Active" };
            } else if (
              saved.status === "Paused" &&
              updatedUi.status === "Active"
            ) {
              const deactRes = await deactivateWorkflow(saved.id);
              if (deactRes.success) {
                updatedUi = { ...updatedUi, status: "Paused" };
              }
            }
            setBuilderTarget(updatedUi);
            toast({
              title: "Workflow updated",
              description: `"${updatedUi.name}" saved.`,
              tone: "success",
            });
          }
        }}
      />
    );
  }

  const columns: DataTableColumn<AutomationWorkflow>[] = [
    {
      id: "name",
      header: "Workflow Name",
      render: (wf) => (
        <div className="min-w-0">
          <p className="font-medium text-foreground">{wf.name}</p>
          <p className="max-w-[260px] truncate text-[11px] text-muted-foreground">
            {wf.description}
          </p>
        </div>
      ),
    },
    {
      id: "trigger",
      header: "Trigger",
      render: (wf) => (
        <span className="text-foreground whitespace-nowrap">
          {wf.triggerLabel}
        </span>
      ),
    },
    {
      id: "actionsCount",
      header: "Actions",
      align: "right",
      render: (wf) => (
        <span className="tabular-nums text-muted-foreground">
          {wf.nodes.length} nodes
        </span>
      ),
    },
    {
      id: "executions",
      header: "Executions",
      align: "right",
      render: (wf) => formatNumber(wf.executions),
    },
    {
      id: "successRate",
      header: "Success Rate",
      align: "right",
      render: (wf) => (
        <span className="font-medium text-foreground tabular-nums">
          {wf.executions > 0 ? `${wf.successRate.toFixed(1)}%` : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (wf) => (
        <StatusBadge label={wf.status} tone={STATUS_TONE[wf.status]} />
      ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      render: (wf) => (
        <span className="text-tertiary tabular-nums whitespace-nowrap">
          {wf.updatedAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (wf) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDrawerWorkflowId(wf.id)}
            aria-label={`View ${wf.name}`}
            className="h-7 w-7"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsNewBuilder(false);
              setBuilderTarget(wf);
            }}
            aria-label={`Edit ${wf.name} in builder`}
            className="h-7 w-7"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={async () => {
              const res =
                wf.status === "Active"
                  ? await deactivateWorkflow(wf.id)
                  : await activateWorkflow(wf.id);
              if (res.success) {
                toast({
                  title:
                    wf.status === "Active"
                      ? "Workflow paused"
                      : "Workflow activated",
                  tone: "info",
                });
              } else {
                toast({
                  title: "Cannot update status",
                  description: res.error,
                  tone: "warning",
                });
              }
            }}
            aria-label={wf.status === "Active" ? "Pause workflow" : "Activate workflow"}
            className="h-7 w-7"
          >
            {wf.status === "Active" ? (
              <Pause className="h-3.5 w-3.5 text-warning" />
            ) : (
              <Play className="h-3.5 w-3.5 text-primary" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteTarget(wf)}
            aria-label={`Delete ${wf.name}`}
            className="h-7 w-7 text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automation"
        description="Event-driven WhatsApp workflows triggered across CRM & inbox events."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {readiness.canActivateLive ? "BullMQ Event Engine" : "Dry-Run & Draft Mode"}
          </span>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLogsDialogOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <History className="h-3.5 w-3.5 text-tertiary" />
              <span>View Execution Logs</span>
            </Button>
            <Button
              size="sm"
              onClick={() => openNewWorkflow()}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Workflow</span>
            </Button>
          </>
        }
      />

      {!readiness.canActivateLive && readiness.reason ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-foreground">
          <p className="font-semibold">Automation Worker Readiness</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {readiness.reason}
          </p>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Workflows"
          value={kpis.total}
          helperText="Configured automation flows"
          icon={WorkflowIcon}
        />
        <StatsCard
          label="Active Workflows"
          value={kpis.active}
          helperText="Currently enabled"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Paused Workflows"
          value={kpis.paused}
          helperText="Temporarily disabled"
          icon={Pause}
          tone="warning"
        />
        <StatsCard
          label="Total Executions"
          value={kpis.executions}
          helperText="Simulated demo runs"
          icon={Activity}
        />
      </div>

      {/* Workflows Table */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <SearchInput
                value={query.search}
                onChange={(val) =>
                  setQuery((prev) => ({ ...prev, search: val, page: 1 }))
                }
                placeholder="Search workflows or triggers..."
                ariaLabel="Search workflows"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Status"
                value={query.status}
                onChange={(v) =>
                  setQuery((prev) => ({
                    ...prev,
                    status: v as WorkflowStatusCode | "ALL",
                    page: 1,
                  }))
                }
                options={[
                  { value: "ALL", label: "All Statuses" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "PAUSED", label: "Paused" },
                  { value: "DRAFT", label: "Draft" },
                  { value: "ERROR", label: "Error" },
                ]}
              />
            </>
          }
        />

        <DataTable
          rows={filtered}
          columns={columns}
          getRowId={(wf) => wf.id}
          onRowClick={(wf) => setDrawerWorkflowId(wf.id)}
          ariaLabel="Automation workflows table"
          emptyState={
            <EmptyState
              icon={WorkflowIcon}
              title={loading ? "Loading workflows..." : "No workflows found"}
              description="Create a custom workflow or start from one of the recommended templates below."
              badgeText={loading ? "Loading" : "Empty"}
            />
          }
        />
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({totalCount} workflows)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() =>
                  setQuery((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                }
                className="h-7 text-xs"
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() =>
                  setQuery((prev) => ({
                    ...prev,
                    page: Math.min(totalPages, prev.page + 1),
                  }))
                }
                className="h-7 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Recommended Workflow Templates */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Recommended Workflow Templates
          </h2>
          <p className="text-xs text-muted-foreground">
            Ready-made automation starting points respecting WhatsApp opt-in
            policies.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {RECOMMENDED_WORKFLOW_TEMPLATES.map((preset) => (
            <Card
              key={preset.id}
              className="flex flex-col justify-between hover:border-foreground/15"
            >
              <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    <span className="text-[10.5px] font-medium text-tertiary">
                      {preset.nodes.length} nodes
                    </span>
                  </div>
                  <h3 className="text-[13px] font-semibold text-foreground">
                    {preset.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {preset.description}
                  </p>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openNewWorkflow(preset)}
                  className="h-7 w-full text-xs"
                >
                  Use Template
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Workflow Details Drawer */}
      <WorkflowDetailsDrawer
        workflow={drawerWorkflow}
        logs={executionLogs}
        open={Boolean(drawerWorkflow)}
        onOpenChange={(open) => {
          if (!open) setDrawerWorkflowId(null);
        }}
        onOpenBuilder={(wf) => {
          setIsNewBuilder(false);
          setBuilderTarget(wf);
        }}
        onSimulateRun={async (id) => {
          const res = await testWorkflow({
            workflowId: id,
            persistDryRunLog: true,
          });
          if (res.success && res.data) {
            toast({
              title: `Dry-Run ${res.data.outcome}`,
              description: `Evaluated ${res.data.steps.length} step(s) for ${res.data.contactName}.`,
              tone: res.data.outcome === "SKIPPED" ? "warning" : "success",
            });
          } else {
            toast({
              title: "Dry-run failed",
              description: res.error,
              tone: "danger",
            });
          }
        }}
        onInspectExecution={async (executionId) => {
          const detail = await getExecutionById(executionId);
          if (detail) {
            setSelectedExecution(detail);
            setLogsDialogOpen(true);
          }
        }}
        onDeleteRequest={(wf) => setDeleteTarget(wf)}
      />

      {/* Execution Logs Modal */}
      <Dialog
        open={logsDialogOpen}
        onOpenChange={(open) => {
          setLogsDialogOpen(open);
          if (!open) setSelectedExecution(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedExecution
                ? `Execution Trace · ${selectedExecution.workflowName}`
                : "Workflow Execution Logs"}
            </DialogTitle>
            <DialogDescription>
              {selectedExecution
                ? `${selectedExecution.triggerType} · ${selectedExecution.contactName} · ${selectedExecution.isDryRun ? "Dry Run" : "Live Execution"}`
                : "Recorded workflow executions and dry-run diagnostics across your workspace."}
            </DialogDescription>
          </DialogHeader>

          {selectedExecution ? (
            <div className="space-y-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedExecution(null)}
                className="h-7 text-xs"
              >
                Back to Execution List
              </Button>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {(selectedExecution.steps ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No step logs recorded for this execution.
                  </p>
                ) : (
                  (selectedExecution.steps ?? []).map((step) => (
                    <div
                      key={step.id}
                      className="rounded-lg border border-border bg-background/60 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          Step {step.stepOrder + 1}: {step.nodeId}
                        </span>
                        <StatusBadge
                          label={step.status}
                          tone={
                            step.status === "SUCCESS"
                              ? "success"
                              : step.status === "FAILED"
                                ? "danger"
                                : "warning"
                          }
                          withDot={false}
                        />
                      </div>
                      {step.output ? (
                        <p className="text-[11px] text-muted-foreground">
                          {JSON.stringify(step.output)}
                        </p>
                      ) : null}
                      {step.error ? (
                        <p className="text-[11px] text-danger">{step.error}</p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {executions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No workflow execution logs recorded yet.
                  </p>
                ) : (
                  executions.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={async () => {
                        const detail = await getExecutionById(ex.id);
                        if (detail) setSelectedExecution(detail);
                      }}
                      className="flex w-full cursor-pointer flex-col gap-1 rounded-lg border border-border bg-background/60 p-3 text-left text-xs hover:border-primary/40"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {ex.workflowName} · {ex.contactName}
                          {ex.isDryRun ? " (Dry Run)" : ""}
                        </span>
                        <StatusBadge
                          label={ex.status}
                          tone={
                            ex.status === "SUCCESS"
                              ? "success"
                              : ex.status === "FAILED"
                                ? "danger"
                                : "warning"
                          }
                          withDot={false}
                        />
                      </div>
                      <p className="text-muted-foreground">
                        {ex.errorMessage ?? ex.triggerType}
                      </p>
                      <span className="text-[10.5px] text-tertiary">
                        {new Date(ex.startedAt).toLocaleString()} · Depth {ex.depth}
                      </span>
                    </button>
                  ))
                )}
              </div>
              {executionsTotalPages > 1 ? (
                <div className="flex items-center justify-between border-t border-border pt-2 text-xs text-muted-foreground">
                  <span>
                    Page {executionsPage} of {executionsTotalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={executionsPage <= 1}
                      onClick={() =>
                        setExecQuery((prev) => ({
                          ...prev,
                          page: Math.max(1, prev.page - 1),
                        }))
                      }
                      className="h-7 text-xs"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={executionsPage >= executionsTotalPages}
                      onClick={() =>
                        setExecQuery((prev) => ({
                          ...prev,
                          page: Math.min(executionsTotalPages, prev.page + 1),
                        }))
                      }
                      className="h-7 text-xs"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? "workflow"}"?`}
        description="Removes this workflow configuration and its logs from your workspace."
        confirmLabel="Delete Workflow"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          const res = await deleteWorkflow(deleteTarget.id);
          if (res.success) {
            if (drawerWorkflowId === deleteTarget.id) setDrawerWorkflowId(null);
            toast({ title: `Deleted "${deleteTarget.name}"`, tone: "info" });
          } else {
            toast({ title: "Delete failed", description: res.error, tone: "danger" });
          }
        }}
      />
    </div>
  );
}

