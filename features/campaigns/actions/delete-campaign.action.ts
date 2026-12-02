"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { deleteCampaignForSession } from "../services/campaign.server.service";

export async function deleteCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.delete",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:delete",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return deleteCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/campaigns");
  }
  return res;
}
