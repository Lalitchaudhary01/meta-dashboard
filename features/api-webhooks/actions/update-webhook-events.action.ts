"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateWebhookEventsSchema } from "../schemas/developers.schema";
import { updateWebhookEndpointForSession } from "../services/webhook.service";

export async function updateWebhookEventsAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: updateWebhookEventsSchema,
    input,
    rateLimitKey: "webhook:events",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return updateWebhookEndpointForSession(ctx, {
        id: parsed.id,
        events: parsed.events,
      });
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
