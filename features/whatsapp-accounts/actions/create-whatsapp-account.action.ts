"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createWhatsAppAccountSchema } from "../schemas/whatsapp-account.schema";
import { createWhatsAppAccountForSession } from "../services/whatsapp-account.server.service";

export async function createWhatsAppAccountAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: createWhatsAppAccountSchema,
    input,
    handler: async (ctx, parsed) => {
      return createWhatsAppAccountForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/channels/whatsapp");
  }
  return res;
}
