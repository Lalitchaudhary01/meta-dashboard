"use server";

import { z } from "zod";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getApiUsageStatisticsForSession } from "../services/api-key.service";

export async function getApiUsageStatisticsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    schema: z.object({}).optional().default({}),
    input,
    handler: async (ctx) => {
      if (
        !hasPermission(ctx.permissions, "integrations.api.manage") &&
        !hasPermission(ctx.permissions, "integrations.api.view") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.manage") &&
        !hasPermission(ctx.permissions, "integrations.webhooks.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to view API and webhook statistics."
        );
      }
      return getApiUsageStatisticsForSession(ctx);
    },
  });
}
