"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { paginationQuerySchema } from "../schemas/billing.schema";
import { getInvoicesForSession } from "../services/billing.server.service";

export async function getInvoicesAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: paginationQuerySchema,
    input,
    rateLimitKey: "billing:invoices",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return getInvoicesForSession(ctx, parsed.page, parsed.pageSize);
    },
  });
}
