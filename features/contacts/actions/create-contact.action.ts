"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createContactInputSchema } from "../schemas/contact.schema";
import { createContactForSession } from "../services/contact.server.service";

export async function createContactAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "contacts.create",
    schema: createContactInputSchema,
    input,
    handler: async (ctx, parsed) => {
      return createContactForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

