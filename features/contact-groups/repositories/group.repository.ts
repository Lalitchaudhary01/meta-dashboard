import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { SegmentDefinition } from "@/types/crm";
import type { ContactGroupWithCount } from "../types/group.types";

const GROUP_INCLUDE = {
  createdBy: { select: { name: true } },
  members: { select: { contactId: true } },
  _count: { select: { members: true } },
} satisfies Prisma.ContactGroupInclude;

export type GroupWithRelations = Prisma.ContactGroupGetPayload<{
  include: typeof GROUP_INCLUDE;
}>;

export function mapPrismaGroupToDto(
  g: GroupWithRelations
): ContactGroupWithCount {
  return {
    id: g.id,
    name: g.name,
    description: g.description ?? "",
    color: g.color,
    type: g.type === "DYNAMIC" ? "dynamic" : "static",
    memberIds: g.members.map((m) => m.contactId),
    memberCount: g._count.members,
    segment: g.segmentConditions
      ? (g.segmentConditions as unknown as SegmentDefinition)
      : undefined,
    tags: g.tags,
    createdBy: g.createdBy?.name ?? "Workspace",
    createdAt: g.createdAt.toISOString().slice(0, 10),
    updatedAt: g.updatedAt.toISOString().slice(0, 10),
    growthPercent: 0,
    activities: [],
  };
}

export async function findGroupByNameInOrg(
  organizationId: string,
  name: string,
  excludeGroupId?: string
) {
  return prisma.contactGroup.findFirst({
    where: {
      organizationId,
      name: { equals: name.trim(), mode: "insensitive" },
      ...(excludeGroupId ? { id: { not: excludeGroupId } } : {}),
    },
    select: { id: true, name: true },
  });
}

export async function findGroupByIdInOrg(
  organizationId: string,
  groupId: string
): Promise<GroupWithRelations | null> {
  return prisma.contactGroup.findFirst({
    where: { id: groupId, organizationId },
    include: GROUP_INCLUDE,
  });
}

export async function findGroupsScoped(params: {
  organizationId: string;
  search?: string;
  type?: "all" | "static" | "dynamic";
  skip?: number;
  take?: number;
}) {
  const where: Prisma.ContactGroupWhereInput = {
    organizationId: params.organizationId,
  };

  if (params.type === "static") where.type = "STATIC";
  if (params.type === "dynamic") where.type = "DYNAMIC";

  if (params.search?.trim()) {
    const q = params.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.contactGroup.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: params.skip,
      take: params.take,
      include: GROUP_INCLUDE,
    }),
    prisma.contactGroup.count({ where }),
  ]);

  return {
    items: rows.map(mapPrismaGroupToDto),
    total,
  };
}

export async function getGroupOrgStats(organizationId: string) {
  const [totalGroups, staticCount, dynamicCount, uniqueMemberRows] =
    await Promise.all([
      prisma.contactGroup.count({ where: { organizationId } }),
      prisma.contactGroup.count({ where: { organizationId, type: "STATIC" } }),
      prisma.contactGroup.count({ where: { organizationId, type: "DYNAMIC" } }),
      prisma.contactGroupMember.findMany({
        where: { group: { organizationId } },
        distinct: ["contactId"],
        select: { contactId: true },
      }),
    ]);

  return {
    totalGroups,
    staticCount,
    dynamicCount,
    totalUniqueMembers: uniqueMemberRows.length,
  };
}

export async function updateGroupWithMembers(params: {
  organizationId: string;
  groupId: string;
  name?: string;
  description?: string;
  color?: string;
  type?: "STATIC" | "DYNAMIC";
  tags?: string[];
  segment?: SegmentDefinition | null;
  memberIds?: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.contactGroup.update({
      where: { id: params.groupId },
      data: {
        ...(params.name !== undefined ? { name: params.name } : {}),
        ...(params.description !== undefined
          ? { description: params.description }
          : {}),
        ...(params.color !== undefined ? { color: params.color } : {}),
        ...(params.type !== undefined ? { type: params.type } : {}),
        ...(params.tags !== undefined ? { tags: params.tags } : {}),
        ...(params.segment !== undefined
          ? {
              segmentConditions: params.segment
                ? (params.segment as unknown as Prisma.InputJsonValue)
                : Prisma.JsonNull,
            }
          : {}),
      },
    });

    if (params.memberIds !== undefined) {
      await tx.contactGroupMember.deleteMany({
        where: { groupId: params.groupId },
      });

      if (params.memberIds.length > 0 && updated.type === "STATIC") {
        const validContacts = await tx.contact.findMany({
          where: {
            organizationId: params.organizationId,
            id: { in: params.memberIds },
            deletedAt: null,
          },
          select: { id: true },
        });
        if (validContacts.length > 0) {
          await tx.contactGroupMember.createMany({
            data: validContacts.map((c) => ({
              groupId: params.groupId,
              contactId: c.id,
            })),
            skipDuplicates: true,
          });
        }
      }
    }

    return updated;
  });
}

export async function addContactsToStaticGroup(params: {
  organizationId: string;
  groupId: string;
  contactIds: string[];
}) {
  const validContacts = await prisma.contact.findMany({
    where: {
      organizationId: params.organizationId,
      id: { in: params.contactIds },
      deletedAt: null,
    },
    select: { id: true },
  });

  if (validContacts.length === 0) {
    return 0;
  }

  await prisma.contactGroupMember.createMany({
    data: validContacts.map((c) => ({
      groupId: params.groupId,
      contactId: c.id,
    })),
    skipDuplicates: true,
  });

  return validContacts.length;
}

export async function removeContactsFromStaticGroup(params: {
  organizationId: string;
  groupId: string;
  contactIds: string[];
}) {
  const deleted = await prisma.contactGroupMember.deleteMany({
    where: {
      groupId: params.groupId,
      contactId: { in: params.contactIds },
      group: { organizationId: params.organizationId },
    },
  });
  return deleted.count;
}

