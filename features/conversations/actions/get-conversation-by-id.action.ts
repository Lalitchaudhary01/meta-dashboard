"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getConversationByIdSchema } from "../schemas/conversation.schema";
import { getConversationByIdForSession } from "../services/conversation.server.service";

export async function getConversationByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: getConversationByIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getConversationByIdForSession(ctx, parsed.conversationId);
    },
  });
}
