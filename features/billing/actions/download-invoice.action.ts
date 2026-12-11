"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { invoiceIdSchema } from "../schemas/billing.schema";
import { downloadInvoiceDocumentForSession } from "../services/billing.server.service";

export async function downloadInvoiceAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: invoiceIdSchema,
    input,
    rateLimitKey: "billing:invoice:download",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return downloadInvoiceDocumentForSession(ctx, parsed.invoiceId);
    },
  });
}
