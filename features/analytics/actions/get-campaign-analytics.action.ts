"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignAnalyticsQuerySchema } from "../schemas/analytics.schema";
import { getCampaignAnalyticsForSession } from "../services/analytics.server.service";

export async function getCampaignAnalyticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "reports.analytics.view",
    schema: campaignAnalyticsQuerySchema,
    input,
    rateLimitKey: "analytics:campaigns",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getCampaignAnalyticsForSession(ctx, parsed);
    },
  });
}
