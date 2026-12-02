"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getCampaignsQuerySchema } from "../schemas/campaign.schema";
import { getCampaignsForSession } from "../services/campaign.server.service";

export async function getCampaignsAction(input?: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: getCampaignsQuerySchema,
    input: input ?? {},
    handler: async (ctx, parsed) => {
      return getCampaignsForSession(ctx, parsed);
    },
  });
}
