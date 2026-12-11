"use server";

import { revalidatePath } from "next/cache";
import { runAuthenticatedAction } from "@/lib/auth";
import { billingInfoSchema } from "../schemas/billing.schema";
import { updateBillingProfileForSession } from "../services/billing.server.service";

export async function updateBillingProfileAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: billingInfoSchema,
    input,
    rateLimitKey: "billing:profile:update",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return updateBillingProfileForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
