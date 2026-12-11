"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { rotateApiKeySchema } from "../schemas/developers.schema";
import { rotateApiKeyForSession } from "../services/api-key.service";

export async function rotateApiKeyAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "integrations.api.manage",
    schema: rotateApiKeySchema,
    input,
    rateLimitKey: "api_key:rotate",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return rotateApiKeyForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/developers");
  }
  return res;
}
