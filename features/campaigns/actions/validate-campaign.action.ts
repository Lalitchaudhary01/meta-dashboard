"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { validateCampaignInputSchema } from "../schemas/campaign.schema";
import { validateCampaignForSession } from "../services/campaign.server.service";

export async function validateCampaignAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: validateCampaignInputSchema,
    input,
    handler: async (ctx, parsed) => {
      return validateCampaignForSession(ctx, parsed);
    },
  });
}
