"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateWebhookEndpointSchema } from "../schemas/developers.schema";
import { updateWebhookEndpointForSession } from "../services/webhook.service";

export async function updateWebhookEndpointAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: updateWebhookEndpointSchema,
    input,
    rateLimitKey: "webhook:update",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return updateWebhookEndpointForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
