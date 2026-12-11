"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createWebhookEndpointSchema } from "../schemas/developers.schema";
import { createWebhookEndpointForSession } from "../services/webhook.service";

export async function createWebhookEndpointAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: createWebhookEndpointSchema,
    input,
    rateLimitKey: "webhook:create",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return createWebhookEndpointForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
