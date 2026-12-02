"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getWhatsAppAccountByIdSchema } from "../schemas/whatsapp-account.schema";
import { getWhatsAppAccountByIdForSession } from "../services/whatsapp-account.server.service";

export async function getWhatsAppAccountByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "whatsapp.view",
    schema: getWhatsAppAccountByIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getWhatsAppAccountByIdForSession(ctx, parsed.id);
    },
  });
}
