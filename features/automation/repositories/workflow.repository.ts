import { Prisma, WorkflowExecutionStatus, WorkflowStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type {
  GetWorkflowExecutionsQueryInput,
  GetWorkflowsQueryInput,
} from "../schemas/automation.schema";

const workflowInclude = {
  nodes: { orderBy: { createdAt: "asc" as const } },
  executions: { select: { status: true } },
} satisfies Prisma.WorkflowInclude;

export type WorkflowFullRow = Prisma.WorkflowGetPayload<{
  include: typeof workflowInclude;
}>;

export async function listWorkflowsPaginated(
  organizationId: string,
  filters: GetWorkflowsQueryInput
) {
  const where: Prisma.WorkflowWhereInput = { organizationId };

  if (filters.status !== "ALL") {
    where.status = filters.status as WorkflowStatus;
  }
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
      { triggerType: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const skip = (filters.page - 1) * filters.pageSize;
  const [rows, totalCount, allStatusRows, totalExecutions] = await Promise.all([
    prisma.workflow.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      include: workflowInclude,
    }),
    prisma.workflow.count({ where }),
    prisma.workflow.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.workflowExecution.count({
      where: { workflow: { organizationId } },
    }),
  ]);

  const counts = new Map<WorkflowStatus, number>();
  let totalAll = 0;
  for (const r of allStatusRows) {
    counts.set(r.status, r._count._all);
    totalAll += r._count._all;
  }

  return {
    rows,
    totalCount,
    kpis: {
      total: totalAll,
      active: counts.get("ACTIVE") ?? 0,
      paused: counts.get("PAUSED") ?? 0,
      totalExecutions,
    },
  };
}

export async function findWorkflowByIdForOrg(
  organizationId: string,
  workflowId: string
): Promise<WorkflowFullRow | null> {
  return prisma.workflow.findFirst({
    where: { id: workflowId, organizationId },
    include: workflowInclude,
  });
}

export async function listWorkflowExecutionsPaginated(
  organizationId: string,
  filters: GetWorkflowExecutionsQueryInput
) {
  const where: Prisma.WorkflowExecutionWhereInput = {
    workflow: { organizationId },
  };
  if (filters.workflowId) {
    where.workflowId = filters.workflowId;
  }
  if (filters.status !== "ALL") {
    where.status = filters.status as WorkflowExecutionStatus;
  }

  const skip = (filters.page - 1) * filters.pageSize;
  const [rows, totalCount] = await Promise.all([
    prisma.workflowExecution.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy: { startedAt: "desc" },
      include: {
        workflow: { select: { name: true, triggerType: true } },
        contact: { select: { fullName: true } },
      },
    }),
    prisma.workflowExecution.count({ where }),
  ]);

  return { rows, totalCount };
}

export async function findWorkflowExecutionByIdForOrg(
  organizationId: string,
  executionId: string
) {
  return prisma.workflowExecution.findFirst({
    where: {
      id: executionId,
      workflow: { organizationId },
    },
    include: {
      workflow: { select: { name: true, triggerType: true } },
      contact: { select: { fullName: true } },
      steps: { orderBy: [{ stepOrder: "asc" }, { startedAt: "asc" }] },
    },
  });
}
