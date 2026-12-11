"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listWebhooksSchema } from "../schemas/developers.schema";
import { listWebhookEndpointsForSession } from "../services/webhook.service";

export async function listWebhookEndpointsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    schema: listWebhooksSchema.optional().default({ status: "ALL", search: "" }),
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.webhooks.manage") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to view webhook endpoints."
        );
      }
      return listWebhookEndpointsForSession(ctx, parsed);
    },
  });
}
