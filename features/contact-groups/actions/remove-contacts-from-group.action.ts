"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { removeContactsFromGroupSchema } from "../schemas/group.schema";
import { removeContactsFromGroupForSession } from "../services/group.server.service";

export async function removeContactsFromGroupAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "groups.edit",
    schema: removeContactsFromGroupSchema,
    input,
    handler: async (ctx, parsed) => {
      return removeContactsFromGroupForSession(
        ctx,
        parsed.groupId,
        parsed.contactIds
      );
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/groups");
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

export async function removeContactFromGroupAction(input: unknown) {
  const singleSchema = z.object({
    groupId: z.string().uuid(),
    contactId: z.string().uuid(),
  });
  return runAuthenticatedAction({
    permission: "groups.edit",
    schema: singleSchema,
    input,
    handler: async (ctx, parsed) => {
      const res = await removeContactsFromGroupForSession(ctx, parsed.groupId, [
        parsed.contactId,
      ]);
      revalidatePath("/dashboard/groups");
      revalidatePath(`/dashboard/groups/${parsed.groupId}`);
      revalidatePath("/dashboard/contacts");
      return { removed: res.removed > 0 };
    },
  });
}

