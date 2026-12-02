"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { startCampaignForSession } from "../services/campaign.server.service";

export async function startCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.send",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:start",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return startCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success && typeof input === "object" && input && "campaignId" in input) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${String((input as { campaignId: string }).campaignId)}`);
  }
  return res;
}
