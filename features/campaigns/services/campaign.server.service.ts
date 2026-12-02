import { CampaignAudienceType, CampaignCategory } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { filterEligibleMarketingRecipients } from "@/features/contacts/services/consent.helpers";

export async function createCampaignInDb(params: {
  organizationId: string;
  userId: string;
  name: string;
  description: string;
  category: CampaignCategory;
  internalNotes: string;
  templateId: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  variableMappings: Record<string, string>;
  mode: "now" | "later" | "draft";
  scheduledAt?: string;
  timezone: string;
}) {
  const template = await prisma.messageTemplate.findFirst({
    where: {
      id: params.templateId,
      organizationId: params.organizationId,
    },
    select: { id: true, whatsappAccountId: true, status: true },
  });

  if (!template) {
    throw new Error("Selected template was not found in this organization.");
  }

  const groupMembers =
    params.selectedGroupIds.length > 0
      ? await prisma.contactGroupMember.findMany({
          where: {
            groupId: { in: params.selectedGroupIds },
            group: { organizationId: params.organizationId },
          },
          select: { contactId: true },
        })
      : [];

  const candidateIds = Array.from(
    new Set([
      ...params.selectedContactIds,
      ...groupMembers.map((gm) => gm.contactId),
    ])
  );

  const rawContacts =
    candidateIds.length > 0
      ? await prisma.contact.findMany({
          where: {
            organizationId: params.organizationId,
            id: { in: candidateIds },
            deletedAt: null,
          },
          include: {
            consents: {
              where: { channel: "WHATSAPP" },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        })
      : [];

  const shaped = rawContacts.map((c) => {
    const latestConsent = c.consents[0]?.status;
    const optInStatus: "opted_in" | "pending" | "opted_out" =
      latestConsent === "OPTED_IN"
        ? "opted_in"
        : latestConsent === "OPTED_OUT"
          ? "opted_out"
          : "pending";
    return {
      id: c.id,
      normalizedPhoneNumber: c.normalizedPhoneNumber,
      optInStatus,
    };
  });

  const selection = filterEligibleMarketingRecipients(shaped);

  const audienceType: CampaignAudienceType =
    params.selectedGroupIds.length > 0 && params.selectedContactIds.length > 0
      ? "COMBINED"
      : params.selectedGroupIds.length > 0
        ? "GROUPS"
        : "CONTACTS";

  const status =
    params.mode === "later"
      ? "SCHEDULED"
      : params.mode === "now"
        ? "QUEUED"
        : "DRAFT";

  const campaign = await prisma.$transaction(async (tx) => {
    const created = await tx.campaign.create({
      data: {
        organizationId: params.organizationId,
        whatsappAccountId: template.whatsappAccountId,
        name: params.name.trim(),
        description: params.description.trim(),
        internalNotes: params.internalNotes.trim() || null,
        category: params.category,
        templateId: template.id,
        status,
        audienceType,
        selectedGroupIds: params.selectedGroupIds,
        timezone: params.timezone,
        scheduledAt:
          params.mode === "later" && params.scheduledAt
            ? new Date(params.scheduledAt)
            : null,
        createdById: params.userId,
      },
    });

    if (selection.eligible.length > 0) {
      await tx.campaignRecipient.createMany({
        data: selection.eligible.map((rec) => ({
          campaignId: created.id,
          contactId: rec.id,
          phoneNumber: rec.normalizedPhoneNumber,
          status: "QUEUED",
        })),
        skipDuplicates: true,
      });
    }

    const mappingEntries = Object.entries(params.variableMappings);
    if (mappingEntries.length > 0) {
      await tx.campaignVariableMapping.createMany({
        data: mappingEntries.map(([variableKey, sourceField]) => ({
          campaignId: created.id,
          variableKey,
          sourceField,
        })),
      });
    }

    await tx.campaignAnalytics.create({
      data: {
        campaignId: created.id,
        totalTargeted: selection.eligible.length,
      },
    });

    await tx.campaignEvent.create({
      data: {
        campaignId: created.id,
        title: `Campaign ${status.toLowerCase()}`,
        description: `${selection.eligible.length} opted-in recipient(s) selected (${selection.excludedOptOutCount + selection.excludedPendingCount} excluded due to missing marketing consent).`,
      },
    });

    return created;
  });

  if (params.mode === "now") {
    await enqueueIdempotentJob(
      QUEUE_NAMES.CAMPAIGNS,
      "process-campaign",
      { campaignId: campaign.id, organizationId: params.organizationId },
      `campaign:${campaign.id}`
    );
  }

  return campaign;
}

