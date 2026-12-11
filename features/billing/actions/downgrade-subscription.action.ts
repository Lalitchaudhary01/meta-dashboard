"use server";

import { revalidatePath } from "next/cache";
import { runAuthenticatedAction } from "@/lib/auth";
import { changePlanSchema } from "../schemas/billing.schema";
import { downgradeSubscriptionForSession } from "../services/billing.server.service";

export async function downgradeSubscriptionAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: changePlanSchema,
    input,
    rateLimitKey: "billing:downgrade",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return downgradeSubscriptionForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
