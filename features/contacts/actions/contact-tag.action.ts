"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const assignTagSchema = z.object({
  contactIds: z.array(z.string().uuid()).min(1),
  tagName: z.string().trim().min(1).max(40),
  color: z.string().trim().optional(),
});

export async function bulkAssignTagAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.edit",
    schema: assignTagSchema,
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

