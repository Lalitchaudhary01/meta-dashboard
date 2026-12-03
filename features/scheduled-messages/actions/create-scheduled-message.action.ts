"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createScheduledMessageInputSchema } from "../schemas/scheduled.schema";
import { createScheduledMessageForSession } from "../services/scheduled.server.service";

export async function createScheduledMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: createScheduledMessageInputSchema,
    input,
    rateLimitKey: "scheduled:create",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return createScheduledMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/scheduled");
  }
  return res;
}
