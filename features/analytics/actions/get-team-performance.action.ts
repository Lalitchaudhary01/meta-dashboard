"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { analyticsRangeQuerySchema } from "../schemas/analytics.schema";
import { getTeamPerformanceForSession } from "../services/analytics.server.service";

export async function getTeamPerformanceAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "reports.team.view",
    schema: analyticsRangeQuerySchema,
    input,
    rateLimitKey: "analytics:team",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getTeamPerformanceForSession(ctx, parsed);
    },
  });
}
