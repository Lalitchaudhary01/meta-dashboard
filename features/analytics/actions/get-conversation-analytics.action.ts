"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getConversationAnalyticsForSession } from "../services/analytics.server.service";

export async function getConversationAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:conversations",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getConversationAnalyticsForSession(ctx, parsed);
    },
  });
}
