"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getTemplatesQuerySchema } from "../schemas/template.schema";
import { getTemplatesForSession } from "../services/template.server.service";

export async function getTemplatesAction(input?: unknown) {
  return runAuthenticatedAction({
    permission: "templates.view",
    schema: getTemplatesQuerySchema,
    input: input ?? {},
    handler: async (ctx, parsed) => {
      return getTemplatesForSession(ctx, parsed);
    },
  });
}
