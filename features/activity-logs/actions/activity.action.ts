"use server";

import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { loadAuditLogsForOrg } from "@/server/services/workspace-query.service";

export async function listActivityLogsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "activity.view",
    schema: z.object({}).optional(),
    input,
    handler: async (ctx) => {
      return loadAuditLogsForOrg(ctx.organizationId);
    },
  });
}

