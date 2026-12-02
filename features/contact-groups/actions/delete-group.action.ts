"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { deleteGroupSchema } from "../schemas/group.schema";
import { deleteGroupForSession } from "../services/group.server.service";

export async function deleteContactGroupAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "groups.delete",
    schema: deleteGroupSchema,
    input,
    handler: async (ctx, parsed) => {
      return deleteGroupForSession(ctx, parsed.groupId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/groups");
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

