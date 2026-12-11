import { Prisma } from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveWabaTemplateCredentials } from "@/server/integrations/whatsapp";
import { isRedisConfigured } from "@/server/queue";
import {
  MAX_WORKFLOW_STEPS,
  simulateWorkflowDryRun,
  type ConditionEvaluationSnapshot,
} from "@/server/queue/workflow-execution.service";
import type {
  AutomationWorkflow,
  WorkflowExecutionLog,
  WorkflowNodeItem,
} from "@/types/modules";
import {
  findWorkflowByIdForOrg,
  findWorkflowExecutionByIdForOrg,
  listWorkflowExecutionsPaginated,
  listWorkflowsPaginated,
  type WorkflowFullRow,
} from "../repositories/workflow.repository";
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
  WorkflowExecutionStatusCode,
  WorkflowReadiness,
  WorkflowStatusCode,
} from "../types/automation.types";
import { validateWorkflowNodesForActivation } from "./workflow.helpers";
import { assertCanActivateWorkflow } from "@/features/billing/services/usage-enforcement.service";

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function mapNodesFromDb(rows: WorkflowFullRow["nodes"]): WorkflowNodeItem[] {
  return rows.map((n) => {
    const cfg = (n.configuration ?? {}) as {
      configSummary?: string;
      params?: Record<string, string>;
    };
    return {
      id: n.nodeId,
      kind: n.type.toLowerCase() as WorkflowNodeItem["kind"],
      title: n.title,
      subtype: n.subtype,
      configSummary: cfg.configSummary ?? "",
      params: cfg.params ?? {},
    };
  });
}

export function mapWorkflowRowToDTO(row: WorkflowFullRow): WorkflowDTO {
  const executionsCount = row.executions.length;
  const successCount = row.executions.filter(
    (e) => e.status === "SUCCESS"
  ).length;
  const failureCount = row.executions.filter(
    (e) => e.status === "FAILED"
  ).length;

  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    description: row.description ?? "",
    triggerType: row.triggerType,
    status: row.status as WorkflowStatusCode,
    errorMessage: row.errorMessage,
    executionsCount,
    successCount,
    failureCount,
    successRate:
      executionsCount > 0
        ? Math.round((successCount / executionsCount) * 100)
        : 0,
    nodes: mapNodesFromDb(row.nodes),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapWorkflowDTOToUi(dto: WorkflowDTO): AutomationWorkflow {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description,
    triggerLabel: dto.triggerType as AutomationWorkflow["triggerLabel"],
    status: (dto.status.charAt(0) +
      dto.status.slice(1).toLowerCase()) as AutomationWorkflow["status"],
    executions: dto.executionsCount,
    successCount: dto.successCount,
    failureCount: dto.failureCount,
    successRate: dto.successRate,
    updatedAt: formatShortDate(new Date(dto.updatedAt)),
    errorMessage: dto.errorMessage ?? undefined,
    nodes: dto.nodes,
  };
}

export async function getWorkflowReadiness(
  organizationId: string
): Promise<WorkflowReadiness> {
  const redisConfigured = isRedisConfigured();
  const creds = await resolveWabaTemplateCredentials(organizationId);
  let reason: string | null = null;
  if (!redisConfigured) {
    reason =
      "REDIS_URL is not configured. Save workflows as Draft and use Dry-Run Test Mode; live workflow activation requires Redis workers.";
  } else if (!creds.configured) {
    reason =
      "Meta Cloud API credentials are unavailable. Non-messaging automation actions work; WhatsApp send actions require WABA configuration.";
  }

  return {
    redisConfigured,
    metaConfigured: creds.configured,
    canActivateLive: redisConfigured,
    reason,
  };
}

