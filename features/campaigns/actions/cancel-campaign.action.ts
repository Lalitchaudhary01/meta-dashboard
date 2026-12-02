"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { cancelCampaignForSession } from "../services/campaign.server.service";

export async function cancelCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.pause",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:cancel",
    maxRequestsPerMinute: 40,
    handler: async (ctx, parsed) => {
      return cancelCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success && typeof input === "object" && input && "campaignId" in input) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${String((input as { campaignId: string }).campaignId)}`);
  }
  return res;
}
