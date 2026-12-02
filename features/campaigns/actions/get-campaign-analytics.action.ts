"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { getCampaignAnalyticsForSession } from "../services/campaign.server.service";

export async function getCampaignAnalyticsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: campaignIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getCampaignAnalyticsForSession(ctx, parsed.campaignId);
    },
  });
}
