"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { submitTemplateSchema } from "../schemas/template.schema";
import { submitTemplateForSession } from "../services/template.server.service";

export async function submitTemplateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.approval.manage",
    schema: submitTemplateSchema,
    input,
    rateLimitKey: "templates:submit",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return submitTemplateForSession(
        ctx,
        parsed.id,
        parsed.whatsappAccountId
      );
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
