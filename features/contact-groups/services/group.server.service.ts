import { Prisma } from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dispatchWorkflowTriggerEvent } from "@/server/queue/workflow-execution.service";
import type { SegmentDefinition } from "@/types/crm";
import {
  addContactsToStaticGroup,
  findGroupByIdInOrg,
  findGroupByNameInOrg,
  findGroupsScoped,
  getGroupOrgStats,
  mapPrismaGroupToDto,
  removeContactsFromStaticGroup,
  updateGroupWithMembers,
} from "../repositories/group.repository";
import type {
  CreateGroupActionInput,
  GetGroupsQueryInput,
  UpdateGroupActionInput,
} from "../schemas/group.schema";
import type { PaginatedGroupsResult } from "../types/group.types";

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
  const duplicate = await findGroupByNameInOrg(
    params.organizationId,
    params.name
  );
  if (duplicate) {
    throw new Error(`A contact group named "${duplicate.name}" already exists.`);
  }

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

export async function createGroupForSession(
  ctx: AuthSessionContext,
  parsed: CreateGroupActionInput
) {
  const tags =
    parsed.tags ??
    parsed.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

  const group = await createContactGroupRecord({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    name: parsed.name,
    description: parsed.description,
    color: parsed.color,
    type: parsed.type,
    memberIds: parsed.memberIds,
    tags,
    segment: parsed.segment,
  });

  await recordActivityLog(ctx, {
    module: "Contact Groups",
    category: "Contacts",
    action: "CREATED",
    entityType: "ContactGroup",
    entityId: group.id,
    affectedResource: group.name,
    description: `Created ${parsed.type} group "${group.name}"`,
  });

  return { id: group.id };
}

export async function updateGroupForSession(
  ctx: AuthSessionContext,
  parsed: UpdateGroupActionInput
) {
  const existing = await findGroupByIdInOrg(ctx.organizationId, parsed.id);
  if (!existing) {
    throw new Error("Contact group not found in this organization.");
  }

  if (parsed.name && parsed.name.trim() !== existing.name) {
    const duplicate = await findGroupByNameInOrg(
      ctx.organizationId,
      parsed.name,
      existing.id
    );
    if (duplicate) {
      throw new Error(`A contact group named "${duplicate.name}" already exists.`);
    }
  }

  const resolvedTags =
    parsed.tags !== undefined
      ? parsed.tags
      : parsed.tagsText !== undefined
        ? parsed.tagsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;

  const updated = await updateGroupWithMembers({
    organizationId: ctx.organizationId,
    groupId: existing.id,
    name: parsed.name?.trim(),
    description: parsed.description?.trim(),
    color: parsed.color,
    type:
      parsed.type === "dynamic"
        ? "DYNAMIC"
        : parsed.type === "static"
          ? "STATIC"
          : undefined,
    tags: resolvedTags,
    segment: parsed.segment,
    memberIds: parsed.memberIds,
  });

  await recordActivityLog(ctx, {
    module: "Contact Groups",
    category: "Contacts",
    action: "UPDATED",
    entityType: "ContactGroup",
    entityId: updated.id,
    affectedResource: updated.name,
    description: `Updated contact group "${updated.name}"`,
  });

  return { id: updated.id };
}

export async function deleteGroupForSession(
  ctx: AuthSessionContext,
  groupId: string
) {
  const existing = await findGroupByIdInOrg(ctx.organizationId, groupId);
  if (!existing) {
    throw new Error("Contact group not found in this organization.");
  }

  await prisma.contactGroup.deleteMany({
    where: { id: existing.id, organizationId: ctx.organizationId },
  });

  await recordActivityLog(ctx, {
    module: "Contact Groups",
    category: "Contacts",
    action: "DELETED",
    entityType: "ContactGroup",
    entityId: existing.id,
    affectedResource: existing.name,
    description: `Deleted contact group "${existing.name}"`,
  });

  return { deleted: true };
}

export async function getGroupsForSession(
  ctx: AuthSessionContext,
  query: GetGroupsQueryInput
): Promise<PaginatedGroupsResult> {
  const skip = (query.page - 1) * query.pageSize;
  const [{ items, total }, stats] = await Promise.all([
    findGroupsScoped({
      organizationId: ctx.organizationId,
      search: query.search,
      type: query.type,
      skip,
      take: query.pageSize,
    }),
    getGroupOrgStats(ctx.organizationId),
  ]);

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    stats,
  };
}

export async function getGroupByIdForSession(
  ctx: AuthSessionContext,
  groupId: string
) {
  const row = await findGroupByIdInOrg(ctx.organizationId, groupId);
  if (!row) {
    throw new Error("Contact group not found in this organization.");
  }
  return mapPrismaGroupToDto(row);
}

export async function addContactsToGroupForSession(
  ctx: AuthSessionContext,
  groupId: string,
  contactIds: string[]
) {
  const group = await findGroupByIdInOrg(ctx.organizationId, groupId);
  if (!group || group.type !== "STATIC") {
    throw new Error("Static contact group not found in this organization.");
  }

  const added = await addContactsToStaticGroup({
    organizationId: ctx.organizationId,
    groupId: group.id,
    contactIds,
  });

  await recordActivityLog(ctx, {
    module: "Contact Groups",
    category: "Contacts",
    action: "UPDATED",
    entityType: "ContactGroup",
    entityId: group.id,
    affectedResource: group.name,
    description: `Added ${added} contact(s) to group "${group.name}"`,
  });

  for (const contactId of contactIds) {
    void dispatchWorkflowTriggerEvent({
      organizationId: ctx.organizationId,
      triggerType: "CONTACT_GROUP_ADDED",
      triggerEventId: `group:${group.id}:contact:${contactId}:${Date.now()}`,
      contactId,
      groupId: group.id,
    }).catch(() => {});
  }

  return { added };
}

export async function removeContactsFromGroupForSession(
  ctx: AuthSessionContext,
  groupId: string,
  contactIds: string[]
) {
  const group = await findGroupByIdInOrg(ctx.organizationId, groupId);
  if (!group || group.type !== "STATIC") {
    throw new Error("Static contact group not found in this organization.");
  }

  const removed = await removeContactsFromStaticGroup({
    organizationId: ctx.organizationId,
    groupId: group.id,
    contactIds,
  });

  await recordActivityLog(ctx, {
    module: "Contact Groups",
    category: "Contacts",
    action: "UPDATED",
    entityType: "ContactGroup",
    entityId: group.id,
    affectedResource: group.name,
    description: `Removed ${removed} contact(s) from group "${group.name}"`,
  });

  return { removed };
}
