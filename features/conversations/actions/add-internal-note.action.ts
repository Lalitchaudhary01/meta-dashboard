"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { addInternalNoteSchema } from "../schemas/conversation.schema";
import { addInternalNoteForSession } from "../services/conversation.server.service";

export async function addInternalNoteAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.notes.manage",
    schema: addInternalNoteSchema,
    input,
    handler: async (ctx, parsed) => {
      return addInternalNoteForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
