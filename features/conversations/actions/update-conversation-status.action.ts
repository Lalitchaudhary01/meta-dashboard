"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateConversationStatusSchema } from "../schemas/conversation.schema";
import { updateConversationStatusForSession } from "../services/conversation.server.service";

export async function updateConversationStatusAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.close",
    schema: updateConversationStatusSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateConversationStatusForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
