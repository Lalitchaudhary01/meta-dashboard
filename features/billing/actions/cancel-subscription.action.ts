"use server";

import { revalidatePath } from "next/cache";
import { runAuthenticatedAction } from "@/lib/auth";
import { cancelSubscriptionSchema } from "../schemas/billing.schema";
import { cancelSubscriptionForSession } from "../services/billing.server.service";

export async function cancelSubscriptionAction(input: unknown = {}) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: cancelSubscriptionSchema,
    input,
    rateLimitKey: "billing:cancel",
    maxRequestsPerMinute: 10,
    handler: async (ctx, parsed) => {
      return cancelSubscriptionForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
