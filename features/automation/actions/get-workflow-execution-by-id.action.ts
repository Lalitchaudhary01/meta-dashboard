"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { executionIdSchema } from "../schemas/automation.schema";
import { getWorkflowExecutionByIdForSession } from "../services/workflow.server.service";

export async function getWorkflowExecutionByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "automation.view",
    schema: executionIdSchema,
    input,
    rateLimitKey: "automation:execution-detail",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getWorkflowExecutionByIdForSession(ctx, parsed.executionId);
    },
  });
}
