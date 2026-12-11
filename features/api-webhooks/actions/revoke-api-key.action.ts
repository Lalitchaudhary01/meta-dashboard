"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { apiKeyIdSchema } from "../schemas/developers.schema";
import { revokeApiKeyForSession } from "../services/api-key.service";

export async function revokeApiKeyAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.api.manage",
    schema: apiKeyIdSchema,
    input,
    rateLimitKey: "api_key:revoke",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return revokeApiKeyForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