export async function saveWorkflowNodesInDb(params: {
  organizationId: string;
  workflowId: string;
  nodes: readonly WorkflowNodeItem[];
}) {
  const workflow = await prisma.workflow.findFirst({
    where: { id: params.workflowId, organizationId: params.organizationId },
    select: { id: true, status: true },
  });

  if (!workflow) {
    throw new Error("Workflow not found in active organization.");
  }

  if (params.nodes.length > MAX_WORKFLOW_STEPS) {
    throw new Error(
      `Workflow cannot exceed ${MAX_WORKFLOW_STEPS} nodes to prevent excessive execution chains.`
    );
  }

  if (workflow.status === "ACTIVE") {
    const check = validateWorkflowNodesForActivation(params.nodes);
    if (!check.valid) {
      throw new Error(check.reason ?? "Invalid workflow node graph.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.workflowConnection.deleteMany({
      where: { workflowId: workflow.id },
    });
    await tx.workflowNode.deleteMany({
      where: { workflowId: workflow.id },
    });

    const createdNodes: string[] = [];
    for (let idx = 0; idx < params.nodes.length; idx++) {
      const node = params.nodes[idx];
      const dbNode = await tx.workflowNode.create({
        data: {
          workflowId: workflow.id,
          nodeId: node.id,
          type:
            node.kind === "trigger"
              ? "TRIGGER"
              : node.kind === "condition"
                ? "CONDITION"
                : node.kind === "delay"
                  ? "DELAY"
                  : "ACTION",
          title: node.title,
          subtype: node.subtype,
          configuration: {
            configSummary: node.configSummary,
            params: node.params,
          } as Prisma.InputJsonValue,
          position: { x: 0, y: idx * 110 } as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      createdNodes.push(dbNode.id);
    }

    for (let i = 0; i < createdNodes.length - 1; i++) {
      await tx.workflowConnection.create({
        data: {
          workflowId: workflow.id,
          sourceNodeId: createdNodes[i],
          targetNodeId: createdNodes[i + 1],
          configuration: {},
        },
      });
    }
  });
}

export async function getWorkflowsForSession(
  ctx: AuthSessionContext,
  filters: GetWorkflowsQueryInput
): Promise<PaginatedWorkflowsResult> {
  const [{ rows, totalCount, kpis }, recentExecs, readiness] =
    await Promise.all([
      listWorkflowsPaginated(ctx.organizationId, filters),
      listWorkflowExecutionsPaginated(ctx.organizationId, {
        status: "ALL",
        page: 1,
        pageSize: 30,
      }),
      getWorkflowReadiness(ctx.organizationId),
    ]);

  const items = rows.map(mapWorkflowRowToDTO);
  const executionLogs: WorkflowExecutionLog[] = recentExecs.rows.map((ex) => ({
    id: ex.id,
    workflowId: ex.workflowId,
    workflowName: ex.workflow.name,
    contactName: ex.contact?.fullName ?? "Workspace Event",
    status:
      ex.status === "FAILED"
        ? "Failed"
        : ex.status === "SKIPPED"
          ? "Skipped"
          : "Success",
    detail: ex.isDryRun
      ? `[Dry Run] ${ex.errorMessage ?? "Validated workflow steps"}`
      : ex.errorMessage ?? "Executed workflow steps",
    timestamp: formatDateTime(ex.startedAt),
  }));

  return {
    items,
    uiItems: items.map(mapWorkflowDTOToUi),
    executionLogs,
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / filters.pageSize)),
    kpis,
    readiness,
  };
}

export async function getWorkflowByIdForSession(
  ctx: AuthSessionContext,
  workflowId: string
): Promise<{
  workflow: WorkflowDTO;
  ui: AutomationWorkflow;
  readiness: WorkflowReadiness;
}> {
  const row = await findWorkflowByIdForOrg(ctx.organizationId, workflowId);
  if (!row) {
    throw new Error("Workflow not found in active workspace.");
  }
  const workflow = mapWorkflowRowToDTO(row);
  const readiness = await getWorkflowReadiness(ctx.organizationId);
  return { workflow, ui: mapWorkflowDTOToUi(workflow), readiness };
}

