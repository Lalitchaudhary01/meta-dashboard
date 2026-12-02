"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { openOrCreateConversationSchema } from "../schemas/conversation.schema";
import { openOrCreateConversationForSession } from "../services/conversation.server.service";

export async function openOrCreateConversationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: openOrCreateConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      return openOrCreateConversationForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
