"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { markConversationReadSchema } from "../schemas/conversation.schema";
import { markConversationReadForSession } from "../services/conversation.server.service";

export async function markConversationReadAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: markConversationReadSchema,
    input,
    handler: async (ctx, parsed) => {
      return markConversationReadForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
