"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { syncTemplateStatusSchema } from "../schemas/template.schema";
import { syncTemplateStatusForSession } from "../services/template.server.service";

export async function syncTemplateStatusAction(input?: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.approval.manage",
    schema: syncTemplateStatusSchema,
    input: input ?? {},
    rateLimitKey: "templates:sync",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      return syncTemplateStatusForSession(ctx, {
        templateId: parsed.templateId,
        whatsappAccountId: parsed.whatsappAccountId,
      });
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
