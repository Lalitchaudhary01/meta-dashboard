"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { deleteContactSchema } from "../schemas/contact.schema";
import { deleteSingleContactForSession } from "../services/contact.server.service";

export async function deleteContactAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "contacts.delete",
    schema: deleteContactSchema,
    input,
    handler: async (ctx, parsed) => {
      return deleteSingleContactForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/contacts");
    revalidatePath("/dashboard/groups");
  }
  return res;
}

