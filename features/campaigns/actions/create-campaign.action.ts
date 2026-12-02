"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { createCampaignInputSchema } from "../schemas/campaign.schema";
import { createCampaignForSession } from "../services/campaign.server.service";

export async function createCampaignAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "campaigns.create",
    schema: createCampaignInputSchema,
    input,
    rateLimitKey: "campaigns:create",
    maxRequestsPerMinute: 40,
    handler: async (ctx, parsed) => {
      return createCampaignForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/campaigns");
  }
  return res;
}
