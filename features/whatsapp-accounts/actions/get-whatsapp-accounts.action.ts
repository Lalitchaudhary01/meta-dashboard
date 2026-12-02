"use server";

import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { getWhatsAppAccountsForSession } from "../services/whatsapp-account.server.service";

export async function getWhatsAppAccountsAction() {
  return runAuthenticatedAction({
    permission: "whatsapp.view",
    schema: z.object({}).optional().default({}),
    input: {},
    handler: async (ctx) => {
      return getWhatsAppAccountsForSession(ctx);
    },
  });
}
