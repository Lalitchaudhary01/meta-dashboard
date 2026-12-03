"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { scheduledIdSchema } from "../schemas/scheduled.schema";
import { cancelScheduledMessageForSession } from "../services/scheduled.server.service";

export async function cancelScheduledMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: scheduledIdSchema,
    input,
    rateLimitKey: "scheduled:cancel",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return cancelScheduledMessageForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/scheduled");
  }
  return res;
}
