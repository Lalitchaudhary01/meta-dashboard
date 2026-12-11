"use server";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { listApiKeysSchema } from "../schemas/developers.schema";
import { listApiKeysForSession } from "../services/api-key.service";

export async function listApiKeysAction(input: unknown = {}) {
  return runAuthenticatedAction({
    schema: listApiKeysSchema.optional().default({ status: "ALL", search: "" }),
    input,
    handler: async (ctx, parsed) => {
      if (
        !hasPermission(ctx.permissions, "integrations.api.manage") &&
        !hasPermission(ctx.permissions, "integrations.api.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to view API keys."
        );
      }
      return listApiKeysForSession(ctx, parsed);
    },
  });
}
