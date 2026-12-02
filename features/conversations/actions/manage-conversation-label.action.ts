"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { manageConversationLabelSchema } from "../schemas/conversation.schema";
import { manageConversationLabelForSession } from "../services/conversation.server.service";

export async function manageConversationLabelAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.notes.manage",
    schema: manageConversationLabelSchema,
    input,
    handler: async (ctx, parsed) => {
      return manageConversationLabelForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
