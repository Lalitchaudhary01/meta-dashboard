"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { importContactsInputSchema } from "../schemas/contact.schema";
import { importContactsForSession } from "../services/contact.server.service";

export async function importContactsAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "contacts.import",
    schema: importContactsInputSchema,
    input,
    rateLimitKey: "contacts:import",
    maxRequestsPerMinute: 10,
    handler: async (ctx, parsed) => {
      return importContactsForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/contacts");
  }
  return res;
}

