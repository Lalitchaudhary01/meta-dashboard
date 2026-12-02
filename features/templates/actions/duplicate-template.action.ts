"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { templateIdSchema } from "../schemas/template.schema";
import { duplicateTemplateForSession } from "../services/template.server.service";

export async function duplicateTemplateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.create",
    schema: templateIdSchema,
    input,
    rateLimitKey: "templates:duplicate",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return duplicateTemplateForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
  }
  return res;
}
