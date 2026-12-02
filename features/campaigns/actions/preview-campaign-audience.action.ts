"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { previewCampaignAudienceSchema } from "../schemas/campaign.schema";
import { previewCampaignAudienceForSession } from "../services/campaign.server.service";

export async function previewCampaignAudienceAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: previewCampaignAudienceSchema,
    input,
    handler: async (ctx, parsed) => {
      return previewCampaignAudienceForSession(ctx, parsed);
    },
  });
}
