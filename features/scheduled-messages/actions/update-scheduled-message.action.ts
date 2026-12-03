"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateScheduledMessageInputSchema } from "../schemas/scheduled.schema";
import { updateScheduledMessageForSession } from "../services/scheduled.server.service";

export async function updateScheduledMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: updateScheduledMessageInputSchema,
    input,
    rateLimitKey: "scheduled:update",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return updateScheduledMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/scheduled");
  }
  return res;
}
