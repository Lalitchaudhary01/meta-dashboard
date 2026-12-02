"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { validateWhatsAppAccountSchema } from "../schemas/whatsapp-account.schema";
import { validateWhatsAppAccountForSession } from "../services/whatsapp-account.server.service";

export async function validateWhatsAppAccountAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: validateWhatsAppAccountSchema,
    input,
    rateLimitKey: "whatsapp:validate",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return validateWhatsAppAccountForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/channels/whatsapp");
  }
  return res;
}
