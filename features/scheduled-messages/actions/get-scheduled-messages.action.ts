"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getScheduledMessagesQuerySchema } from "../schemas/scheduled.schema";
import { getScheduledMessagesForSession } from "../services/scheduled.server.service";

export async function getScheduledMessagesAction(input?: unknown) {
  return runAuthenticatedAction({
    permission: "scheduled.view",
    schema: getScheduledMessagesQuerySchema,
    input: input ?? {},
    handler: async (ctx, parsed) => {
      return getScheduledMessagesForSession(ctx, parsed);
    },
  });
}
