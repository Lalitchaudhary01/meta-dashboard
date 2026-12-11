"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { usageHistoryQuerySchema } from "../schemas/billing.schema";
import { getUsageHistoryForSession } from "../services/billing.server.service";

export async function getUsageHistoryAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: usageHistoryQuerySchema,
    input,
    rateLimitKey: "billing:usage:history",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getUsageHistoryForSession(ctx, parsed);
    },
  });
}
