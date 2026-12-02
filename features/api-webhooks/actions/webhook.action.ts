"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { encryptSecret, generateSecureToken } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import { webhookFormSchema } from "../schemas/developers.schema";

const webhookSaveSchema = webhookFormSchema.extend({
  id: z.string().uuid().optional(),
  events: z.array(z.string()).min(1, "Select at least one webhook event"),
});

const webhookIdSchema = z.object({ id: z.string().uuid() });

export async function upsertWebhookAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookSaveSchema,
    input,
    handler: async (ctx, parsed) => {
      if (parsed.id) {
        const updated = await prisma.webhook.updateMany({
          where: { id: parsed.id, organizationId: ctx.organizationId },
          data: {
            name: parsed.name,
            endpointUrl: parsed.endpointUrl,
            subscribedEvents: parsed.events,
            status: parsed.enabled ? "ENABLED" : "DISABLED",
          },
        });
        if (updated.count === 0) throw new Error("Webhook not found.");

        await recordActivityLog(ctx, {
          module: "API & Webhooks",
          category: "API",
          action: "UPDATED",
          entityType: "Webhook",
          entityId: parsed.id,
          affectedResource: parsed.name,
          description: `Updated webhook "${parsed.name}"`,
          isSecurityEvent: true,
        });

        revalidatePath("/dashboard/developers");
        return { id: parsed.id };
      }

      const signingSecret = generateSecureToken("whsec");
      const created = await prisma.webhook.create({
        data: {
          organizationId: ctx.organizationId,
          name: parsed.name,
          endpointUrl: parsed.endpointUrl,
          encryptedSecret: encryptSecret(signingSecret),
          secretMasked: `${signingSecret.slice(0, 10)}••••••••••••`,
          subscribedEvents: parsed.events,
          status: parsed.enabled ? "ENABLED" : "DISABLED",
        },
      });

      await recordActivityLog(ctx, {
        module: "API & Webhooks",
        category: "API",
        action: "CREATED",
        entityType: "Webhook",
        entityId: created.id,
        affectedResource: created.name,
        description: `Created webhook endpoint "${created.name}"`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/developers");
      return { id: created.id };
    },
  });
}

export async function deleteWebhookAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "integrations.webhooks.manage",
    schema: webhookIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.webhook.deleteMany({
        where: { id: parsed.id, organizationId: ctx.organizationId },
      });

      revalidatePath("/dashboard/developers");
      return { deleted: true };
    },
  });
}

