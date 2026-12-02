"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { encryptSecret } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";

const updateIntegrationSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["CONNECTED", "NOT_CONNECTED", "REQUIRES_ATTENTION"]),
  configValues: z.record(z.string(), z.string()).default({}),
});

export async function updateIntegrationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "integrations.manage",
    schema: updateIntegrationSchema,
    input,
    handler: async (ctx, parsed) => {
      const existing = await prisma.integration.findFirst({
        where: { id: parsed.id, organizationId: ctx.organizationId },
      });
      if (!existing) throw new Error("Integration not found.");
      if (existing.status === "COMING_SOON") {
        throw new Error("This integration is not yet available.");
      }

      const encryptedConfig =
        Object.keys(parsed.configValues).length > 0
          ? encryptSecret(JSON.stringify(parsed.configValues))
          : existing.encryptedConfig;

      await prisma.integration.update({
        where: { id: existing.id },
        data: {
          status: parsed.status,
          encryptedConfig,
          lastSyncedAt:
            parsed.status === "CONNECTED" ? new Date() : existing.lastSyncedAt,
        },
      });

      await recordActivityLog(ctx, {
        module: "Integrations",
        action: "UPDATED",
        entityType: "Integration",
        entityId: existing.id,
        affectedResource: existing.name,
        description: `Updated integration ${existing.name} to ${parsed.status}`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/integrations");
      return { status: parsed.status };
    },
  });
}

