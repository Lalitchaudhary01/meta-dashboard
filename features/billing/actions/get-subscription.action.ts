"use server";

import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { getSubscriptionForSession } from "../services/billing.server.service";

export async function getSubscriptionAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:subscription",
    maxRequestsPerMinute: 120,
    handler: async (ctx) => {
      return getSubscriptionForSession(ctx);
    },
  });
}
