import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { SegmentDefinition } from "@/types/crm";

export async function createContactGroupRecord(params: {
  organizationId: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  type: "static" | "dynamic";
  memberIds: string[];
  tags: string[];
  segment?: SegmentDefinition;
}) {
  return prisma.$transaction(async (tx) => {
    const group = await tx.contactGroup.create({
      data: {
        organizationId: params.organizationId,
        name: params.name.trim(),
        description: params.description.trim(),
        color: params.color,
        type: params.type === "dynamic" ? "DYNAMIC" : "STATIC",
        segmentConditions: params.segment
          ? (params.segment as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        tags: params.tags,
        createdById: params.userId,
      },
    });

    if (params.type === "static" && params.memberIds.length > 0) {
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
            groupId: group.id,
            contactId: c.id,
          })),
          skipDuplicates: true,
        });
      }
    }

    return group;
  });
}

