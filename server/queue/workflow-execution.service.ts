import { UnrecoverableError } from "bullmq";
import type { Prisma } from "@prisma/client";

import { isServiceWindowActive } from "@/features/inbox/services/service-window.helpers";
import { prisma } from "@/lib/prisma";
import {
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/server/integrations/whatsapp";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";

export const MAX_WORKFLOW_DEPTH = 3;
export const MAX_WORKFLOW_STEPS = 25;
export const MAX_EXECUTIONS_PER_ORG_PER_HOUR = 500;

export type CanonicalTriggerType =
  | "CONTACT_CREATED"
  | "CONTACT_UPDATED"
  | "CONTACT_TAG_ADDED"
  | "CONTACT_GROUP_ADDED"
  | "INBOUND_MESSAGE_RECEIVED"
  | "CONVERSATION_ASSIGNED"
  | "CONVERSATION_STATUS_CHANGED"
  | "CAMPAIGN_COMPLETED"
  | "SCHEDULED_TIME_TRIGGER";

export interface WorkflowTriggerPayload {
  organizationId: string;
  triggerType: CanonicalTriggerType;
  triggerEventId: string;
  contactId?: string | null;
  conversationId?: string | null;
  campaignId?: string | null;
  messageContent?: string;
  tagName?: string;
  groupId?: string;
  conversationStatus?: string;
  depth?: number;
  visitedWorkflowIds?: string[];
}

export interface WorkflowGraphNodeInput {
  id: string;
  kind: "trigger" | "condition" | "action" | "delay";
  title: string;
  subtype: string;
  configSummary: string;
  params: Record<string, string>;
}

export interface ConditionEvaluationSnapshot {
  contactTags: string[];
  contactGroupIds: string[];
  leadStatus: string;
  optInStatus: string;
  customFields: Record<string, string>;
  conversationStatus?: string;
  messageContent?: string;
  now?: Date;
}

const TRIGGER_ALIAS_MAP: Record<string, CanonicalTriggerType> = {
  CONTACT_CREATED: "CONTACT_CREATED",
  "New Contact Created": "CONTACT_CREATED",
  CONTACT_UPDATED: "CONTACT_UPDATED",
  CONTACT_TAG_ADDED: "CONTACT_TAG_ADDED",
  CONTACT_GROUP_ADDED: "CONTACT_GROUP_ADDED",
  "Contact Added to Group": "CONTACT_GROUP_ADDED",
  INBOUND_MESSAGE_RECEIVED: "INBOUND_MESSAGE_RECEIVED",
  "Incoming WhatsApp Message": "INBOUND_MESSAGE_RECEIVED",
  "Keyword Detected": "INBOUND_MESSAGE_RECEIVED",
  CONVERSATION_ASSIGNED: "CONVERSATION_ASSIGNED",
  CONVERSATION_STATUS_CHANGED: "CONVERSATION_STATUS_CHANGED",
  CAMPAIGN_COMPLETED: "CAMPAIGN_COMPLETED",
  SCHEDULED_TIME_TRIGGER: "SCHEDULED_TIME_TRIGGER",
  "Scheduled Time": "SCHEDULED_TIME_TRIGGER",
};

export function normalizeTriggerType(raw: string): CanonicalTriggerType | null {
  return TRIGGER_ALIAS_MAP[raw.trim()] ?? null;
}

export function canDispatchWorkflowEvent(params: {
  workflowId: string;
  depth: number;
  visitedWorkflowIds: readonly string[];
  recentOrgExecutionsCount: number;
}): { allowed: boolean; reason?: string } {
  if (params.depth >= MAX_WORKFLOW_DEPTH) {
    return {
      allowed: false,
      reason: `Max workflow recursion depth (${MAX_WORKFLOW_DEPTH}) reached.`,
    };
  }
  if (params.visitedWorkflowIds.includes(params.workflowId)) {
    return {
      allowed: false,
      reason: "Cycle detected: workflow already visited in current event chain.",
    };
  }
  if (params.recentOrgExecutionsCount >= MAX_EXECUTIONS_PER_ORG_PER_HOUR) {
    return {
      allowed: false,
      reason: `Organization hourly execution limit (${MAX_EXECUTIONS_PER_ORG_PER_HOUR}) reached.`,
    };
  }
  return { allowed: true };
}

export function evaluateWorkflowConditionNode(
  node: Pick<WorkflowGraphNodeInput, "subtype" | "params">,
  snapshot: ConditionEvaluationSnapshot
): { matched: boolean; reason: string } {
  const subtype = node.subtype.trim().toUpperCase();
  const params = node.params ?? {};

  if (subtype === "CONTACT TAG" || subtype === "CONTACT_TAG") {
    const targetTag = (params.tag ?? params.value ?? "").trim().toLowerCase();
    const op = (params.operator ?? "has").toLowerCase();
    const has = snapshot.contactTags.some(
      (t) => t.toLowerCase() === targetTag
    );
    const matched = op === "not_has" || op === "missing" ? !has : has;
    return {
      matched,
      reason: matched
        ? `Contact tag check satisfied ("${targetTag}")`
        : `Contact tag check failed ("${targetTag}")`,
    };
  }

  if (subtype === "CONTACT GROUP" || subtype === "CONTACT_GROUP") {
    const targetGroup = (params.groupId ?? params.value ?? "").trim();
    const inGroup = snapshot.contactGroupIds.includes(targetGroup);
    return {
      matched: inGroup,
      reason: inGroup
        ? `Contact belongs to group ${targetGroup}`
        : `Contact is not in group ${targetGroup}`,
    };
  }

  if (
    subtype === "CUSTOMER STATUS" ||
    subtype === "LEAD_STATUS" ||
    subtype === "LEAD STATUS"
  ) {
    const expected = (params.leadStatus ?? params.value ?? "").trim().toUpperCase();
    const actual = snapshot.leadStatus.toUpperCase();
    const matched = !expected || actual === expected;
    return {
      matched,
      reason: `Lead status ${actual} ${matched ? "matches" : "does not match"} ${expected}`,
    };
  }

  if (subtype === "OPT-IN STATUS" || subtype === "OPT_IN_STATUS") {
    const expected = (params.value ?? "OPTED_IN").trim().toUpperCase();
    const matched = snapshot.optInStatus.toUpperCase() === expected;
    return {
      matched,
      reason: `Opt-in status ${snapshot.optInStatus} vs ${expected}`,
    };
  }

  if (subtype === "CUSTOM_FIELD" || subtype === "CUSTOM FIELD") {
    const key = (params.fieldKey ?? params.key ?? "").trim();
    const expected = (params.value ?? "").trim().toLowerCase();
    const actual = (snapshot.customFields[key] ?? "").trim().toLowerCase();
    const matched = key ? actual === expected : false;
    return {
      matched,
      reason: `Custom field "${key}" evaluation (${matched})`,
    };
  }

  if (subtype === "CONVERSATION_STATUS" || subtype === "CONVERSATION STATUS") {
    const expected = (params.status ?? params.value ?? "OPEN").toUpperCase();
    const actual = (snapshot.conversationStatus ?? "").toUpperCase();
    const matched = actual === expected;
    return {
      matched,
      reason: `Conversation status ${actual || "N/A"} vs ${expected}`,
    };
  }

  if (
    subtype === "MESSAGE CONTAINS KEYWORD" ||
    subtype === "MESSAGE_CONTENT" ||
    subtype === "MESSAGE CONTENT"
  ) {
    const keywords = (params.keywords ?? params.keyword ?? params.value ?? "")
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    const body = (snapshot.messageContent ?? "").toLowerCase();
    const matched =
      keywords.length === 0 || keywords.some((kw) => body.includes(kw));
    return {
      matched,
      reason: matched
        ? `Message matched keyword filter`
        : `Message did not contain keywords (${keywords.join(", ")})`,
    };
  }

  if (subtype === "BUSINESS HOURS" || subtype === "TIME_WINDOW") {
    const tz = params.timezone || "UTC";
    const startHour = Number(params.startHour ?? 9);
    const endHour = Number(params.endHour ?? 18);
    const now = snapshot.now ?? new Date();
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now);
    const hour = Number(hourStr);
    const matched = hour >= startHour && hour < endHour;
    return {
      matched,
      reason: `Current hour (${hour} in ${tz}) ${matched ? "within" : "outside"} ${startHour}-${endHour}`,
    };
  }

  return { matched: true, reason: `Condition "${node.subtype}" passed` };
}

