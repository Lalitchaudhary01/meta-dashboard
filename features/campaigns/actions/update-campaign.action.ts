"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { updateCampaignInputSchema } from "../schemas/campaign.schema";
import { updateCampaignForSession } from "../services/campaign.server.service";

export async function updateCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.edit",
    schema: updateCampaignInputSchema,
    input,
    rateLimitKey: "campaigns:update",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return updateCampaignForSession(ctx, parsed);
    },
  });
  if (res.success && res.data) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${res.data.campaign.id}`);
  }
  return res;
}
