"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getAutomationAnalyticsForSession } from "../services/analytics.server.service";

export async function getAutomationAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:automation",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getAutomationAnalyticsForSession(ctx, parsed);
    },
  });
}
