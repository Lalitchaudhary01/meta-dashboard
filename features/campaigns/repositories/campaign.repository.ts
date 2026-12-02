import {
  CampaignAudienceType,
  CampaignCategory,
  CampaignRecipientStatus,
  CampaignStatus,
  LeadStatus,
  Prisma,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type {
  GetCampaignRecipientsQueryInput,
  GetCampaignsQueryInput,
} from "../schemas/campaign.schema";
import type { AudienceCandidateContact } from "../services/campaign.helpers";
import type { CampaignAudienceFilters } from "../types/campaign.types";

const campaignDetailInclude = {
  whatsappAccount: {
    select: {
      id: true,
      businessName: true,
      phoneNumbers: {
        orderBy: { createdAt: "asc" as const },
        take: 1,
        select: { displayPhoneNumber: true },
      },
    },
  },
  template: {
    select: {
      id: true,
      name: true,
      status: true,
      language: true,
      whatsappAccountId: true,
      variables: { select: { key: true, sampleValue: true } },
    },
  },
  variableMappings: true,
  analytics: true,
  events: { orderBy: { createdAt: "desc" as const }, take: 25 },
  recipients: {
    take: 50,
    orderBy: { createdAt: "asc" as const },
    include: { contact: { select: { fullName: true } } },
  },
} satisfies Prisma.CampaignInclude;

export type CampaignFullRow = Prisma.CampaignGetPayload<{
  include: typeof campaignDetailInclude;
}>;

export async function listCampaignsPaginated(
  organizationId: string,
  filters: GetCampaignsQueryInput
) {
  const where: Prisma.CampaignWhereInput = { organizationId };

  if (filters.status !== "ALL") {
    where.status = filters.status as CampaignStatus;
  }
  if (filters.category !== "ALL") {
    where.category = filters.category as CampaignCategory;
  }
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
      { audienceSummary: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const skip = (filters.page - 1) * filters.pageSize;
  const orderBy: Prisma.CampaignOrderByWithRelationInput =
    filters.sortBy === "name"
      ? { name: filters.sortDir }
      : filters.sortBy === "status"
        ? { status: filters.sortDir }
        : filters.sortBy === "scheduledAt"
          ? { scheduledAt: filters.sortDir }
          : { createdAt: filters.sortDir };

  const [rows, totalCount, groupedStatuses] = await Promise.all([
    prisma.campaign.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy,
      include: campaignDetailInclude,
    }),
    prisma.campaign.count({ where }),
    prisma.campaign.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
  ]);

  const counts = new Map<CampaignStatus, number>();
  let total = 0;
  for (const row of groupedStatuses) {
    counts.set(row.status, row._count._all);
    total += row._count._all;
  }

  return {
    rows,
    totalCount,
    kpis: {
      total,
      active:
        (counts.get("QUEUED") ?? 0) +
        (counts.get("PROCESSING") ?? 0) +
        (counts.get("RUNNING") ?? 0) +
        (counts.get("PAUSED") ?? 0),
      scheduled: counts.get("SCHEDULED") ?? 0,
      completed:
        (counts.get("COMPLETED") ?? 0) + (counts.get("PARTIALLY_FAILED") ?? 0),
      failed: counts.get("FAILED") ?? 0,
    },
  };
}

export async function findCampaignByIdForOrg(
  organizationId: string,
  campaignId: string
): Promise<CampaignFullRow | null> {
  return prisma.campaign.findFirst({
    where: { id: campaignId, organizationId },
    include: campaignDetailInclude,
  });
}

