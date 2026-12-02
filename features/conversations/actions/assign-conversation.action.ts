"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { assignConversationSchema } from "../schemas/conversation.schema";
import { assignConversationForSession } from "../services/conversation.server.service";

export async function assignConversationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.assign",
    schema: assignConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      return assignConversationForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
