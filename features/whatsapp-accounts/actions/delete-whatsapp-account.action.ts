"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { deleteWhatsAppAccountSchema } from "../schemas/whatsapp-account.schema";
import { deleteWhatsAppAccountForSession } from "../services/whatsapp-account.server.service";

export async function deleteWhatsAppAccountAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: deleteWhatsAppAccountSchema,
    input,
    handler: async (ctx, parsed) => {
      return deleteWhatsAppAccountForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/channels/whatsapp");
  }
  return res;
}