export async function createWorkflowForSession(
  ctx: AuthSessionContext,
  input: CreateWorkflowInput
): Promise<{ workflow: WorkflowDTO; ui: AutomationWorkflow }> {
  const created = await prisma.workflow.create({
    data: {
      organizationId: ctx.organizationId,
      name: input.name.trim(),
      description: input.description.trim() || null,
      triggerType: input.triggerType,
      status: "DRAFT",
      createdById: ctx.userId,
    },
  });

  if (input.nodes.length > 0) {
    await saveWorkflowNodesInDb({
      organizationId: ctx.organizationId,
      workflowId: created.id,
      nodes: input.nodes,
    });
  }

  await recordActivityLog(ctx, {
    module: "Automation",
    action: "CREATED",
    entityType: "Workflow",
    entityId: created.id,
    affectedResource: created.name,
    description: `Created automation workflow "${created.name}"`,
  });

  const full = await findWorkflowByIdForOrg(ctx.organizationId, created.id);
  const dto = mapWorkflowRowToDTO(full!);
  return { workflow: dto, ui: mapWorkflowDTOToUi(dto) };
}

export async function updateWorkflowForSession(
  ctx: AuthSessionContext,
  input: UpdateWorkflowInput
): Promise<{ workflow: WorkflowDTO; ui: AutomationWorkflow }> {
  const existing = await findWorkflowByIdForOrg(
    ctx.organizationId,
    input.workflowId
  );
  if (!existing) {
    throw new Error("Workflow not found in active workspace.");
  }

  if (input.nodes && existing.status === "ACTIVE") {
    const check = validateWorkflowNodesForActivation(input.nodes);
    if (!check.valid) {
      throw new Error(check.reason ?? "Active workflow graph is incomplete.");
    }
  }

  const triggerNode = input.nodes?.find((n) => n.kind === "trigger");
  await prisma.workflow.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
      ...(input.triggerType !== undefined
        ? { triggerType: input.triggerType }
        : triggerNode
          ? { triggerType: triggerNode.subtype }
          : {}),
      errorMessage: null,
    },
  });

  if (input.nodes) {
    await saveWorkflowNodesInDb({
      organizationId: ctx.organizationId,
      workflowId: existing.id,
      nodes: input.nodes,
    });
  }

  await recordActivityLog(ctx, {
    module: "Automation",
    action: "UPDATED",
    entityType: "Workflow",
    entityId: existing.id,
    affectedResource: input.name ?? existing.name,
    description: `Updated automation workflow "${input.name ?? existing.name}"`,
  });

  const full = await findWorkflowByIdForOrg(ctx.organizationId, existing.id);
  const dto = mapWorkflowRowToDTO(full!);
  return { workflow: dto, ui: mapWorkflowDTOToUi(dto) };
}

export async function deleteWorkflowForSession(
  ctx: AuthSessionContext,
  workflowId: string
): Promise<{ deleted: true }> {
  const existing = await findWorkflowByIdForOrg(ctx.organizationId, workflowId);
  if (!existing) {
    throw new Error("Workflow not found in active workspace.");
  }

  await prisma.workflow.deleteMany({
    where: { id: workflowId, organizationId: ctx.organizationId },
  });

  await recordActivityLog(ctx, {
    module: "Automation",
    action: "DELETED",
    entityType: "Workflow",
    entityId: workflowId,
    affectedResource: existing.name,
    description: `Deleted workflow "${existing.name}"`,
  });

  return { deleted: true };
}

