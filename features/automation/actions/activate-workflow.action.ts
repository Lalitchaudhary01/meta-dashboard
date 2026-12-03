"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { workflowIdSchema } from "../schemas/automation.schema";
import { activateWorkflowForSession } from "../services/workflow.server.service";

export async function activateWorkflowAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "automation.manage",
    schema: workflowIdSchema,
    input,
    rateLimitKey: "automation:activate",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return activateWorkflowForSession(ctx, parsed.workflowId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/automation");
  }
  return res;
}
