"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  timezone: z.string().trim().min(2),
  defaultLanguage: z.string().trim().min(2),
  defaultCurrency: z.string().trim().min(2),
});

export async function updateWorkspaceAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: updateWorkspaceSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.workspace.update({
        where: { id: ctx.workspaceId },
        data: {
          name: parsed.name,
          timezone: parsed.timezone,
          defaultLanguage: parsed.defaultLanguage,
          defaultCurrency: parsed.defaultCurrency,
        },
      });

      await recordActivityLog(ctx, {
        module: "Workspace",
        category: "Settings",
        action: "UPDATED",
        entityType: "Workspace",
        entityId: updated.id,
        description: `Updated workspace defaults (${updated.timezone})`,
      });

      revalidatePath("/dashboard/settings");
      return { id: updated.id };
    },
  });
}

