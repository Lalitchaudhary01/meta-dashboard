"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { createCampaignInDb } from "../services/campaign.server.service";
import { campaignDetailsSchema } from "../schemas/campaign.schema";

const createCampaignInputSchema = campaignDetailsSchema.extend({
  templateId: z.string().uuid(),
  selectedContactIds: z.array(z.string().uuid()).default([]),
  selectedGroupIds: z.array(z.string().uuid()).default([]),
  variableMappings: z.record(z.string(), z.string()).default({}),
  mode: z.enum(["now", "later", "draft"]).default("draft"),
  scheduledAt: z.string().optional(),
  timezone: z.string().min(1).default("America/Los_Angeles"),
});

const campaignStatusUpdateSchema = z.object({
  campaignId: z.string().uuid(),
  status: z.enum(["QUEUED", "RUNNING", "CANCELLED"]),
});

export async function createCampaignAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.create",
    schema: createCampaignInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const catMap = {
        Promotional: "PROMOTIONAL",
        Utility: "UTILITY",
        Onboarding: "ONBOARDING",
        Retention: "RETENTION",
      } as const;

      const campaign = await createCampaignInDb({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        name: parsed.name,
        description: parsed.description,
        category: catMap[parsed.category],
        internalNotes: parsed.internalNotes,
        templateId: parsed.templateId,
        selectedContactIds: parsed.selectedContactIds,
        selectedGroupIds: parsed.selectedGroupIds,
        variableMappings: parsed.variableMappings,
        mode: parsed.mode,
        scheduledAt: parsed.scheduledAt,
        timezone: parsed.timezone,
      });

      await recordActivityLog(ctx, {
        module: "Campaigns",
        action: "CREATED",
        entityType: "Campaign",
        entityId: campaign.id,
        affectedResource: campaign.name,
        description: `Created campaign "${campaign.name}" (${campaign.status})`,
      });

      revalidatePath("/dashboard/campaigns");
      return { id: campaign.id };
    },
  });
}

export async function updateCampaignStatusAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "campaigns.send",
    schema: campaignStatusUpdateSchema,
    input,
    handler: async (ctx, parsed) => {
      const campaign = await prisma.campaign.findFirst({
        where: { id: parsed.campaignId, organizationId: ctx.organizationId },
        select: { id: true, name: true },
      });
      if (!campaign) throw new Error("Campaign not found.");

      await prisma.$transaction([
        prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            status: parsed.status,
            startedAt: parsed.status === "RUNNING" ? new Date() : undefined,
          },
        }),
        prisma.campaignEvent.create({
          data: {
            campaignId: campaign.id,
            title: `Campaign marked ${parsed.status}`,
            description: `Triggered by ${ctx.userName}`,
          },
        }),
      ]);

      if (parsed.status === "QUEUED" || parsed.status === "RUNNING") {
        await enqueueIdempotentJob(
          QUEUE_NAMES.CAMPAIGNS,
          "process-campaign",
          { campaignId: campaign.id, organizationId: ctx.organizationId },
          `campaign:${campaign.id}:${parsed.status}`
        );
      }

      await recordActivityLog(ctx, {
        module: "Campaigns",
        action: "UPDATED",
        entityType: "Campaign",
        entityId: campaign.id,
        affectedResource: campaign.name,
        description: `Updated campaign "${campaign.name}" status to ${parsed.status}`,
      });

      revalidatePath("/dashboard/campaigns");
      revalidatePath(`/dashboard/campaigns/${campaign.id}`);
      return { status: parsed.status };
    },
  });
}