export async function activateWorkflowForSession(
  ctx: AuthSessionContext,
  workflowId: string
): Promise<{ status: "ACTIVE" }> {
  const wf = await findWorkflowByIdForOrg(ctx.organizationId, workflowId);
  if (!wf) {
    throw new Error("Workflow not found in active workspace.");
  }

  await assertCanActivateWorkflow(ctx.organizationId);

  const readiness = await getWorkflowReadiness(ctx.organizationId);
  if (!readiness.canActivateLive) {
    throw new Error(
      readiness.reason ??
        "REDIS_URL is required before activating asynchronous workflows."
    );
  }

  const mappedNodes = mapNodesFromDb(wf.nodes);
  const check = validateWorkflowNodesForActivation(mappedNodes);
  if (!check.valid) {
    throw new Error(
      check.reason ?? "Workflow requires at least a Trigger node and Action node."
    );
  }

  // Verify any template send action points to an APPROVED template in this organization
  for (const node of mappedNodes) {
    const sub = node.subtype.toUpperCase();
    if (
      sub === "SEND_WHATSAPP_TEMPLATE" ||
      sub === "SEND TEMPLATE MESSAGE"
    ) {
      const tplRef = node.params.templateId || node.params.templateName || node.params.template;
      if (!tplRef) {
        throw new Error(`Action "${node.title}" must select an approved template.`);
      }
      const tpl = await prisma.messageTemplate.findFirst({
        where: {
          organizationId: ctx.organizationId,
          ...(node.params.templateId
            ? { id: node.params.templateId }
            : { name: tplRef }),
        },
        select: { status: true, name: true },
      });
      if (!tpl || tpl.status !== "APPROVED") {
        throw new Error(
          `Template "${tplRef}" must be APPROVED by Meta before activating this workflow.`
        );
      }
    }
  }

  await prisma.workflow.update({
    where: { id: wf.id },
    data: { status: "ACTIVE", errorMessage: null },
  });

  await recordActivityLog(ctx, {
    module: "Automation",
    action: "UPDATED",
    entityType: "Workflow",
    entityId: wf.id,
    affectedResource: wf.name,
    description: `Activated workflow "${wf.name}"`,
  });

  return { status: "ACTIVE" };
}

export async function deactivateWorkflowForSession(
  ctx: AuthSessionContext,
  workflowId: string
): Promise<{ status: "PAUSED" }> {
  const wf = await findWorkflowByIdForOrg(ctx.organizationId, workflowId);
  if (!wf) {
    throw new Error("Workflow not found in active workspace.");
  }

  await assertCanActivateWorkflow(ctx.organizationId);

  await prisma.$transaction([
    prisma.workflow.update({
      where: { id: wf.id },
      data: { status: "PAUSED" },
    }),
    prisma.workflowExecution.updateMany({
      where: {
        workflowId: wf.id,
        status: { in: ["RUNNING", "WAITING"] },
      },
      data: {
        status: "PAUSED",
        errorMessage: "Workflow deactivated during execution.",
      },
    }),
  ]);

  await recordActivityLog(ctx, {
    module: "Automation",
    action: "UPDATED",
    entityType: "Workflow",
    entityId: wf.id,
    affectedResource: wf.name,
    description: `Deactivated workflow "${wf.name}"`,
  });

  return { status: "PAUSED" };
}

