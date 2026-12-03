"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createWorkflowInputSchema } from "../schemas/automation.schema";
import { createWorkflowForSession } from "../services/workflow.server.service";

export async function createWorkflowAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "automation.manage",
    schema: createWorkflowInputSchema,
    input,
    rateLimitKey: "automation:create",
    maxRequestsPerMinute: 40,
    handler: async (ctx, parsed) => {
      return createWorkflowForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/automation");
  }
  return res;
}
