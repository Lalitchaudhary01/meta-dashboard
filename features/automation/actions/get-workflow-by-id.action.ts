"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { workflowIdSchema } from "../schemas/automation.schema";
import { getWorkflowByIdForSession } from "../services/workflow.server.service";

export async function getWorkflowByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "automation.view",
    schema: workflowIdSchema,
    input,
    rateLimitKey: "automation:get",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getWorkflowByIdForSession(ctx, parsed.workflowId);
    },
  });
}
