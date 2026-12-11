"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { testWebhookSchema } from "../schemas/developers.schema";
import { sendTestWebhookForSession } from "../services/webhook.service";

export async function testWebhookEndpointAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: testWebhookSchema,
    input,
    rateLimitKey: "webhook:test",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return sendTestWebhookForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
