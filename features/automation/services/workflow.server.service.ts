import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { WorkflowNodeItem } from "@/types/modules";
import { validateWorkflowNodesForActivation } from "./workflow.helpers";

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

