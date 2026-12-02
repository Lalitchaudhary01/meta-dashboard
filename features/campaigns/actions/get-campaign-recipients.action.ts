"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { getCampaignRecipientsQuerySchema } from "../schemas/campaign.schema";
import { getCampaignRecipientsForSession } from "../services/campaign.server.service";

export async function getCampaignRecipientsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.view",
    schema: getCampaignRecipientsQuerySchema,
    input,
    handler: async (ctx, parsed) => {
      return getCampaignRecipientsForSession(ctx, parsed);
    },
  });
}
