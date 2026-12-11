"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { paginationQuerySchema } from "../schemas/billing.schema";
import { getBillingHistoryForSession } from "../services/billing.server.service";

export async function getBillingHistoryAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: paginationQuerySchema,
    input,
    rateLimitKey: "billing:history",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getBillingHistoryForSession(ctx, parsed.page, parsed.pageSize);
    },
  });
}
