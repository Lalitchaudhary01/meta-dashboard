"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { bulkDeleteContactsSchema } from "../schemas/contact.schema";
import { bulkDeleteContactsForSession } from "../services/contact.server.service";

export async function bulkDeleteContactsAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "contacts.delete",
    schema: bulkDeleteContactsSchema,
    input,
    handler: async (ctx, parsed) => {
      return bulkDeleteContactsForSession(ctx, parsed.contactIds);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/contacts");
    revalidatePath("/dashboard/groups");
  }
  return res;
}

