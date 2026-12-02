"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createGroupInputSchema } from "../schemas/group.schema";
import { createGroupForSession } from "../services/group.server.service";

export async function createContactGroupAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "groups.create",
    schema: createGroupInputSchema,
    input,
    handler: async (ctx, parsed) => {
      return createGroupForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/groups");
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

