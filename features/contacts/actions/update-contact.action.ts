"use server";

import { revalidatePath } from "next/cache";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  addContactNoteSchema,
  bulkAssignTagSchema,
  updateContactInputSchema,
} from "../schemas/contact.schema";
import { updateContactForSession } from "../services/contact.server.service";

export async function updateContactAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "contacts.edit",
    schema: updateContactInputSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateContactForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/contacts");
    revalidatePath("/dashboard/groups");
  }
  return res;
}

export async function addContactNoteAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.edit",
    schema: addContactNoteSchema,
    input,
    handler: async (ctx, parsed) => {
      const contact = await prisma.contact.findFirst({
        where: {
          id: parsed.contactId,
          organizationId: ctx.organizationId,
          deletedAt: null,
        },
        select: { id: true, fullName: true },
      });
      if (!contact) throw new Error("Contact not found in this organization.");

      const note = await prisma.contactNote.create({
        data: {
          contactId: contact.id,
          authorId: ctx.userId,
          content: parsed.content,
        },
      });

      await recordActivityLog(ctx, {
        module: "Contacts",
        action: "CREATED",
        entityType: "ContactNote",
        entityId: note.id,
        affectedResource: contact.fullName,
        description: `Added note to contact ${contact.fullName}`,
      });

      revalidatePath("/dashboard/contacts");
      revalidatePath("/dashboard/inbox");
      return { id: note.id };
    },
  });
}

export async function bulkAssignTagAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.edit",
    schema: bulkAssignTagSchema,
    input,
    handler: async (ctx, parsed) => {
      const tag = await prisma.contactTag.upsert({
        where: {
          organizationId_name: {
            organizationId: ctx.organizationId,
            name: parsed.tagName,
          },
        },
        update: {},
        create: {
          organizationId: ctx.organizationId,
          name: parsed.tagName,
          color: parsed.color ?? "#16A36A",
        },
      });

      const validContacts = await prisma.contact.findMany({
        where: {
          organizationId: ctx.organizationId,
          id: { in: parsed.contactIds },
          deletedAt: null,
        },
        select: { id: true },
      });

      await prisma.contactTagAssignment.createMany({
        data: validContacts.map((c) => ({
          contactId: c.id,
          tagId: tag.id,
        })),
        skipDuplicates: true,
      });

      revalidatePath("/dashboard/contacts");
      revalidatePath("/dashboard/inbox");
      return { tagId: tag.id, assignedCount: validContacts.length };
    },
  });
}

