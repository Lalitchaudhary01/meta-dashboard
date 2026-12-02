"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { exportContactsInputSchema } from "../schemas/contact.schema";
import { exportContactsForSession } from "../services/contact.server.service";

export async function exportContactsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.export",
    schema: exportContactsInputSchema,
    input,
    rateLimitKey: "contacts:export",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return exportContactsForSession(ctx, parsed);
    },
  });
}