export function parseWaitDurationMs(params: Record<string, string>): number {
  const unit = (params.unit ?? "minutes").toLowerCase();
  const amount = Math.max(1, Number(params.amount ?? params.minutes ?? 5));
  if (Number.isFinite(Number(params.delayMs)) && Number(params.delayMs) > 0) {
    return Math.min(30 * 24 * 60 * 60 * 1000, Number(params.delayMs));
  }
  const parsedDuration = params.duration?.trim().toLowerCase() ?? "";
  if (parsedDuration.includes("hour")) {
    const h = parseInt(parsedDuration, 10) || 1;
    return Math.min(30 * 24 * 60 * 60 * 1000, h * 60 * 60 * 1000);
  }
  if (parsedDuration.includes("day")) {
    const d = parseInt(parsedDuration, 10) || 1;
    return Math.min(30 * 24 * 60 * 60 * 1000, d * 24 * 60 * 60 * 1000);
  }
  if (parsedDuration.includes("min")) {
    const m = parseInt(parsedDuration, 10) || 5;
    return Math.min(30 * 24 * 60 * 60 * 1000, m * 60 * 1000);
  }

  const multiplier =
    unit === "days"
      ? 86_400_000
      : unit === "hours"
        ? 3_600_000
        : unit === "seconds"
          ? 1_000
          : 60_000;
  return Math.min(30 * 24 * 60 * 60 * 1000, amount * multiplier);
}

