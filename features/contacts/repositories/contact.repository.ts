import { ConsentStatus, LeadStatus, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { Contact } from "@/types/crm";

const CONTACT_DETAILS_INCLUDE = {
  tagAssignments: { include: { tag: true } },
  groupMemberships: { select: { groupId: true } },
  consents: {
    where: { channel: "WHATSAPP" as const },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
  notes: {
    orderBy: { createdAt: "desc" as const },
    include: { author: { select: { name: true } } },
  },
} satisfies Prisma.ContactInclude;

export type ContactWithRelations = Prisma.ContactGetPayload<{
  include: typeof CONTACT_DETAILS_INCLUDE;
}>;

export function mapPrismaContactToDto(c: ContactWithRelations): Contact {
  const latestConsent = c.consents[0];
  const optInStatus =
    latestConsent?.status === "OPTED_IN"
      ? "opted_in"
      : latestConsent?.status === "OPTED_OUT"
        ? "opted_out"
        : "pending";
  const leadStatus = c.status.toLowerCase() as Contact["leadStatus"];

  return {
    id: c.id,
    name: c.fullName,
    countryCode: c.countryCode,
    phone: c.phoneNumber,
    email: c.email ?? "",
    company: c.company ?? "",
    city: c.city ?? "",
    country: c.country ?? "",
    tags: c.tagAssignments.map((ta) => ta.tag.name),
    groupIds: c.groupMemberships.map((gm) => gm.groupId),
    optInStatus,
    optInSource: latestConsent?.source ?? c.source,
    optInUpdatedAt: (latestConsent?.createdAt ?? c.updatedAt)
      .toISOString()
      .slice(0, 10),
    leadStatus,
    createdAt: c.createdAt.toISOString().slice(0, 10),
    lastInteractionAt: (c.lastInteractionAt ?? c.updatedAt)
      .toISOString()
      .slice(0, 10),
    notes: c.notes.map((n) => ({
      id: n.id,
      author: n.author?.name ?? "System",
      content: n.content,
      createdAt: n.createdAt.toISOString().replace("T", " ").slice(0, 19),
    })),
    activities: [],
  };
}

export async function findContactByPhoneInOrg(
  organizationId: string,
  normalizedPhoneNumber: string,
  excludeContactId?: string
) {
  return prisma.contact.findFirst({
    where: {
      organizationId,
      normalizedPhoneNumber,
      deletedAt: null,
      ...(excludeContactId ? { id: { not: excludeContactId } } : {}),
    },
    select: { id: true, fullName: true },
  });
}

export async function findContactByIdInOrg(
  organizationId: string,
  contactId: string
): Promise<ContactWithRelations | null> {
  return prisma.contact.findFirst({
    where: {
      id: contactId,
      organizationId,
      deletedAt: null,
    },
    include: CONTACT_DETAILS_INCLUDE,
  });
}

export async function findContactsScoped(params: {
  organizationId: string;
  contactIds?: string[];
  search?: string;
  groupId?: string;
  tag?: string;
  optInStatus?: "all" | "opted_in" | "pending" | "opted_out";
  leadStatus?: "all" | "new" | "qualified" | "negotiation" | "customer" | "inactive";
  sortBy?: "createdAt" | "name" | "lastInteractionAt" | "optInStatus" | "leadStatus";
  sortDir?: "asc" | "desc";
  skip?: number;
  take?: number;
}) {
  const leadMap: Record<string, LeadStatus> = {
    new: "NEW",
    qualified: "QUALIFIED",
    negotiation: "NEGOTIATION",
    customer: "CUSTOMER",
    inactive: "INACTIVE",
  };

  const where: Prisma.ContactWhereInput = {
    organizationId: params.organizationId,
    deletedAt: null,
  };

  if (params.contactIds?.length) {
    where.id = { in: params.contactIds };
  }

  if (params.search?.trim()) {
    const q = params.search.trim();
    where.OR = [
      { fullName: { contains: q, mode: "insensitive" } },
      { phoneNumber: { contains: q, mode: "insensitive" } },
      { normalizedPhoneNumber: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
    ];
  }

  if (params.groupId && params.groupId !== "all") {
    where.groupMemberships = {
      some: {
        groupId: params.groupId,
        group: { organizationId: params.organizationId },
      },
    };
  }

  if (params.tag && params.tag !== "all") {
    where.tagAssignments = {
      some: {
        tag: {
          organizationId: params.organizationId,
          name: params.tag,
        },
      },
    };
  }

  if (params.leadStatus && params.leadStatus !== "all") {
    where.status = leadMap[params.leadStatus];
  }

  // Note: optInStatus depends on latest consent record; for DB queries with optIn filter
  // or sorting by optInStatus, we fetch matching rows within org and apply exact consent filtering/sorting cleanly.
  const needsInMemoryOptInPass =
    (params.optInStatus && params.optInStatus !== "all") ||
    params.sortBy === "optInStatus";

  const orderBy: Prisma.ContactOrderByWithRelationInput =
    params.sortBy === "name"
      ? { fullName: params.sortDir ?? "asc" }
      : params.sortBy === "lastInteractionAt"
        ? { lastInteractionAt: params.sortDir ?? "desc" }
        : params.sortBy === "leadStatus"
          ? { status: params.sortDir ?? "asc" }
          : { createdAt: params.sortDir ?? "desc" };

  if (needsInMemoryOptInPass) {
    const rows = await prisma.contact.findMany({
      where,
      orderBy,
      include: CONTACT_DETAILS_INCLUDE,
    });
    const dtos = rows.map(mapPrismaContactToDto);
    const filtered =
      params.optInStatus && params.optInStatus !== "all"
        ? dtos.filter((c) => c.optInStatus === params.optInStatus)
        : dtos;

    if (params.sortBy === "optInStatus") {
      const dir = params.sortDir === "asc" ? 1 : -1;
      filtered.sort((a, b) => a.optInStatus.localeCompare(b.optInStatus) * dir);
    }

    const total = filtered.length;
    const sliced =
      typeof params.skip === "number" && typeof params.take === "number"
        ? filtered.slice(params.skip, params.skip + params.take)
        : filtered;

    return { items: sliced, total };
  }

  const [rows, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy,
      skip: params.skip,
      take: params.take,
      include: CONTACT_DETAILS_INCLUDE,
    }),
    prisma.contact.count({ where }),
  ]);

  return {
    items: rows.map(mapPrismaContactToDto),
    total,
  };
}

