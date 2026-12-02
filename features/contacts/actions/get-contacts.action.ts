"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getContactsQuerySchema } from "../schemas/contact.schema";
import { getContactsForSession } from "../services/contact.server.service";

export async function getContactsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.view",
    schema: getContactsQuerySchema,
    input,
    handler: async (ctx, parsed) => {
      return getContactsForSession(ctx, parsed);
    },
  });
}

