"use server";

import { z } from "zod";
import { runAuthenticatedAction } from "@/lib/auth";
import { getPlansForSession } from "../services/billing.server.service";

export async function getPlansAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "billing.view",
    schema: z.object({}).optional(),
    input,
    rateLimitKey: "billing:plans",
    maxRequestsPerMinute: 120,
    handler: async () => {
      return getPlansForSession();
    },
  });
}