export async function getContactOrgStats(organizationId: string) {
  const recentCutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const [total, active, recentNew, contactsWithLatestConsent] = await Promise.all([
    prisma.contact.count({
      where: { organizationId, deletedAt: null },
    }),
    prisma.contact.count({
      where: {
        organizationId,
        deletedAt: null,
        status: { not: "INACTIVE" },
      },
    }),
    prisma.contact.count({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { gte: recentCutoff },
      },
    }),
    prisma.contact.findMany({
      where: { organizationId, deletedAt: null },
      select: {
        consents: {
          where: { channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true },
        },
      },
    }),
  ]);

  const optedIn = contactsWithLatestConsent.filter(
    (c) => c.consents[0]?.status === "OPTED_IN"
  ).length;

  return { total, active, optedIn, recentNew };
}

export async function softDeleteContactsInOrg(
  organizationId: string,
  contactIds: string[]
) {
  return prisma.$transaction(async (tx) => {
    const owned = await tx.contact.findMany({
      where: {
        organizationId,
        id: { in: contactIds },
        deletedAt: null,
      },
      select: { id: true },
    });
    const ownedIds = owned.map((c) => c.id);
    if (ownedIds.length === 0) return 0;

    await tx.contactGroupMember.deleteMany({
      where: { contactId: { in: ownedIds } },
    });

    const updated = await tx.contact.updateMany({
      where: {
        organizationId,
        id: { in: ownedIds },
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });

    return updated.count;
  });
}

export async function updateContactWithRelations(params: {
  organizationId: string;
  contactId: string;
  fullName?: string;
  firstName?: string;
  lastName?: string | null;
  countryCode?: string;
  phoneNumber?: string;
  normalizedPhoneNumber?: string;
  email?: string | null;
  company?: string | null;
  city?: string | null;
  country?: string | null;
  status?: LeadStatus;
  tags?: string[];
  groupIds?: string[];
  optInStatus?: ConsentStatus;
  optInSource?: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.contact.update({
      where: { id: params.contactId },
      data: {
        ...(params.fullName !== undefined ? { fullName: params.fullName } : {}),
        ...(params.firstName !== undefined ? { firstName: params.firstName } : {}),
        ...(params.lastName !== undefined ? { lastName: params.lastName } : {}),
        ...(params.countryCode !== undefined
          ? { countryCode: params.countryCode }
          : {}),
        ...(params.phoneNumber !== undefined
          ? { phoneNumber: params.phoneNumber }
          : {}),
        ...(params.normalizedPhoneNumber !== undefined
          ? { normalizedPhoneNumber: params.normalizedPhoneNumber }
          : {}),
        ...(params.email !== undefined ? { email: params.email } : {}),
        ...(params.company !== undefined ? { company: params.company } : {}),
        ...(params.city !== undefined ? { city: params.city } : {}),
        ...(params.country !== undefined ? { country: params.country } : {}),
        ...(params.status !== undefined ? { status: params.status } : {}),
      },
    });

    if (params.optInStatus) {
      await tx.contactConsent.create({
        data: {
          contactId: params.contactId,
          channel: "WHATSAPP",
          status: params.optInStatus,
          source: params.optInSource ?? "Manual Workspace Update",
          consentedAt: params.optInStatus === "OPTED_IN" ? new Date() : null,
          revokedAt: params.optInStatus === "OPTED_OUT" ? new Date() : null,
        },
      });
    }

    if (params.tags !== undefined) {
      await tx.contactTagAssignment.deleteMany({
        where: { contactId: params.contactId },
      });
      for (const rawTag of params.tags) {
        const tagName = rawTag.trim();
        if (!tagName) continue;
        const tag = await tx.contactTag.upsert({
          where: {
            organizationId_name: {
              organizationId: params.organizationId,
              name: tagName,
            },
          },
          update: {},
          create: { organizationId: params.organizationId, name: tagName },
        });
        await tx.contactTagAssignment.upsert({
          where: {
            contactId_tagId: { contactId: params.contactId, tagId: tag.id },
          },
          update: {},
          create: { contactId: params.contactId, tagId: tag.id },
        });
      }
    }

    if (params.groupIds !== undefined) {
      await tx.contactGroupMember.deleteMany({
        where: {
          contactId: params.contactId,
          group: {
            organizationId: params.organizationId,
            type: "STATIC",
          },
        },
      });

      if (params.groupIds.length > 0) {
        const validGroups = await tx.contactGroup.findMany({
          where: {
            organizationId: params.organizationId,
            id: { in: params.groupIds },
            type: "STATIC",
          },
          select: { id: true },
        });
        if (validGroups.length > 0) {
          await tx.contactGroupMember.createMany({
            data: validGroups.map((g) => ({
              groupId: g.id,
              contactId: params.contactId,
            })),
            skipDuplicates: true,
          });
        }
      }
    }
  });
}

