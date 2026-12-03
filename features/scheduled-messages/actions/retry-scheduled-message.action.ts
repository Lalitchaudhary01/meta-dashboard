"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { scheduledIdSchema } from "../schemas/scheduled.schema";
import { retryScheduledMessageForSession } from "../services/scheduled.server.service";

export async function retryScheduledMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: scheduledIdSchema,
    input,
    rateLimitKey: "scheduled:retry",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return retryScheduledMessageForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/scheduled");
  }
  return res;
}
