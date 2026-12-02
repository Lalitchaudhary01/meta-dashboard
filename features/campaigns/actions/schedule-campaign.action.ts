"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { scheduleCampaignInputSchema } from "../schemas/campaign.schema";
import { scheduleCampaignForSession } from "../services/campaign.server.service";

export async function scheduleCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.send",
    schema: scheduleCampaignInputSchema,
    input,
    rateLimitKey: "campaigns:schedule",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return scheduleCampaignForSession(ctx, parsed);
    },
  });
  if (res.success && typeof input === "object" && input && "campaignId" in input) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath(`/dashboard/campaigns/${String((input as { campaignId: string }).campaignId)}`);
  }
  return res;
}
