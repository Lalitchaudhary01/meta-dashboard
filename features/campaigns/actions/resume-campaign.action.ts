"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { resumeCampaignForSession } from "../services/campaign.server.service";

export async function resumeCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.pause",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:resume",
    maxRequestsPerMinute: 40,
    handler: async (ctx, parsed) => {
      return resumeCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success && typeof input === "object" && input && "campaignId" in input) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${String((input as { campaignId: string }).campaignId)}`);
  }
  return res;
}
