"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createTemplateSchema } from "../schemas/template.schema";
import { createTemplateForSession } from "../services/template.server.service";

export async function createTemplateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "templates.create",
    schema: createTemplateSchema,
    input,
    rateLimitKey: "templates:create",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return createTemplateForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/templates");
  }
  return res;
}
