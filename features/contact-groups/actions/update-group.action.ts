"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateGroupInputSchema } from "../schemas/group.schema";
import { updateGroupForSession } from "../services/group.server.service";

export async function updateContactGroupAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "groups.edit",
    schema: updateGroupInputSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateGroupForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/groups");
    revalidatePath(`/dashboard/groups/${(input as { id?: string })?.id ?? ""}`);
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

