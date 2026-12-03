"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { scheduledIdSchema } from "../schemas/scheduled.schema";
import { duplicateScheduledMessageForSession } from "../services/scheduled.server.service";

export async function duplicateScheduledMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: scheduledIdSchema,
    input,
    rateLimitKey: "scheduled:duplicate",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return duplicateScheduledMessageForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/scheduled");
  }
  return res;
}
