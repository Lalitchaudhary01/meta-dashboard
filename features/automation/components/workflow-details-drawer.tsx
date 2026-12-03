"use client";

import { AlertTriangle, Edit3, Play, Trash2 } from "lucide-react";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { formatNumber } from "@/lib/utils";
import type {
  AutomationWorkflow,
  WorkflowExecutionLog,
  WorkflowStatus,
} from "@/types/modules";

const WF_STATUS_TONE: Record<WorkflowStatus, StatusTone> = {
  Active: "success",
  Paused: "warning",
  Draft: "neutral",
  Error: "danger",
};

interface WorkflowDetailsDrawerProps {
  workflow: AutomationWorkflow | null;
  logs: readonly WorkflowExecutionLog[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenBuilder: (wf: AutomationWorkflow) => void;
  onSimulateRun: (wfId: string) => void;
  onDeleteRequest: (wf: AutomationWorkflow) => void;
  onInspectExecution?: (executionId: string) => void;
}

export function WorkflowDetailsDrawer({
  workflow,
  logs,
  open,
  onOpenChange,
  onOpenBuilder,
  onSimulateRun,
  onDeleteRequest,
  onInspectExecution,
}: WorkflowDetailsDrawerProps) {
  if (!workflow) return null;

  const wfLogs = logs.filter((l) => l.workflowId === workflow.id);

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={workflow.name}
      subtitle={`Trigger: ${workflow.triggerLabel}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onDeleteRequest(workflow)}
            className="gap-1.5 text-xs text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSimulateRun(workflow.id)}
              className="gap-1.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 text-primary" />
              Dry-Run Test
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenBuilder(workflow);
              }}
              className="gap-1.5 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Open Builder
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <StatusBadge
            label={workflow.status}
            tone={WF_STATUS_TONE[workflow.status]}
          />
          <span className="text-xs text-tertiary">
            Updated {workflow.updatedAt}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {workflow.description}
        </p>

        {workflow.errorMessage ? (
          <div className="flex items-start gap-2 rounded-lg border border-red-200/70 bg-danger-soft/60 p-3 text-xs text-danger dark:border-red-900/50">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{workflow.errorMessage}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-lg border border-border p-3">
            <p className="text-tertiary">Executions</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              {formatNumber(workflow.executions)}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-tertiary">Succeeded</p>
            <p className="mt-1 text-base font-semibold text-primary tabular-nums">
              {formatNumber(workflow.successCount)}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-tertiary">Failed</p>
            <p className="mt-1 text-base font-semibold text-danger tabular-nums">
              {formatNumber(workflow.failureCount)}
            </p>
          </div>
        </div>

        <Separator />

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Nodes & Actions ({workflow.nodes.length})
          </p>
          <div className="space-y-1.5">
            {workflow.nodes.map((node, idx) => (
              <div
                key={node.id}
                className="flex items-center justify-between rounded-md border border-border bg-background/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {idx + 1}. {node.title}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {node.configSummary}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] font-semibold uppercase text-tertiary">
                  {node.kind}
                </span>
              </div>
            ))}
          </div>
        </div>

        <Separator />

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Recent Executions
          </p>
          {wfLogs.length === 0 ? (
            <p className="text-xs text-tertiary">
              No execution logs yet. Run a Dry-Run Test to validate this workflow.
            </p>
          ) : (
            <div className="space-y-2">
              {wfLogs.map((log) => (
                <div
                  key={log.id}
                  onClick={() => onInspectExecution?.(log.id)}
                  className="cursor-pointer rounded-md border border-border bg-background/60 p-2.5 text-xs space-y-1 hover:border-primary/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      {log.contactName}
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
                  <p className="text-[11.5px] text-muted-foreground">
                    {log.detail}
                  </p>
                  <p className="text-[10.5px] text-tertiary">{log.timestamp}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SideDrawer>
  );
}

