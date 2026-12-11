"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { webhookIdSchema } from "../schemas/developers.schema";
import { rotateWebhookSecretForSession } from "../services/webhook.service";

export async function rotateWebhookSecretAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookIdSchema,
    input,
    rateLimitKey: "webhook:rotate_secret",
    maxRequestsPerMinute: 15,
    handler: async (ctx, parsed) => {
      return rotateWebhookSecretForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
