"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getWorkflowExecutionsQuerySchema } from "../schemas/automation.schema";
import { getWorkflowExecutionsForSession } from "../services/workflow.server.service";

export async function getWorkflowExecutionsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "automation.view",
    schema: getWorkflowExecutionsQuerySchema,
    input,
    rateLimitKey: "automation:executions",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getWorkflowExecutionsForSession(ctx, parsed);
    },
  });
}
