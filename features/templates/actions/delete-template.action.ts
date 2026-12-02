"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { templateIdSchema } from "../schemas/template.schema";
import { deleteTemplateForSession } from "../services/template.server.service";

export async function deleteTemplateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.delete",
    schema: templateIdSchema,
    input,
    rateLimitKey: "templates:delete",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return deleteTemplateForSession(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
  }
  return res;
}
