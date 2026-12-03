"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { scheduledIdSchema } from "../schemas/scheduled.schema";
import { getScheduledMessageByIdForSession } from "../services/scheduled.server.service";

export async function getScheduledMessageByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "scheduled.view",
    schema: scheduledIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getScheduledMessageByIdForSession(ctx, parsed.id);
    },
  });
}