export async function testWorkflowDryRunForSession(
  ctx: AuthSessionContext,
  params: {
    workflowId: string;
    contactId?: string;
    messageContent?: string;
    persistDryRunLog: boolean;
  }
) {
  const wf = await findWorkflowByIdForOrg(ctx.organizationId, params.workflowId);
  if (!wf) {
    throw new Error("Workflow not found in active workspace.");
  }

  await assertCanActivateWorkflow(ctx.organizationId);

  let snapshot: ConditionEvaluationSnapshot = {
    contactTags: ["VIP"],
    contactGroupIds: [],
    leadStatus: "QUALIFIED",
    optInStatus: "OPTED_IN",
    customFields: {},
    conversationStatus: "OPEN",
    messageContent: params.messageContent ?? "pricing inquiry",
  };
  let targetContactId: string | null = null;
  let targetContactName = "Dry-Run Sample Contact";

  if (params.contactId) {
    const contact = await prisma.contact.findFirst({
      where: {
        id: params.contactId,
        organizationId: ctx.organizationId,
        deletedAt: null,
      },
      include: {
        tagAssignments: { include: { tag: { select: { name: true } } } },
        groupMemberships: { select: { groupId: true } },
        customFieldValues: { include: { customField: { select: { key: true } } } },
        consents: {
          where: { channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        conversations: {
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { status: true },
        },
      },
    });
    if (contact) {
      targetContactId = contact.id;
      targetContactName = contact.fullName;
      snapshot = {
        contactTags: contact.tagAssignments.map((t) => t.tag.name),
        contactGroupIds: contact.groupMemberships.map((g) => g.groupId),
        leadStatus: contact.status,
        optInStatus: contact.consents[0]?.status ?? "PENDING",
        customFields: Object.fromEntries(
          contact.customFieldValues.map((cf) => [cf.customField.key, cf.value])
        ),
        conversationStatus: contact.conversations[0]?.status ?? "OPEN",
        messageContent: params.messageContent ?? "",
      };
    }
  }

  const nodes = mapNodesFromDb(wf.nodes);
  const dryRun = simulateWorkflowDryRun({ nodes, snapshot });

  let executionId: string | undefined;
  if (params.persistDryRunLog) {
    const createdExec = await prisma.workflowExecution.create({
      data: {
        organizationId: ctx.organizationId,
        workflowId: wf.id,
        contactId: targetContactId,
        triggerType: wf.triggerType,
        triggerEventId: `dryrun:${wf.id}:${Date.now()}`,
        status: dryRun.outcome === "SKIPPED" ? "SKIPPED" : "SUCCESS",
        isDryRun: true,
        currentStepIndex: dryRun.steps.length,
        completedAt: new Date(),
        errorMessage: `Dry-run test (${targetContactName}): ${dryRun.steps.length} step(s) validated`,
        steps: {
          createMany: {
            data: dryRun.steps.map((s, idx) => ({
              nodeId: s.nodeId,
              stepOrder: idx,
              status: s.status,
              output: { detail: s.detail } as Prisma.InputJsonValue,
              completedAt: new Date(),
            })),
          },
        },
      },
      select: { id: true },
    });
    executionId = createdExec.id;
  }

  return {
    executionId,
    workflowId: wf.id,
    contactName: targetContactName,
    outcome: dryRun.outcome,
    steps: dryRun.steps,
  };
}

export async function getWorkflowExecutionsForSession(
  ctx: AuthSessionContext,
  filters: GetWorkflowExecutionsQueryInput
): Promise<{
  items: WorkflowExecutionDTO[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const { rows, totalCount } = await listWorkflowExecutionsPaginated(
    ctx.organizationId,
    filters
  );

  const items: WorkflowExecutionDTO[] = rows.map((ex) => ({
    id: ex.id,
    workflowId: ex.workflowId,
    workflowName: ex.workflow.name,
    contactId: ex.contactId,
    contactName: ex.contact?.fullName ?? "Workspace Event",
    triggerType: ex.triggerType ?? ex.workflow.triggerType,
    status: ex.status as WorkflowExecutionStatusCode,
    depth: ex.depth,
    currentStepIndex: ex.currentStepIndex,
    isDryRun: ex.isDryRun,
    errorMessage: ex.errorMessage,
    startedAt: ex.startedAt.toISOString(),
    completedAt: ex.completedAt ? ex.completedAt.toISOString() : null,
  }));

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / filters.pageSize)),
  };
}

export async function getWorkflowExecutionByIdForSession(
  ctx: AuthSessionContext,
  executionId: string
): Promise<WorkflowExecutionDTO> {
  const ex = await findWorkflowExecutionByIdForOrg(
    ctx.organizationId,
    executionId
  );
  if (!ex) {
    throw new Error("Workflow execution not found in active workspace.");
  }

  return {
    id: ex.id,
    workflowId: ex.workflowId,
    workflowName: ex.workflow.name,
    contactId: ex.contactId,
    contactName: ex.contact?.fullName ?? "Workspace Event",
    triggerType: ex.triggerType ?? ex.workflow.triggerType,
    status: ex.status as WorkflowExecutionStatusCode,
    depth: ex.depth,
    currentStepIndex: ex.currentStepIndex,
    isDryRun: ex.isDryRun,
    errorMessage: ex.errorMessage,
    startedAt: ex.startedAt.toISOString(),
    completedAt: ex.completedAt ? ex.completedAt.toISOString() : null,
    steps: ex.steps.map((s) => ({
      id: s.id,
      nodeId: s.nodeId,
      stepOrder: s.stepOrder,
      status: s.status as WorkflowExecutionStatusCode,
      input: (s.input as Record<string, unknown> | null) ?? null,
      output: (s.output as Record<string, unknown> | null) ?? null,
      error: s.error,
      startedAt: s.startedAt.toISOString(),
      completedAt: s.completedAt ? s.completedAt.toISOString() : null,
    })),
  };
}
