"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateWorkflowInputSchema } from "../schemas/automation.schema";
import { updateWorkflowForSession } from "../services/workflow.server.service";

export async function updateWorkflowAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "automation.manage",
    schema: updateWorkflowInputSchema,
    input,
    rateLimitKey: "automation:update",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return updateWorkflowForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/automation");
  }
  return res;
}
