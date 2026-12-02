"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getMessageHistorySchema } from "../schemas/messaging.schema";
import { getMessageHistoryForSession } from "../services/message.server.service";

export async function getMessageHistoryAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: getMessageHistorySchema,
    input,
    handler: async (ctx, parsed) => {
      return getMessageHistoryForSession(ctx, parsed);
    },
  });
}
