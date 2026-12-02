"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { templateIdSchema } from "../schemas/template.schema";
import { getTemplateByIdForSession } from "../services/template.server.service";

export async function getTemplateByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "templates.view",
    schema: templateIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getTemplateByIdForSession(ctx, parsed.id);
    },
  });
}
