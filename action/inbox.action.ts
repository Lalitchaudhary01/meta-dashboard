"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const updateStatusSchema = z.object({
  conversationId: z.string().uuid(),
  status: z.enum(["OPEN", "CLOSED", "ARCHIVED"]),
});

const assignConversationSchema = z.object({
  conversationId: z.string().uuid(),
  assignedToUserId: z.string().uuid().nullable(),
});

const markReadSchema = z.object({
  conversationId: z.string().uuid(),
  unreadCount: z.number().int().min(0).max(999).default(0),
});

const openOrCreateConversationSchema = z.object({
  contactId: z.string().uuid(),
});

export async function updateConversationStatusAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.close",
    schema: updateStatusSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.conversation.updateMany({
        where: { id: parsed.conversationId, organizationId: ctx.organizationId },
        data: { status: parsed.status },
      });
      if (updated.count === 0) throw new Error("Conversation not found.");

      await recordActivityLog(ctx, {
        module: "WhatsApp Inbox",
        category: "Conversations",
        action: "UPDATED",
        entityType: "Conversation",
        entityId: parsed.conversationId,
        description: `Updated conversation status to ${parsed.status}`,
      });

      revalidatePath("/dashboard/inbox");
      return { status: parsed.status };
    },
  });
}

export async function assignConversationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.assign",
    schema: assignConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      const conv = await prisma.conversation.findFirst({
        where: { id: parsed.conversationId, organizationId: ctx.organizationId },
        select: { id: true },
      });
      if (!conv) throw new Error("Conversation not found.");

      if (parsed.assignedToUserId) {
        const isMember = await prisma.organizationMember.findFirst({
          where: {
            organizationId: ctx.organizationId,
            userId: parsed.assignedToUserId,
            status: "ACTIVE",
          },
          select: { id: true },
        });
        if (!isMember) {
          throw new Error("Target assignee is not an active workspace member.");
        }
      }

      await prisma.$transaction([
        prisma.conversation.update({
          where: { id: conv.id },
          data: { assignedToId: parsed.assignedToUserId },
        }),
        prisma.conversationAssignment.create({
          data: {
            conversationId: conv.id,
            assignedToId: parsed.assignedToUserId,
            assignedById: ctx.userId,
          },
        }),
      ]);

      revalidatePath("/dashboard/inbox");
      return { assignedToUserId: parsed.assignedToUserId };
    },
  });
}

export async function setConversationReadStateAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: markReadSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.conversation.updateMany({
        where: { id: parsed.conversationId, organizationId: ctx.organizationId },
        data: { unreadCount: parsed.unreadCount },
      });
      revalidatePath("/dashboard/inbox");
      return { unreadCount: parsed.unreadCount };
    },
  });
}

export async function openOrCreateConversationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: openOrCreateConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      const contact = await prisma.contact.findFirst({
        where: {
          id: parsed.contactId,
          organizationId: ctx.organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!contact) throw new Error("Contact not found.");

      const existing = await prisma.conversation.findFirst({
        where: { organizationId: ctx.organizationId, contactId: contact.id },
        select: { id: true },
      });
      if (existing) return { id: existing.id };

      const created = await prisma.conversation.create({
        data: {
          organizationId: ctx.organizationId,
          contactId: contact.id,
          status: "OPEN",
        },
      });

      revalidatePath("/dashboard/inbox");
      return { id: created.id };
    },
  });
}

