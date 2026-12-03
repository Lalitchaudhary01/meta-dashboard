"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getContactAnalyticsForSession } from "../services/analytics.server.service";

export async function getContactAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:contacts",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getContactAnalyticsForSession(ctx, parsed);
    },
  });
}
