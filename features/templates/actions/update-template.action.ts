"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateTemplateSchema } from "../schemas/template.schema";
import { updateTemplateForSession } from "../services/template.server.service";

export async function updateTemplateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.edit",
    schema: updateTemplateSchema,
    input,
    rateLimitKey: "templates:update",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return updateTemplateForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
  }
  return res;
}
