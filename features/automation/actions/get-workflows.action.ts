"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getWorkflowsQuerySchema } from "../schemas/automation.schema";
import { getWorkflowsForSession } from "../services/workflow.server.service";

export async function getWorkflowsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "automation.view",
    schema: getWorkflowsQuerySchema,
    input,
    rateLimitKey: "automation:list",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getWorkflowsForSession(ctx, parsed);
    },
  });
}
