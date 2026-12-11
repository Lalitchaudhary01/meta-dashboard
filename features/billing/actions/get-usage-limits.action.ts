"use server";

import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { getUsageLimitsForSession } from "../services/billing.server.service";

export async function getUsageLimitsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:usage:limits",
    maxRequestsPerMinute: 120,
    handler: async (ctx) => {
      return getUsageLimitsForSession(ctx);
    },
  });
}
