"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getMessageAnalyticsForSession } from "../services/analytics.server.service";

export async function getMessageAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "reports.analytics.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:messages",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getMessageAnalyticsForSession(ctx, parsed);
    },
  });
}
