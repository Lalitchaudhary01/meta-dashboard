"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { deliveryIdSchema } from "../schemas/developers.schema";
import { getWebhookDeliveryForSession } from "../services/webhook.service";

export async function getWebhookDeliveryAction(input: unknown) {
  return runAuthenticatedAction({
    schema: deliveryIdSchema,
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.webhooks.manage") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to inspect webhook delivery details."
        );
      }
      return getWebhookDeliveryForSession(ctx, parsed.deliveryId);
    },
  });
}
