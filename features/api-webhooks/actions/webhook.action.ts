"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { webhookFormSchema, webhookEventNameSchema, webhookIdSchema } from "../schemas/developers.schema";
import {
  createWebhookEndpointForSession,
  deleteWebhookEndpointForSession,
  updateWebhookEndpointForSession,
} from "../services/webhook.service";

const webhookSaveSchema = webhookFormSchema.extend({
  id: z.string().uuid().optional(),
  events: z.array(webhookEventNameSchema).min(1, "Select at least one webhook event"),
});

export async function upsertWebhookAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookSaveSchema,
    input,
    handler: async (ctx, parsed) => {
      if (parsed.id) {
        const { endpoint } = await updateWebhookEndpointForSession(ctx, {
          id: parsed.id,
          name: parsed.name,
          endpointUrl: parsed.endpointUrl,
          events: parsed.events,
          enabled: parsed.enabled,
        });
        return { id: endpoint.id };
      }
      const { endpoint, oneTimeSigningSecret } =
        await createWebhookEndpointForSession(ctx, {
          name: parsed.name,
          endpointUrl: parsed.endpointUrl,
          events: parsed.events,
          enabled: parsed.enabled,
        });
      return { id: endpoint.id, oneTimeSigningSecret };
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}

export async function deleteWebhookAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await deleteWebhookEndpointForSession(ctx, parsed.id);
      return { deleted: true };
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
