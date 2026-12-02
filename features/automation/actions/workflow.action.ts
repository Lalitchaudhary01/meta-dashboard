"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveWorkflowNodesInDb } from "../services/workflow.server.service";
import { validateWorkflowNodesForActivation } from "../services/workflow.helpers";
import { workflowSchema } from "../schemas/automation.schema";

const workflowCreateSchema = workflowSchema.extend({
  triggerLabel: z.string().min(2),
});

const workflowStatusSchema = z.object({
  workflowId: z.string().uuid(),
  status: z.enum(["ACTIVE", "PAUSED", "DRAFT"]),
});

const workflowNodesSchema = z.object({
  workflowId: z.string().uuid(),
  nodes: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["trigger", "condition", "action", "delay"]),
      title: z.string().trim().min(1),
      subtype: z.string().trim().min(1),
      configSummary: z.string(),
      params: z.record(z.string(), z.string()),
    })
  ),
});

export async function createWorkflowAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "automation.manage",
    schema: workflowCreateSchema,
    input,
    handler: async (ctx, parsed) => {
      const created = await prisma.workflow.create({
        data: {
          organizationId: ctx.organizationId,
          name: parsed.name,
          description: parsed.description,
          triggerType: parsed.triggerLabel,
          status: "DRAFT",
          createdById: ctx.userId,
        },
      });

      await recordActivityLog(ctx, {
        module: "Automation",
        action: "CREATED",
        entityType: "Workflow",
        entityId: created.id,
        affectedResource: created.name,
        description: `Created automation workflow "${created.name}"`,
      });

      revalidatePath("/dashboard/automation");
      return { id: created.id };
    },
  });
}

export async function updateWorkflowStatusAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "automation.manage",
    schema: workflowStatusSchema,
    input,
    handler: async (ctx, parsed) => {
      const wf = await prisma.workflow.findFirst({
        where: { id: parsed.workflowId, organizationId: ctx.organizationId },
        include: { nodes: true },
      });
      if (!wf) throw new Error("Workflow not found.");

      if (parsed.status === "ACTIVE") {
        const mapped = wf.nodes.map((n) => ({
          id: n.nodeId,
          kind: n.type.toLowerCase() as "trigger" | "condition" | "action" | "delay",
          title: n.title,
          subtype: n.subtype,
          configSummary: "",
          params: {},
        }));
        const validation = validateWorkflowNodesForActivation(mapped);
        if (!validation.valid) {
          throw new Error(
            validation.reason ?? "Workflow configuration is incomplete."
          );
        }
      }

      await prisma.workflow.update({
        where: { id: wf.id },
        data: { status: parsed.status },
      });

      revalidatePath("/dashboard/automation");
      return { status: parsed.status };
    },
  });
}

export async function saveWorkflowNodesAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "automation.manage",
    schema: workflowNodesSchema,
    input,
    handler: async (ctx, parsed) => {
      await saveWorkflowNodesInDb({
        organizationId: ctx.organizationId,
        workflowId: parsed.workflowId,
        nodes: parsed.nodes,
      });

      revalidatePath("/dashboard/automation");
      return { savedCount: parsed.nodes.length };
    },
  });
}

