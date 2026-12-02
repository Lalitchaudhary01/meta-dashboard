"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { addContactsToGroupSchema } from "../schemas/group.schema";
import { addContactsToGroupForSession } from "../services/group.server.service";

export async function addContactsToGroupAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "groups.edit",
    schema: addContactsToGroupSchema,
    input,
    handler: async (ctx, parsed) => {
      return addContactsToGroupForSession(ctx, parsed.groupId, parsed.contactIds);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/groups");
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

