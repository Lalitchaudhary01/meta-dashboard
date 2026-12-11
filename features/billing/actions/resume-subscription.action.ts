"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { resumeSubscriptionForSession } from "../services/billing.server.service";

export async function resumeSubscriptionAction(input: unknown = {}) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:resume",
    maxRequestsPerMinute: 15,
    handler: async (ctx) => {
      return resumeSubscriptionForSession(ctx);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
