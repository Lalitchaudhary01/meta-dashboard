"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listWebhookDeliveriesSchema } from "../schemas/developers.schema";
import { listWebhookDeliveriesForSession } from "../services/webhook.service";

export async function listWebhookDeliveriesAction(input: unknown = {}) {
  return runAuthenticatedAction({
    schema: listWebhookDeliveriesSchema.optional().default({
      status: "ALL",
      deadLetterOnly: false,
      page: 1,
      pageSize: 25,
    }),
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.webhooks.manage") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to view webhook deliveries."
        );
      }
      return listWebhookDeliveriesForSession(ctx, parsed);
    },
  });
}
