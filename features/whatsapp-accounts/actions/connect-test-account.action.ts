"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { connectConfiguredTestAccountForSession } from "../services/whatsapp-account.server.service";

const emptyInputSchema = z.object({}).optional();

export async function connectTestWhatsAppAccountAction() {
  const res = await runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: emptyInputSchema,
    input: {},
    handler: async (ctx) => {
      return connectConfiguredTestAccountForSession(ctx);
    },
  });

  if (res.success) {
    revalidatePath("/dashboard/channels/whatsapp");
    revalidatePath("/dashboard");
  }

  return res;
}
