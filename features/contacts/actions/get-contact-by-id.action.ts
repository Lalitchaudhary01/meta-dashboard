"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getContactByIdSchema } from "../schemas/contact.schema";
import { getContactByIdForSession } from "../services/contact.server.service";

export async function getContactByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.view",
    schema: getContactByIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getContactByIdForSession(ctx, parsed.id);
    },
  });
}

