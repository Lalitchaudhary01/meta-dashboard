"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateWhatsAppAccountSchema } from "../schemas/whatsapp-account.schema";
import { updateWhatsAppAccountForSession } from "../services/whatsapp-account.server.service";

export async function updateWhatsAppAccountAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: updateWhatsAppAccountSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateWhatsAppAccountForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/channels/whatsapp");
  }
  return res;
}