/**
 * Dispatches a real application event onto matching ACTIVE workflows.
 * Safe non-blocking: skips if Redis is unavailable and enforces idempotency + loop guards.
 */
export async function dispatchWorkflowTriggerEvent(
  payload: WorkflowTriggerPayload
): Promise<{ dispatchedCount: number; skippedReason?: string }> {
  const depth = payload.depth ?? 0;
  const visitedWorkflowIds = payload.visitedWorkflowIds ?? [];

  if (!isRedisConfigured()) {
    return {
      dispatchedCount: 0,
      skippedReason: "REDIS_URL not configured",
    };
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentOrgCount = await prisma.workflowExecution.count({
    where: {
      organizationId: payload.organizationId,
      startedAt: { gte: oneHourAgo },
      isDryRun: false,
    },
  });

  const activeWorkflows = await prisma.workflow.findMany({
    where: {
      organizationId: payload.organizationId,
      status: "ACTIVE",
    },
    select: {
      id: true,
      triggerType: true,
    },
  });

  let dispatched = 0;

  for (const wf of activeWorkflows) {
    if (normalizeTriggerType(wf.triggerType) !== payload.triggerType) {
      continue;
    }

    const guard = canDispatchWorkflowEvent({
      workflowId: wf.id,
      depth,
      visitedWorkflowIds,
      recentOrgExecutionsCount: recentOrgCount + dispatched,
    });
    if (!guard.allowed) {
      continue;
    }

    // Deduplicate same trigger event per workflow
    const existing = await prisma.workflowExecution.findUnique({
      where: {
        workflowId_triggerEventId: {
          workflowId: wf.id,
          triggerEventId: payload.triggerEventId,
        },
      },
      select: { id: true },
    });
    if (existing) continue;

    const execution = await prisma.workflowExecution.create({
      data: {
        organizationId: payload.organizationId,
        workflowId: wf.id,
        contactId: payload.contactId ?? null,
        triggerType: payload.triggerType,
        triggerEventId: payload.triggerEventId,
        status: "RUNNING",
        depth,
        currentStepIndex: 0,
        context: {
          conversationId: payload.conversationId ?? null,
          campaignId: payload.campaignId ?? null,
          messageContent: payload.messageContent ?? null,
          tagName: payload.tagName ?? null,
          groupId: payload.groupId ?? null,
          conversationStatus: payload.conversationStatus ?? null,
          visitedWorkflowIds: [...visitedWorkflowIds, wf.id],
        } as Prisma.InputJsonValue,
      },
    });

    await enqueueIdempotentJob(
      QUEUE_NAMES.WORKFLOWS,
      "run-workflow",
      { executionId: execution.id, startStepIndex: 0 },
      `wfexec:${execution.id}:step:0`
    );
    dispatched += 1;
  }

  return { dispatchedCount: dispatched };
}

async function loadSnapshotForExecution(
  organizationId: string,
  contactId: string | null,
  context: Record<string, unknown>
): Promise<ConditionEvaluationSnapshot> {
  if (!contactId) {
    return {
      contactTags: [],
      contactGroupIds: [],
      leadStatus: "",
      optInStatus: "PENDING",
      customFields: {},
      conversationStatus:
        typeof context.conversationStatus === "string"
          ? context.conversationStatus
          : undefined,
      messageContent:
        typeof context.messageContent === "string"
          ? context.messageContent
          : undefined,
    };
  }

  const contact = await prisma.contact.findFirst({
    where: { id: contactId, organizationId, deletedAt: null },
    include: {
      tagAssignments: { include: { tag: { select: { name: true } } } },
      groupMemberships: { select: { groupId: true } },
      customFieldValues: {
        include: { customField: { select: { key: true } } },
      },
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

  if (!contact) {
    return {
      contactTags: [],
      contactGroupIds: [],
      leadStatus: "",
      optInStatus: "PENDING",
      customFields: {},
    };
  }

  return {
    contactTags: contact.tagAssignments.map((t) => t.tag.name),
    contactGroupIds: contact.groupMemberships.map((g) => g.groupId),
    leadStatus: contact.status,
    optInStatus: contact.consents[0]?.status ?? "PENDING",
    customFields: Object.fromEntries(
      contact.customFieldValues.map((cf) => [cf.customField.key, cf.value])
    ),
    conversationStatus:
      typeof context.conversationStatus === "string"
        ? context.conversationStatus
        : contact.conversations[0]?.status,
    messageContent:
      typeof context.messageContent === "string"
        ? context.messageContent
        : undefined,
  };
}

/**
 * Executes workflow steps from `startStepIndex`, suspending cleanly on WAIT steps
 * via BullMQ delayed jobs and recording every step's audit outcome.
 */
export async function processWorkflowRunJob(params: {
  executionId: string;
  startStepIndex?: number;
  throwOnRetryable?: boolean;
}): Promise<{ status: string; stepsExecuted: number }> {
  const execution = await prisma.workflowExecution.findUnique({
    where: { id: params.executionId },
    include: {
      workflow: {
        include: {
          nodes: { orderBy: { createdAt: "asc" } },
        },
      },
    },
  });

  if (!execution || !execution.workflow) {
    return { status: "NOT_FOUND", stepsExecuted: 0 };
  }

  if (
    execution.status === "CANCELLED" ||
    execution.status === "PAUSED" ||
    execution.status === "SUCCESS"
  ) {
    return { status: execution.status, stepsExecuted: 0 };
  }

  if (execution.workflow.status !== "ACTIVE" && !execution.isDryRun) {
    await prisma.workflowExecution.update({
      where: { id: execution.id },
      data: {
        status: "PAUSED",
        errorMessage: `Workflow status is ${execution.workflow.status}. Execution paused.`,
      },
    });
    return { status: "PAUSED", stepsExecuted: 0 };
  }

  if (execution.status === "WAITING") {
    await prisma.workflowExecution.update({
      where: { id: execution.id },
      data: { status: "RUNNING" },
    });
  }

  const orgId = execution.workflow.organizationId;
  const nodes = execution.workflow.nodes.slice(0, MAX_WORKFLOW_STEPS);
  const startIndex = params.startStepIndex ?? execution.currentStepIndex;
  const ctxObj = (execution.context ?? {}) as Record<string, unknown>;
  const visitedWorkflowIds = Array.isArray(ctxObj.visitedWorkflowIds)
    ? (ctxObj.visitedWorkflowIds as string[])
    : [execution.workflowId];

  let executed = 0;

  for (let idx = startIndex; idx < nodes.length; idx += 1) {
    // Re-check workflow live state before executing step
    const liveCheck = await prisma.workflowExecution.findUnique({
      where: { id: execution.id },
      select: {
        status: true,
        workflow: { select: { status: true } },
      },
    });
    if (
      !liveCheck ||
      liveCheck.status === "PAUSED" ||
      liveCheck.status === "CANCELLED" ||
      (!execution.isDryRun && liveCheck.workflow.status !== "ACTIVE")
    ) {
      await prisma.workflowExecution.update({
        where: { id: execution.id },
        data: { status: "PAUSED", currentStepIndex: idx },
      });
      return { status: "PAUSED", stepsExecuted: executed };
    }

    const dbNode = nodes[idx];
    const cfg = (dbNode.configuration ?? {}) as {
      configSummary?: string;
      params?: Record<string, string>;
    };
    const nodeInput: WorkflowGraphNodeInput = {
      id: dbNode.nodeId,
      kind: dbNode.type.toLowerCase() as WorkflowGraphNodeInput["kind"],
      title: dbNode.title,
      subtype: dbNode.subtype,
      configSummary: cfg.configSummary ?? "",
      params: cfg.params ?? {},
    };

    const stepStart = new Date();
    executed += 1;

    if (nodeInput.kind === "trigger") {
      await prisma.workflowExecutionStep.create({
        data: {
          executionId: execution.id,
          nodeId: nodeInput.id,
          stepOrder: idx,
          status: "SUCCESS",
          input: nodeInput.params as Prisma.InputJsonValue,
          output: { event: execution.triggerType ?? dbNode.subtype },
          startedAt: stepStart,
          completedAt: new Date(),
        },
      });
      continue;
    }

    if (nodeInput.kind === "condition") {
      const snapshot = await loadSnapshotForExecution(
        orgId,
        execution.contactId,
        ctxObj
      );
      const cond = evaluateWorkflowConditionNode(nodeInput, snapshot);
      await prisma.workflowExecutionStep.create({
        data: {
          executionId: execution.id,
          nodeId: nodeInput.id,
          stepOrder: idx,
          status: cond.matched ? "SUCCESS" : "SKIPPED",
          input: nodeInput.params as Prisma.InputJsonValue,
          output: { matched: cond.matched, reason: cond.reason },
          startedAt: stepStart,
          completedAt: new Date(),
        },
      });

      if (!cond.matched) {
        await prisma.workflowExecution.update({
          where: { id: execution.id },
          data: {
            status: "SKIPPED",
            currentStepIndex: idx,
            completedAt: new Date(),
            errorMessage: cond.reason,
          },
        });
        return { status: "SKIPPED", stepsExecuted: executed };
      }
      continue;
    }

    if (nodeInput.kind === "delay") {
      const delayMs = parseWaitDurationMs(nodeInput.params);
      await prisma.workflowExecutionStep.create({
        data: {
          executionId: execution.id,
          nodeId: nodeInput.id,
          stepOrder: idx,
          status: "WAITING",
          input: { delayMs },
          output: { scheduledResumeAt: new Date(Date.now() + delayMs).toISOString() },
          startedAt: stepStart,
        },
      });

      await prisma.workflowExecution.update({
        where: { id: execution.id },
        data: {
          status: "WAITING",
          currentStepIndex: idx + 1,
        },
      });

      await enqueueIdempotentJob(
        QUEUE_NAMES.WORKFLOW_STEPS,
        "resume-workflow-step",
        { executionId: execution.id, startStepIndex: idx + 1 },
        `wfexec:${execution.id}:step:${idx + 1}`,
        { delay: delayMs }
      );
      return { status: "WAITING", stepsExecuted: executed };
    }

    // ACTION execution
    try {
      const actionResult = await executeWorkflowActionNode({
        organizationId: orgId,
        workflowId: execution.workflowId,
        workflowName: execution.workflow.name,
        executionId: execution.id,
        contactId: execution.contactId,
        conversationId:
          typeof ctxObj.conversationId === "string"
            ? ctxObj.conversationId
            : null,
        node: nodeInput,
        depth: execution.depth,
        visitedWorkflowIds,
      });

      await prisma.workflowExecutionStep.create({
        data: {
          executionId: execution.id,
          nodeId: nodeInput.id,
          stepOrder: idx,
          status: "SUCCESS",
          input: nodeInput.params as Prisma.InputJsonValue,
          output: actionResult as Prisma.InputJsonValue,
          startedAt: stepStart,
          completedAt: new Date(),
        },
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Action execution error";
      await prisma.workflowExecutionStep.create({
        data: {
          executionId: execution.id,
          nodeId: nodeInput.id,
          stepOrder: idx,
          status: "FAILED",
          input: nodeInput.params as Prisma.InputJsonValue,
          error: errMsg,
          startedAt: stepStart,
          completedAt: new Date(),
        },
      });

      await prisma.$transaction([
        prisma.workflowExecution.update({
          where: { id: execution.id },
          data: {
            status: "FAILED",
            currentStepIndex: idx,
            completedAt: new Date(),
            errorMessage: errMsg,
          },
        }),
        prisma.workflow.update({
          where: { id: execution.workflowId },
          data: { errorMessage: errMsg },
        }),
      ]);

      if (params.throwOnRetryable && err instanceof UnrecoverableError) {
        throw err;
      }
      return { status: "FAILED", stepsExecuted: executed };
    }
  }

  await prisma.workflowExecution.update({
    where: { id: execution.id },
    data: {
      status: "SUCCESS",
      currentStepIndex: nodes.length,
      completedAt: new Date(),
      errorMessage: null,
    },
  });

  return { status: "SUCCESS", stepsExecuted: executed };
}

async function executeWorkflowActionNode(params: {
  organizationId: string;
  workflowId: string;
  workflowName: string;
  executionId: string;
  contactId: string | null;
  conversationId: string | null;
  node: WorkflowGraphNodeInput;
  depth: number;
  visitedWorkflowIds: string[];
}): Promise<Record<string, unknown>> {
  const subtype = params.node.subtype.trim().toUpperCase();
  const p = params.node.params ?? {};

  if (
    subtype === "SEND_WHATSAPP_TEMPLATE" ||
    subtype === "SEND TEMPLATE MESSAGE"
  ) {
    if (!params.contactId) {
      throw new UnrecoverableError("Contact ID missing for template action.");
    }
    const contact = await prisma.contact.findFirst({
      where: {
        id: params.contactId,
        organizationId: params.organizationId,
        deletedAt: null,
      },
      include: {
        consents: {
          where: { channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (!contact) throw new UnrecoverableError("Contact not found.");
    if (contact.consents[0]?.status === "OPTED_OUT") {
      throw new UnrecoverableError("Contact opted out of WhatsApp.");
    }

    const templateName = p.templateName ?? p.template ?? "";
    const templateId = p.templateId;
    const template = await prisma.messageTemplate.findFirst({
      where: {
        organizationId: params.organizationId,
        ...(templateId ? { id: templateId } : { name: templateName }),
      },
    });
    if (!template || template.status !== "APPROVED") {
      throw new UnrecoverableError(
        `Approved template "${templateId || templateName}" not found.`
      );
    }
    const account = template.whatsappAccountId
      ? template.whatsappAccountId
      : (
          await prisma.whatsAppAccount.findFirst({
            where: {
              organizationId: params.organizationId,
              status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
            },
            orderBy: { createdAt: "asc" },
            select: { id: true },
          })
        )?.id;
    if (!account) {
      throw new UnrecoverableError("No WhatsApp account configured.");
    }

    const delivery = await sendWhatsAppTemplateMessage({
      organizationId: params.organizationId,
      whatsappAccountId: account,
      toNormalizedPhone: contact.normalizedPhoneNumber,
      templateName: template.name,
      languageCode: template.language,
      bodyParameters: [contact.fullName],
    });
    if (!delivery.configured || delivery.error || !delivery.metaMessageId) {
      throw new UnrecoverableError(delivery.error ?? "Template send failed.");
    }
    return { metaMessageId: delivery.metaMessageId, template: template.name };
  }

  if (subtype === "SEND_TEXT_MESSAGE" || subtype === "SEND TEXT MESSAGE") {
    if (!params.contactId) {
      throw new UnrecoverableError("Contact ID missing for text action.");
    }
    const contact = await prisma.contact.findFirst({
      where: {
        id: params.contactId,
        organizationId: params.organizationId,
        deletedAt: null,
      },
      include: {
        consents: {
          where: { channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        conversations: {
          orderBy: { lastIncomingMessageAt: "desc" },
          take: 1,
        },
      },
    });
    if (!contact) throw new UnrecoverableError("Contact not found.");
    if (contact.consents[0]?.status === "OPTED_OUT") {
      throw new UnrecoverableError("Contact opted out.");
    }
    const conv = contact.conversations[0];
    if (!conv || !isServiceWindowActive(conv.lastIncomingMessageAt)) {
      throw new UnrecoverableError(
        "24-hour customer service window closed; cannot send freeform text."
      );
    }
    const account =
      conv.whatsappAccountId ??
      (
        await prisma.whatsAppAccount.findFirst({
          where: {
            organizationId: params.organizationId,
            status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        })
      )?.id;
    if (!account) throw new UnrecoverableError("No WhatsApp account configured.");

    const text = p.text ?? p.message ?? params.node.configSummary;
    const delivery = await sendWhatsAppTextMessage({
      organizationId: params.organizationId,
      whatsappAccountId: account,
      toNormalizedPhone: contact.normalizedPhoneNumber,
      body: text,
    });
    if (!delivery.configured || delivery.error || !delivery.metaMessageId) {
      throw new UnrecoverableError(delivery.error ?? "Text send failed.");
    }
    return { metaMessageId: delivery.metaMessageId };
  }

  if (subtype === "ADD_CONTACT_TAG" || subtype === "ADD CONTACT TAG") {
    if (!params.contactId) throw new UnrecoverableError("Contact ID missing.");
    const tagName = (p.tag ?? p.tagName ?? "automated").trim();
    const tag = await prisma.contactTag.upsert({
      where: {
        organizationId_name: {
          organizationId: params.organizationId,
          name: tagName,
        },
      },
      update: {},
      create: { organizationId: params.organizationId, name: tagName },
    });
    await prisma.contactTagAssignment.upsert({
      where: {
        contactId_tagId: { contactId: params.contactId, tagId: tag.id },
      },
      update: {},
      create: { contactId: params.contactId, tagId: tag.id },
    });
    await dispatchWorkflowTriggerEvent({
      organizationId: params.organizationId,
      triggerType: "CONTACT_TAG_ADDED",
      triggerEventId: `${params.executionId}:tag:${tag.id}`,
      contactId: params.contactId,
      tagName,
      depth: params.depth + 1,
      visitedWorkflowIds: params.visitedWorkflowIds,
    });
    return { addedTag: tagName };
  }

  if (subtype === "REMOVE_CONTACT_TAG" || subtype === "REMOVE CONTACT TAG") {
    if (!params.contactId) throw new UnrecoverableError("Contact ID missing.");
    const tagName = (p.tag ?? p.tagName ?? "").trim();
    const tag = await prisma.contactTag.findFirst({
      where: { organizationId: params.organizationId, name: tagName },
    });
    if (tag) {
      await prisma.contactTagAssignment.deleteMany({
        where: { contactId: params.contactId, tagId: tag.id },
      });
    }
    return { removedTag: tagName };
  }

  if (
    subtype === "ADD_CONTACT_TO_GROUP" ||
    subtype === "ADD CONTACT TO GROUP"
  ) {
    if (!params.contactId) throw new UnrecoverableError("Contact ID missing.");
    const groupId = p.groupId?.trim();
    if (!groupId) throw new UnrecoverableError("Group ID missing.");
    const grp = await prisma.contactGroup.findFirst({
      where: { id: groupId, organizationId: params.organizationId },
      select: { id: true },
    });
    if (!grp) throw new UnrecoverableError("Target group not found in org.");
    await prisma.contactGroupMember.upsert({
      where: { groupId_contactId: { groupId: grp.id, contactId: params.contactId } },
      update: {},
      create: { groupId: grp.id, contactId: params.contactId },
    });
    return { addedToGroup: grp.id };
  }

  if (
    subtype === "ASSIGN_CONVERSATION" ||
    subtype === "ASSIGN CONVERSATION"
  ) {
    const convId =
      params.conversationId ??
      (params.contactId
        ? (
            await prisma.conversation.findFirst({
              where: {
                organizationId: params.organizationId,
                contactId: params.contactId,
              },
              orderBy: { updatedAt: "desc" },
              select: { id: true },
            })
          )?.id
        : undefined);
    if (!convId) throw new UnrecoverableError("Conversation not found.");
    const targetUserId = p.assignedToUserId ?? null;
    if (targetUserId) {
      const mem = await prisma.organizationMember.findFirst({
        where: {
          organizationId: params.organizationId,
          userId: targetUserId,
          status: "ACTIVE",
        },
        select: { id: true },
      });
      if (!mem) throw new UnrecoverableError("Assignee not in organization.");
    }
    await prisma.conversation.update({
      where: { id: convId },
      data: { assignedToId: targetUserId },
    });
    return { conversationId: convId, assignedToUserId: targetUserId };
  }

  if (
    subtype === "UPDATE_CONVERSATION_STATUS" ||
    subtype === "UPDATE CONVERSATION STATUS"
  ) {
    const convId =
      params.conversationId ??
      (params.contactId
        ? (
            await prisma.conversation.findFirst({
              where: {
                organizationId: params.organizationId,
                contactId: params.contactId,
              },
              orderBy: { updatedAt: "desc" },
              select: { id: true },
            })
          )?.id
        : undefined);
    if (!convId) throw new UnrecoverableError("Conversation not found.");
    const nextStatus = (p.status ?? "CLOSED").toUpperCase() as
      | "OPEN"
      | "CLOSED"
      | "ARCHIVED";
    await prisma.conversation.update({
      where: { id: convId },
      data: { status: nextStatus },
    });
    return { conversationId: convId, status: nextStatus };
  }

  if (
    subtype === "INTERNAL_NOTIFICATION" ||
    subtype === "SEND NOTIFICATION"
  ) {
    const members = await prisma.organizationMember.findMany({
      where: { organizationId: params.organizationId },
      select: { userId: true },
      take: 20,
    });
    if (members.length > 0) {
      const description =
        p.message ??
        params.node.configSummary ??
        `Automation workflow "${params.workflowName}" triggered.`;
      await prisma.notification.createMany({
        data: members.map((m) => ({
          organizationId: params.organizationId,
          userId: m.userId,
          category: "SYSTEM",
          title: `Workflow: ${params.workflowName}`,
          description,
          actionUrl: "/dashboard/automation",
        })),
      });
    }
    return { notified: members.length > 0, recipients: members.length };
  }

  if (subtype === "ADD INTERNAL NOTE") {
    if (params.conversationId) {
      await prisma.internalNote.create({
        data: {
          conversationId: params.conversationId,
          content: p.note ?? p.message ?? params.node.configSummary,
        },
      });
    }
    return { noted: true };
  }

  return { skippedUnsupported: subtype };
}

/**
 * Pure non-mutating test runner for Preview / Test Mode (never sends real Meta messages).
 */
export function simulateWorkflowDryRun(params: {
  nodes: readonly WorkflowGraphNodeInput[];
  snapshot: ConditionEvaluationSnapshot;
}): {
  outcome: "SUCCESS" | "SKIPPED" | "FAILED";
  steps: Array<{
    nodeId: string;
    kind: WorkflowGraphNodeInput["kind"];
    subtype: string;
    status: "SUCCESS" | "SKIPPED";
    detail: string;
  }>;
} {
  const steps: Array<{
    nodeId: string;
    kind: WorkflowGraphNodeInput["kind"];
    subtype: string;
    status: "SUCCESS" | "SKIPPED";
    detail: string;
  }> = [];

  for (const node of params.nodes.slice(0, MAX_WORKFLOW_STEPS)) {
    if (node.kind === "trigger") {
      steps.push({
        nodeId: node.id,
        kind: node.kind,
        subtype: node.subtype,
        status: "SUCCESS",
        detail: `Dry-run trigger matched: ${node.subtype}`,
      });
      continue;
    }

    if (node.kind === "condition") {
      const res = evaluateWorkflowConditionNode(node, params.snapshot);
      steps.push({
        nodeId: node.id,
        kind: node.kind,
        subtype: node.subtype,
        status: res.matched ? "SUCCESS" : "SKIPPED",
        detail: res.reason,
      });
      if (!res.matched) {
        return { outcome: "SKIPPED", steps };
      }
      continue;
    }

    if (node.kind === "delay") {
      const ms = parseWaitDurationMs(node.params);
      steps.push({
        nodeId: node.id,
        kind: node.kind,
        subtype: node.subtype,
        status: "SUCCESS",
        detail: `Dry-run WAIT step would schedule BullMQ delay of ${Math.round(ms / 60000)}m`,
      });
      continue;
    }

    steps.push({
      nodeId: node.id,
      kind: node.kind,
      subtype: node.subtype,
      status: "SUCCESS",
      detail: `Dry-run action validated (not sent live): ${node.subtype}`,
    });
  }

  return { outcome: "SUCCESS", steps };
}
