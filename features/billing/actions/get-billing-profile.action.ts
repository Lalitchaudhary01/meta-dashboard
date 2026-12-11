"use server";

import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { getBillingProfileForSession } from "../services/billing.server.service";

export async function getBillingProfileAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:profile:get",
    maxRequestsPerMinute: 120,
    handler: async (ctx) => {
      return getBillingProfileForSession(ctx);
    },
  });
}
