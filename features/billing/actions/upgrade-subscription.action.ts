"use server";

import { revalidatePath } from "next/cache";
import { runAuthenticatedAction } from "@/lib/auth";
import { changePlanSchema } from "../schemas/billing.schema";
import { upgradeSubscriptionForSession } from "../services/billing.server.service";

export async function upgradeSubscriptionAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: changePlanSchema,
    input,
    rateLimitKey: "billing:upgrade",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return upgradeSubscriptionForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
