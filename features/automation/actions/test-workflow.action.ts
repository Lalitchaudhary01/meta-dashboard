"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { testWorkflowInputSchema } from "../schemas/automation.schema";
import { testWorkflowDryRunForSession } from "../services/workflow.server.service";

export async function testWorkflowAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "automation.manage",
    schema: testWorkflowInputSchema,
    input,
    rateLimitKey: "automation:test",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return testWorkflowDryRunForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/automation");
  }
  return res;
}
