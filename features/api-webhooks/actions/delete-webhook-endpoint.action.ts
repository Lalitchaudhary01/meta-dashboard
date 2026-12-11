"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { webhookIdSchema } from "../schemas/developers.schema";
import { deleteWebhookEndpointForSession } from "../services/webhook.service";

export async function deleteWebhookEndpointAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookIdSchema,
    input,
    rateLimitKey: "webhook:delete",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return deleteWebhookEndpointForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
