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
import { WorkflowBuilder } from "@/components/automation/workflow-builder";
import { WorkflowDetailsDrawer } from "@/components/automation/workflow-details-drawer";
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
import { crmActions, useCrmState } from "@/lib/crm-store";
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
  const { workflows, executionLogs, templates } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | WorkflowStatus>("all");
  const [builderTarget, setBuilderTarget] = useState<AutomationWorkflow | null>(
    null
  );
  const [isNewBuilder, setIsNewBuilder] = useState(false);
  const [drawerWorkflowId, setDrawerWorkflowId] = useState<string | null>(null);
  const [logsDialogOpen, setLogsDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AutomationWorkflow | null>(
    null
  );

  const kpis = useMemo(
    () => ({
      total: workflows.length,
      active: workflows.filter((w) => w.status === "Active").length,
      paused: workflows.filter((w) => w.status === "Paused").length,
      executions: workflows.reduce((sum, w) => sum + w.executions, 0),
    }),
    [workflows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((w) => {
      if (statusFilter !== "all" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.triggerLabel.toLowerCase().includes(q)
      );
    });
  }, [workflows, search, statusFilter]);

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
            : (id) => {
                crmActions.simulateWorkflowRun(id);
                toast({
                  title: "Demo execution logged",
                  description: "Simulated workflow nodes locally.",
                  tone: "success",
                });
              }
        }
        onSave={(saved) => {
          if (isNewBuilder) {
            const created = crmActions.createWorkflow({
              name: saved.name,
              description: saved.description,
              triggerLabel: saved.triggerLabel,
              status: saved.status,
              nodes: saved.nodes,
            });
            setBuilderTarget(created);
            setIsNewBuilder(false);
            toast({
              title: "Workflow created",
              description: `"${created.name}" saved in Demo Mode.`,
              tone: "success",
            });
          } else {
            crmActions.updateWorkflow(saved.id, saved);
            setBuilderTarget(saved);
            toast({
              title: "Workflow updated",
              description: `"${saved.name}" saved.`,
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
            onClick={() => {
              const next = crmActions.toggleWorkflowStatus(wf.id);
              if (next) {
                toast({
                  title: `Workflow ${next.toLowerCase()}`,
                  tone: "info",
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
        description="Automate repetitive customer conversations and follow-ups."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Simulation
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
                value={search}
                onChange={setSearch}
                placeholder="Search workflows or triggers..."
                ariaLabel="Search workflows"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as "all" | WorkflowStatus)}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "Active", label: "Active" },
                  { value: "Paused", label: "Paused" },
                  { value: "Draft", label: "Draft" },
                  { value: "Error", label: "Error" },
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
              title="No workflows found"
              description="Create a custom workflow or start from one of the recommended templates below."
              badgeText="Empty"
            />
          }
        />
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
        onSimulateRun={(id) => {
          crmActions.simulateWorkflowRun(id);
          toast({
            title: "Demo execution logged",
            description: "Added simulated run to execution history.",
            tone: "success",
          });
        }}
        onDeleteRequest={(wf) => setDeleteTarget(wf)}
      />

      {/* Execution Logs Modal */}
      <Dialog open={logsDialogOpen} onOpenChange={setLogsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Workflow Execution Logs</DialogTitle>
            <DialogDescription>
              Simulated local automation runs across your demo contacts.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {executionLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1 rounded-lg border border-border bg-background/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {log.workflowName} · {log.contactName}
                  </span>
                  <StatusBadge
                    label={log.status}
                    tone={
                      log.status === "Success"
                        ? "success"
                        : log.status === "Skipped"
                          ? "warning"
                          : "danger"
                    }
                    withDot={false}
                  />
                </div>
                <p className="text-muted-foreground">{log.detail}</p>
                <span className="text-[10.5px] text-tertiary">
                  {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? "workflow"}"?`}
        description="Removes this workflow configuration from your demo workspace."
        confirmLabel="Delete Workflow"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          crmActions.deleteWorkflow(deleteTarget.id);
          if (drawerWorkflowId === deleteTarget.id) setDrawerWorkflowId(null);
          toast({ title: `Deleted "${deleteTarget.name}"`, tone: "info" });
        }}
      />
    </div>
  );
}