export async function findAudienceCandidateContacts(params: {
  organizationId: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  audienceFilters?: CampaignAudienceFilters;
}): Promise<AudienceCandidateContact[]> {
  const groupMemberIds =
    params.selectedGroupIds.length > 0
      ? await prisma.contactGroupMember
          .findMany({
            where: {
              groupId: { in: params.selectedGroupIds },
              group: { organizationId: params.organizationId },
            },
            select: { contactId: true },
          })
          .then((rows) => rows.map((r) => r.contactId))
      : [];

  const combinedIds = Array.from(
    new Set([...params.selectedContactIds, ...groupMemberIds])
  );

  const hasAttributeFilters = Boolean(
    (params.audienceFilters?.tags && params.audienceFilters.tags.length > 0) ||
      params.audienceFilters?.leadStatus ||
      params.audienceFilters?.country
  );

  if (combinedIds.length === 0 && !hasAttributeFilters) {
    return [];
  }

  const where: Prisma.ContactWhereInput = {
    organizationId: params.organizationId,
    deletedAt: null,
  };

  if (combinedIds.length > 0) {
    where.id = { in: combinedIds };
  }

  if (params.audienceFilters?.country) {
    where.country = {
      contains: params.audienceFilters.country,
      mode: "insensitive",
    };
  }

  if (params.audienceFilters?.leadStatus) {
    const up = params.audienceFilters.leadStatus.toUpperCase();
    if (
      up === "NEW" ||
      up === "CONTACTED" ||
      up === "QUALIFIED" ||
      up === "CUSTOMER" ||
      up === "LOST"
    ) {
      where.status = up as LeadStatus;
    }
  }

  if (params.audienceFilters?.tags && params.audienceFilters.tags.length > 0) {
    where.tagAssignments = {
      some: {
        tag: {
          name: { in: params.audienceFilters.tags },
        },
      },
    };
  }

  const contacts = await prisma.contact.findMany({
    where,
    include: {
      tagAssignments: { include: { tag: { select: { name: true } } } },
      consents: {
        where: { channel: "WHATSAPP" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  return contacts.map((c) => {
    const latestConsent = c.consents[0]?.status;
    const optInStatus: "opted_in" | "pending" | "opted_out" =
      latestConsent === "OPTED_IN"
        ? "opted_in"
        : latestConsent === "OPTED_OUT"
          ? "opted_out"
          : "pending";
    return {
      id: c.id,
      fullName: c.fullName,
      firstName: c.firstName,
      countryCode: c.countryCode,
      phoneNumber: c.phoneNumber,
      normalizedPhoneNumber: c.normalizedPhoneNumber,
      email: c.email,
      company: c.company,
      country: c.country,
      city: c.city,
      leadStatus: c.status,
      tags: c.tagAssignments.map((ta) => ta.tag.name),
      optInStatus,
    };
  });
}

export async function listGroupNamesByIds(
  organizationId: string,
  groupIds: string[]
): Promise<string[]> {
  if (groupIds.length === 0) return [];
  const rows = await prisma.contactGroup.findMany({
    where: { organizationId, id: { in: groupIds } },
    select: { name: true },
  });
  return rows.map((r) => r.name);
}

export async function createCampaignRecord(params: {
  organizationId: string;
  createdById: string;
  whatsappAccountId: string | null;
  templateId: string;
  name: string;
  description: string;
  internalNotes: string | null;
  category: CampaignCategory;
  audienceType: CampaignAudienceType;
  audienceSummary: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  audienceFilters: CampaignAudienceFilters;
  timezone: string;
  scheduledAt: Date | null;
  status: CampaignStatus;
  variableMappings: Array<{
    variableKey: string;
    sourceField: string;
    defaultValue?: string | null;
  }>;
  recipientSnapshots: Array<{
    contactId: string;
    phoneNumber: string;
    templateVariables: string[];
    status: CampaignRecipientStatus;
  }>;
  initialEvent: { title: string; description: string };
}): Promise<CampaignFullRow> {
  return prisma.$transaction(async (tx) => {
    const created = await tx.campaign.create({
      data: {
        organizationId: params.organizationId,
        whatsappAccountId: params.whatsappAccountId,
        templateId: params.templateId,
        createdById: params.createdById,
        name: params.name,
        description: params.description || null,
        internalNotes: params.internalNotes,
        category: params.category,
        audienceType: params.audienceType,
        audienceSummary: params.audienceSummary,
        selectedContactIds: params.selectedContactIds,
        selectedGroupIds: params.selectedGroupIds,
        audienceFilters: params.audienceFilters as unknown as Prisma.InputJsonValue,
        timezone: params.timezone,
        scheduledAt: params.scheduledAt,
        startedAt: params.status === "QUEUED" ? new Date() : null,
        status: params.status,
      },
    });

    if (params.variableMappings.length > 0) {
      await tx.campaignVariableMapping.createMany({
        data: params.variableMappings.map((vm) => ({
          campaignId: created.id,
          variableKey: vm.variableKey,
          sourceField: vm.sourceField,
          defaultValue: vm.defaultValue ?? null,
        })),
      });
    }

    if (params.recipientSnapshots.length > 0) {
      await tx.campaignRecipient.createMany({
        data: params.recipientSnapshots.map((rec) => ({
          campaignId: created.id,
          contactId: rec.contactId,
          phoneNumber: rec.phoneNumber,
          templateVariables: rec.templateVariables as unknown as Prisma.InputJsonValue,
          status: rec.status,
        })),
        skipDuplicates: true,
      });
    }

    await tx.campaignAnalytics.create({
      data: {
        campaignId: created.id,
        totalTargeted: params.recipientSnapshots.length,
      },
    });

    await tx.campaignEvent.create({
      data: {
        campaignId: created.id,
        title: params.initialEvent.title,
        description: params.initialEvent.description,
      },
    });

    return tx.campaign.findUniqueOrThrow({
      where: { id: created.id },
      include: campaignDetailInclude,
    });
  });
}

export async function updateDraftCampaignRecord(params: {
  campaignId: string;
  whatsappAccountId?: string | null;
  templateId?: string;
  name?: string;
  description?: string | null;
  internalNotes?: string | null;
  category?: CampaignCategory;
  audienceType?: CampaignAudienceType;
  audienceSummary?: string;
  selectedContactIds?: string[];
  selectedGroupIds?: string[];
  audienceFilters?: CampaignAudienceFilters;
  timezone?: string;
  scheduledAt?: Date | null;
  variableMappings?: Array<{
    variableKey: string;
    sourceField: string;
    defaultValue?: string | null;
  }>;
}): Promise<CampaignFullRow> {
  return prisma.$transaction(async (tx) => {
    await tx.campaign.update({
      where: { id: params.campaignId },
      data: {
        ...(params.whatsappAccountId !== undefined
          ? { whatsappAccountId: params.whatsappAccountId }
          : {}),
        ...(params.templateId !== undefined
          ? { templateId: params.templateId }
          : {}),
        ...(params.name !== undefined ? { name: params.name } : {}),
        ...(params.description !== undefined
          ? { description: params.description }
          : {}),
        ...(params.internalNotes !== undefined
          ? { internalNotes: params.internalNotes }
          : {}),
        ...(params.category !== undefined ? { category: params.category } : {}),
        ...(params.audienceType !== undefined
          ? { audienceType: params.audienceType }
          : {}),
        ...(params.audienceSummary !== undefined
          ? { audienceSummary: params.audienceSummary }
          : {}),
        ...(params.selectedContactIds !== undefined
          ? { selectedContactIds: params.selectedContactIds }
          : {}),
        ...(params.selectedGroupIds !== undefined
          ? { selectedGroupIds: params.selectedGroupIds }
          : {}),
        ...(params.audienceFilters !== undefined
          ? {
              audienceFilters:
                params.audienceFilters as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(params.timezone !== undefined ? { timezone: params.timezone } : {}),
        ...(params.scheduledAt !== undefined
          ? { scheduledAt: params.scheduledAt }
          : {}),
      },
    });

    if (params.variableMappings) {
      await tx.campaignVariableMapping.deleteMany({
        where: { campaignId: params.campaignId },
      });
      if (params.variableMappings.length > 0) {
        await tx.campaignVariableMapping.createMany({
          data: params.variableMappings.map((vm) => ({
            campaignId: params.campaignId,
            variableKey: vm.variableKey,
            sourceField: vm.sourceField,
            defaultValue: vm.defaultValue ?? null,
          })),
        });
      }
    }

    await tx.campaignEvent.create({
      data: {
        campaignId: params.campaignId,
        title: "Campaign draft updated",
        description: "Configuration saved.",
      },
    });

    return tx.campaign.findUniqueOrThrow({
      where: { id: params.campaignId },
      include: campaignDetailInclude,
    });
  });
}

export async function listCampaignRecipientsPaginated(
  organizationId: string,
  filters: GetCampaignRecipientsQueryInput
) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: filters.campaignId, organizationId },
    select: { id: true },
  });
  if (!campaign) return null;

  const where: Prisma.CampaignRecipientWhereInput = {
    campaignId: campaign.id,
  };

  if (filters.status !== "ALL") {
    where.status = filters.status as CampaignRecipientStatus;
  }

  if (filters.search) {
    where.OR = [
      { phoneNumber: { contains: filters.search, mode: "insensitive" } },
      { contact: { fullName: { contains: filters.search, mode: "insensitive" } } },
    ];
  }

  const skip = (filters.page - 1) * filters.pageSize;
  const [rows, totalCount] = await Promise.all([
    prisma.campaignRecipient.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy: [{ createdAt: "asc" }],
      include: { contact: { select: { fullName: true } } },
    }),
    prisma.campaignRecipient.count({ where }),
  ]);

  return { rows, totalCount };
}
