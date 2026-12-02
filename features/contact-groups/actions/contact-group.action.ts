"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createContactGroupRecord } from "../services/group.server.service";
import { groupFormSchema, segmentConditionSchema } from "../schemas/group.schema";

const createGroupInputSchema = groupFormSchema.extend({
  segment: z
    .object({
      combinator: z.enum(["AND", "OR"]),
      conditions: z.array(segmentConditionSchema),
    })
    .optional(),
});

const updateGroupMembersSchema = z.object({
  groupId: z.string().uuid(),
  contactIds: z.array(z.string().uuid()).min(1),
});

const groupIdSchema = z.object({
  groupId: z.string().uuid(),
});

export async function createContactGroupAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.manage",
    schema: createGroupInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const tags = parsed.tagsText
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

      revalidatePath("/dashboard/groups");
      return { id: group.id };
    },
  });
}

export async function addContactsToGroupAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.manage",
    schema: updateGroupMembersSchema,
    input,
    handler: async (ctx, parsed) => {
      const group = await prisma.contactGroup.findFirst({
        where: {
          id: parsed.groupId,
          organizationId: ctx.organizationId,
          type: "STATIC",
        },
        select: { id: true, name: true },
      });
      if (!group) throw new Error("Static group not found.");

      const validContacts = await prisma.contact.findMany({
        where: {
          organizationId: ctx.organizationId,
          id: { in: parsed.contactIds },
          deletedAt: null,
        },
        select: { id: true },
      });

      await prisma.contactGroupMember.createMany({
        data: validContacts.map((c) => ({
          groupId: group.id,
          contactId: c.id,
        })),
        skipDuplicates: true,
      });

      revalidatePath("/dashboard/groups");
      revalidatePath(`/dashboard/groups/${group.id}`);
      return { added: validContacts.length };
    },
  });
}

export async function removeContactFromGroupAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.manage",
    schema: z.object({
      groupId: z.string().uuid(),
      contactId: z.string().uuid(),
    }),
    input,
    handler: async (ctx, parsed) => {
      await prisma.contactGroupMember.deleteMany({
        where: {
          groupId: parsed.groupId,
          contactId: parsed.contactId,
          group: { organizationId: ctx.organizationId },
        },
      });

      revalidatePath("/dashboard/groups");
      revalidatePath(`/dashboard/groups/${parsed.groupId}`);
      return { removed: true };
    },
  });
}

export async function deleteContactGroupAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.manage",
    schema: groupIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.contactGroup.deleteMany({
        where: { id: parsed.groupId, organizationId: ctx.organizationId },
      });

      await recordActivityLog(ctx, {
        module: "Contact Groups",
        category: "Contacts",
        action: "DELETED",
        entityType: "ContactGroup",
        entityId: parsed.groupId,
        description: "Deleted contact group",
      });

      revalidatePath("/dashboard/groups");
      return { deleted: true };
    },
  });
}

