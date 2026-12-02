"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getConversationsSchema } from "../schemas/conversation.schema";
import { getConversationsForSession } from "../services/conversation.server.service";

export async function getConversationsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: getConversationsSchema,
    input: input ?? {},
    handler: async (ctx, parsed) => {
      return getConversationsForSession(ctx, parsed);
    },
  });
}
