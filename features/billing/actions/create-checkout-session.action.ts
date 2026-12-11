"use server";

import { revalidatePath } from "next/cache";
import { runAuthenticatedAction } from "@/lib/auth";
import { createCheckoutSessionSchema } from "../schemas/billing.schema";
import { createCheckoutSessionForSession } from "../services/billing.server.service";

export async function createCheckoutSessionAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: createCheckoutSessionSchema,
    input,
    rateLimitKey: "billing:checkout",
    maxRequestsPerMinute: 15,
    handler: async (ctx, parsed) => {
      return createCheckoutSessionForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
