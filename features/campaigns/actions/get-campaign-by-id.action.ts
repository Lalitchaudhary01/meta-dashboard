"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { getCampaignByIdForSession } from "../services/campaign.server.service";

export async function getCampaignByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: campaignIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getCampaignByIdForSession(ctx, parsed.campaignId);
    },
  });
}
