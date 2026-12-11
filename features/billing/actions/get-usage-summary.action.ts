"use server";

import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { getUsageSummaryForSession } from "../services/billing.server.service";

export async function getUsageSummaryAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:usage:summary",
    maxRequestsPerMinute: 120,
    handler: async (ctx) => {
      return getUsageSummaryForSession(ctx);
    },
  });
}
