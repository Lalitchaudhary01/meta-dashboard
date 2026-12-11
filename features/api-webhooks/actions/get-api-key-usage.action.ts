"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { apiKeyIdSchema } from "../schemas/developers.schema";
import { getApiKeyUsageForSession } from "../services/api-key.service";

export async function getApiKeyUsageAction(input: unknown) {
  return runAuthenticatedAction({
    schema: apiKeyIdSchema,
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.api.manage") &&
        !hasPermission(ctx.permissions, "integrations.api.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to view API key usage."
        );
      }
      return getApiKeyUsageForSession(ctx, parsed.id);
    },
  });
}
