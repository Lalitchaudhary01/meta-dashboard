"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getDashboardAnalyticsForSession } from "../services/analytics.server.service";

export async function getDashboardAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:dashboard",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getDashboardAnalyticsForSession(ctx, parsed);
    },
  });
}
