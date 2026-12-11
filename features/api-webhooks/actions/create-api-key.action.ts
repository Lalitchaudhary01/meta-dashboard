"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createApiKeySchema } from "../schemas/developers.schema";
import { createApiKeyForSession } from "../services/api-key.service";

export async function createApiKeyAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.api.manage",
    schema: createApiKeySchema,
    input,
    rateLimitKey: "api_key:create",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return createApiKeyForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
