"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { webhookIdSchema } from "../schemas/developers.schema";
import { getWebhookEndpointForSession } from "../services/webhook.service";

export async function getWebhookEndpointAction(input: unknown) {
  return runAuthenticatedAction({
    schema: webhookIdSchema,
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.webhooks.manage") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to inspect webhook endpoint details."
        );
      }
      return getWebhookEndpointForSession(ctx, parsed.id);
    },
  });
}
