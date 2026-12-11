"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { deliveryIdSchema } from "../schemas/developers.schema";
import { replayWebhookDeliveryForSession } from "../services/webhook.service";

export async function replayWebhookDeliveryAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: deliveryIdSchema,
    input,
    rateLimitKey: "webhook:replay",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return replayWebhookDeliveryForSession(ctx, parsed.deliveryId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
