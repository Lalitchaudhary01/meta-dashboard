"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Clock,
  Eye,
  GitBranch,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { WorkflowNode } from "./workflow-node";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DEMO_AGENTS } from "@/config/crm-demo-data";
import { workflowSchema } from "../schemas/automation.schema";
import {
  WORKFLOW_ACTIONS,
  WORKFLOW_CONDITIONS,
  WORKFLOW_TRIGGERS,
} from "../constants/automation.constants";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import type {
  AutomationWorkflow,
  ManagedTemplate,
  WorkflowActionType,
  WorkflowConditionType,
  WorkflowNodeItem,
  WorkflowNodeKind,
  WorkflowStatus,
  WorkflowTriggerType,
} from "@/types/modules";


interface WorkflowBuilderProps {
  initialWorkflow: AutomationWorkflow;
  templates: readonly ManagedTemplate[];
  onBack: () => void;
  onSave: (workflow: AutomationWorkflow) => void;
  onSimulateRun?: (workflowId: string) => void;
}

let customNodeSeq = 0;
function nextCustomNodeId(): string {
  customNodeSeq += 1;
  return `node-custom-${customNodeSeq}`;
}

export function WorkflowBuilder({
  initialWorkflow,
  templates,
  onBack,
  onSave,
  onSimulateRun,
}: WorkflowBuilderProps) {
  const [name, setName] = useState(initialWorkflow.name);
  const [description, setDescription] = useState(initialWorkflow.description);
  const [status, setStatus] = useState<WorkflowStatus>(initialWorkflow.status);
  const [nodes, setNodes] = useState<WorkflowNodeItem[]>(initialWorkflow.nodes);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    initialWorkflow.nodes[0]?.id ?? ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0] ?? null;
  const approvedTemplates = templates.filter((t) => t.status === "Approved");

  function addNode(kind: WorkflowNodeKind, subtype: string) {
    if (kind === "trigger") {
      // Replace existing trigger node cleanly
      setNodes((prev) => {
        const trigger = prev.find((n) => n.kind === "trigger");
        if (trigger) {
          return prev.map((n) =>
            n.id === trigger.id
              ? {
                  ...n,
                  title: subtype,
                  subtype,
                  configSummary: `Trigger: ${subtype}`,
                }
              : n
          );
        }
        return [
          {
            id: nextCustomNodeId(),
            kind: "trigger",
            title: subtype,
            subtype,
            configSummary: `Trigger: ${subtype}`,
            params: {},
          },
          ...prev,
        ];
      });
      return;
    }

    const actualKind: WorkflowNodeKind =
      subtype === "Wait / Delay" ? "delay" : kind;
    const defaultSummary =
      actualKind === "delay"
        ? "Wait 2 hours before next step"
        : subtype === "Send Template Message"
          ? `Template: ${approvedTemplates[0]?.name ?? "welcome_onboarding_guide"}`
          : subtype === "Assign Conversation"
            ? `Assign to ${DEMO_AGENTS[0]}`
            : `Rule: ${subtype}`;

    const newNode: WorkflowNodeItem = {
      id: nextCustomNodeId(),
      kind: actualKind,
      title: subtype,
      subtype,
      configSummary: defaultSummary,
      params:
        actualKind === "delay"
          ? { duration: "2 hours" }
          : subtype === "Send Template Message"
            ? {
                template:
                  approvedTemplates[0]?.name ?? "welcome_onboarding_guide",
              }
            : subtype === "Assign Conversation"
              ? { agent: DEMO_AGENTS[0] }
              : { value: "" },
    };

    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
  }

  function updateSelectedNode(patch: Partial<WorkflowNodeItem>) {
    if (!selectedNode) return;
    setNodes((prev) =>
      prev.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n))
    );
  }

  function moveNode(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 1 || targetIdx >= nodes.length) return;
    setNodes((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }

  function handleSave(nextStatus?: WorkflowStatus) {
    const parsed = workflowSchema.safeParse({ name, description });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? "Invalid workflow details"
      );
      return;
    }
    if (nodes.length < 2) {
      setValidationError(
        "Add at least one condition or action node after the trigger."
      );
      return;
    }

    const triggerNode = nodes.find((n) => n.kind === "trigger");
    const triggerLabel =
      (triggerNode?.subtype as WorkflowTriggerType | undefined) ??
      initialWorkflow.triggerLabel;

    setValidationError(null);
    const resolvedStatus = nextStatus ?? status;
    setStatus(resolvedStatus);

    onSave({
      ...initialWorkflow,
      name: parsed.data.name,
      description: parsed.data.description,
      status: resolvedStatus,
      triggerLabel,
      nodes,
    });
  }

  return (
    <div className="space-y-4">
      {/* Top Builder Bar */}
      <div className="flex flex-col gap-3 rounded-[10px] border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            aria-label="Back to workflows"
            className="h-8 w-8 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Workflow name"
                className="h-8 max-w-xs text-sm font-semibold"
              />
              <StatusBadge
                label={status}
                tone={
                  status === "Active"
                    ? "success"
                    : status === "Paused"
                      ? "warning"
                      : status === "Error"
                        ? "danger"
                        : "neutral"
                }
              />
              <span className="inline-flex items-center gap-1 rounded-md bg-primary-light px-2 py-0.5 text-[11px] font-medium text-primary-light-foreground">
                <ShieldCheck className="h-3 w-3" />
                Opt-in Policy Enforced
              </span>
            </div>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-label="Workflow description"
              className="h-7 max-w-xl text-xs text-muted-foreground"
            />
            {validationError ? (
              <p className="text-[11px] text-danger">{validationError}</p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreviewMode((p) => !p)}
            className="h-8 gap-1.5 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{previewMode ? "Edit Canvas" : "Preview Flow"}</span>
          </Button>
          {onSimulateRun ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSimulateRun(initialWorkflow.id)}
              className="h-8 gap-1.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 text-primary" />
              <span>Dry-Run Test</span>
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              handleSave(status === "Active" ? "Paused" : "Active")
            }
            className="h-8 text-xs"
          >
            {status === "Active" ? "Pause Workflow" : "Activate Workflow"}
          </Button>
          <Button
            size="sm"
            onClick={() => handleSave()}
            className="h-8 gap-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Workflow</span>
          </Button>
        </div>
      </div>

      {/* 3-Pane Editor: Node Library | Canvas | Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
        {/* Left: Node Library */}
        <aside
          aria-label="Workflow node library"
          className={cn(
            "space-y-4 rounded-[10px] border border-border bg-card p-3.5 h-fit",
            previewMode && "opacity-60 pointer-events-none"
          )}
        >
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
              <Zap className="h-3 w-3 text-primary" />
              Triggers
            </p>
            <div className="space-y-1">
              {WORKFLOW_TRIGGERS.map((t) => (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => addNode("trigger", t.code as WorkflowTriggerType)}
                  title={t.description}
                  className="flex w-full items-center justify-between rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-primary-light/30 cursor-pointer"
                >
                  <span className="truncate">{t.label}</span>
                  <Plus className="h-3 w-3 shrink-0 text-tertiary" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
              <GitBranch className="h-3 w-3 text-blue-500" />
              Conditions
            </p>
            <div className="space-y-1">
              {WORKFLOW_CONDITIONS.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => addNode("condition", c.code as WorkflowConditionType)}
                  className="flex w-full items-center justify-between rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-blue-400/50 hover:bg-accent cursor-pointer"
                >
                  <span className="truncate">{c.label}</span>
                  <Plus className="h-3 w-3 shrink-0 text-tertiary" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
              <Clock className="h-3 w-3 text-warning" />
              Actions & Delays
            </p>
            <div className="space-y-1">
              {WORKFLOW_ACTIONS.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  onClick={() =>
                    addNode(
                      a.kind === "delay" ? "delay" : "action",
                      a.code as WorkflowActionType
                    )
                  }
                  className="flex w-full items-center justify-between rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-foreground/30 hover:bg-accent cursor-pointer"
                >
                  <span className="truncate">{a.label}</span>
                  <Plus className="h-3 w-3 shrink-0 text-tertiary" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center: Connected Canvas */}
        <section
          aria-label="Workflow canvas"
          className="flex min-h-[520px] flex-col items-center rounded-[10px] border border-border bg-background/60 p-6"
        >
          <p className="mb-4 text-[11px] font-medium text-tertiary">
            {previewMode
              ? "Workflow Preview (Read-only)"
              : "Click a node to edit settings · Add nodes from the left library"}
          </p>

          <div className="w-full space-y-0">
            {nodes.map((node, idx) => (
              <WorkflowNode
                key={node.id}
                node={node}
                index={idx}
                total={nodes.length}
                selected={node.id === selectedNode?.id}
                onSelect={() => setSelectedNodeId(node.id)}
                onDelete={
                  previewMode
                    ? undefined
                    : () => {
                        setNodes((prev) =>
                          prev.filter((item) => item.id !== node.id)
                        );
                      }
                }
                onMoveUp={previewMode ? undefined : () => moveNode(idx, -1)}
                onMoveDown={previewMode ? undefined : () => moveNode(idx, 1)}
              />
            ))}
          </div>
        </section>

        {/* Right: Selected Node Settings */}
        <aside
          aria-label="Selected node settings"
          className="rounded-[10px] border border-border bg-card p-4 h-fit space-y-4"
        >
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-tertiary">
              Node Settings
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Configure the selected workflow step.
            </p>
          </div>

          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-foreground">
                  Step Label
                </label>
                <Input
                  value={selectedNode.title}
                  onChange={(e) =>
                    updateSelectedNode({ title: e.target.value })
                  }
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-foreground">Type</label>
                <Input
                  disabled
                  value={selectedNode.subtype}
                  className="h-8 text-xs"
                />
              </div>

              {selectedNode.subtype === "Send Template Message" ||
              selectedNode.subtype === "SEND_WHATSAPP_TEMPLATE" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Approved Template
                  </label>
                  <Select
                    value={
                      selectedNode.params.templateId ??
                      approvedTemplates.find(
                        (t) => t.name === selectedNode.params.template
                      )?.id ??
                      selectedNode.params.template ??
                      ""
                    }
                    onChange={(e) => {
                      const picked = approvedTemplates.find(
                        (t) => t.id === e.target.value || t.name === e.target.value
                      );
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          templateId: picked?.id ?? e.target.value,
                          templateName: picked?.name ?? e.target.value,
                          template: picked?.name ?? e.target.value,
                        },
                        configSummary: `Template: ${picked?.name ?? e.target.value}`,
                      });
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="">Select approved template...</option>
                    {approvedTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.language})
                      </option>
                    ))}
                  </Select>
                </div>
              ) : selectedNode.subtype === "SEND_TEXT_MESSAGE" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Session Text Message (24h Window)
                  </label>
                  <Textarea
                    rows={3}
                    placeholder="Enter WhatsApp reply text..."
                    value={selectedNode.params.message ?? selectedNode.params.content ?? ""}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          message: e.target.value,
                        },
                        configSummary: e.target.value.slice(0, 60) || "Send text message",
                      })
                    }
                    className="text-xs"
                  />
                </div>
              ) : selectedNode.subtype === "Assign Conversation" ||
                selectedNode.subtype === "ASSIGN_CONVERSATION" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">Agent</label>
                  <Select
                    value={selectedNode.params.agentId ?? selectedNode.params.agent ?? DEMO_AGENTS[0]}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          agentId: e.target.value,
                          agent: e.target.value,
                        },
                        configSummary: `Assign to ${e.target.value}`,
                      })
                    }
                    className="h-8 text-xs"
                  >
                    <WorkflowAgentOptions />
                  </Select>
                </div>
              ) : selectedNode.subtype === "WAIT" || selectedNode.kind === "delay" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Wait Duration
                  </label>
                  <Select
                    value={selectedNode.params.duration ?? "2 hours"}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          duration: e.target.value,
                        },
                        configSummary: `Delay for ${e.target.value}`,
                      })
                    }
                    className="h-8 text-xs"
                  >
                    <option value="10 seconds">10 seconds</option>
                    <option value="15 minutes">15 minutes</option>
                    <option value="1 hour">1 hour</option>
                    <option value="2 hours">2 hours</option>
                    <option value="24 hours">24 hours</option>
                    <option value="48 hours">48 hours</option>
                  </Select>
                </div>
              ) : selectedNode.subtype === "ADD_CONTACT_TAG" ||
                selectedNode.subtype === "REMOVE_CONTACT_TAG" ||
                selectedNode.subtype === "CONTACT_TAG" ||
                selectedNode.subtype === "MESSAGE_CONTENT" ||
                selectedNode.subtype === "LEAD_STATUS" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    {selectedNode.subtype === "MESSAGE_CONTENT"
                      ? "Keyword Match"
                      : selectedNode.subtype === "LEAD_STATUS"
                        ? "Target Lead Status (NEW, QUALIFIED, WON, LOST)"
                        : "Tag Name"}
                  </label>
                  <Input
                    value={selectedNode.params.tag ?? selectedNode.params.keyword ?? selectedNode.params.value ?? ""}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          tag: e.target.value,
                          keyword: e.target.value,
                          value: e.target.value,
                        },
                        configSummary: `${selectedNode.subtype}: ${e.target.value}`,
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              ) : selectedNode.subtype === "ADD_CONTACT_TO_GROUP" ||
                selectedNode.subtype === "CONTACT_GROUP" ? (
                <WorkflowGroupSelector
                  value={selectedNode.params.groupId ?? selectedNode.params.group ?? ""}
                  onChange={(groupId, groupName) =>
                    updateSelectedNode({
                      params: {
                        ...selectedNode.params,
                        groupId,
                      },
                      configSummary: `Group: ${groupName || groupId}`,
                    })
                  }
                />
              ) : selectedNode.subtype === "UPDATE_CONVERSATION_STATUS" ||
                selectedNode.subtype === "CONVERSATION_STATUS" ? (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Conversation Status
                  </label>
                  <Select
                    value={selectedNode.params.status ?? selectedNode.params.value ?? "OPEN"}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: {
                          ...selectedNode.params,
                          status: e.target.value,
                          value: e.target.value,
                        },
                        configSummary: `Status: ${e.target.value}`,
                      })
                    }
                    className="h-8 text-xs"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="CLOSED">CLOSED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="font-medium text-foreground">
                    Value / Summary
                  </label>
                  <Textarea
                    rows={3}
                    value={selectedNode.params.value ?? selectedNode.configSummary}
                    onChange={(e) =>
                      updateSelectedNode({
                        params: { ...selectedNode.params, value: e.target.value },
                        configSummary: e.target.value,
                      })
                    }
                    className="text-xs"
                  />
                </div>
              )}

              <p className="rounded-md border border-border bg-background/60 p-2.5 text-[11px] text-muted-foreground leading-relaxed">
                Opt-in consent and WhatsApp 24h customer-care window policies are
                enforced automatically. Use Dry-Run Test to validate node logic
                without live dispatches.
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Click any node on the canvas to configure it.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function WorkflowAgentOptions() {
  const { teamMembers } = useCrmState();
  if (teamMembers.length === 0) {
    return (
      <>
        {DEMO_AGENTS.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </>
    );
  }
  return (
    <>
      <option value="">Select assignee...</option>
      {teamMembers.map((tm) => (
        <option key={tm.id} value={tm.id}>
          {tm.name} ({tm.roleName})
        </option>
      ))}
    </>
  );
}

function WorkflowGroupSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (groupId: string, groupName: string) => void;
}) {
  const { groups } = useCrmState();
  return (
    <div className="space-y-1">
      <label className="font-medium text-foreground">Target Contact Group</label>
      <Select
        value={value}
        onChange={(e) => {
          const found = groups.find((g) => g.id === e.target.value);
          onChange(e.target.value, found?.name ?? e.target.value);
        }}
        className="h-8 text-xs"
      >
        <option value="">Select group...</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </Select>
    </div>
  );
}
