"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { pauseCampaignForSession } from "../services/campaign.server.service";

export async function pauseCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.pause",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:pause",
    maxRequestsPerMinute: 40,
    handler: async (ctx, parsed) => {
      return pauseCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success && typeof input === "object" && input && "campaignId" in input) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${String((input as { campaignId: string }).campaignId)}`);
  }
  return res;
}
