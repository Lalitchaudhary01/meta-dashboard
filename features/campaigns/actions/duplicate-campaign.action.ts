"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { campaignIdSchema } from "../schemas/campaign.schema";
import { duplicateCampaignForSession } from "../services/campaign.server.service";

export async function duplicateCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.create",
    schema: campaignIdSchema,
    input,
    rateLimitKey: "campaigns:duplicate",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return duplicateCampaignForSession(ctx, parsed.campaignId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/campaigns");
  }
  return res;
}
