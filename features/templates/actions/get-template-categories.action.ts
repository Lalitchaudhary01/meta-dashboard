"use server";

import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { getTemplateCategoriesForSession } from "../services/template.server.service";

export async function getTemplateCategoriesAction() {
  return runAuthenticatedAction({
    permission: "templates.view",
    schema: z.object({}).optional(),
    input: {},
    handler: async (ctx) => {
      return getTemplateCategoriesForSession(ctx);
    },
  });
}
