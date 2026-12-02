import {
  ConversationPriority,
  ConversationStatus,
  Prisma,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { GetConversationsInput } from "../schemas/conversation.schema";

const conversationDetailInclude = {
  contact: {
    select: {
      id: true,
      fullName: true,
      phoneNumber: true,
      email: true,
      countryCode: true,
      status: true,
    },
  },
  assignedTo: { select: { id: true, name: true } },
  whatsappAccount: {
    select: {
      id: true,
      phoneNumbers: {
        orderBy: { createdAt: "asc" as const },
        take: 1,
        select: { displayPhoneNumber: true },
      },
    },
  },
  labels: { orderBy: { createdAt: "asc" as const } },
  internalNotes: {
    orderBy: { createdAt: "desc" as const },
    include: { author: { select: { id: true, name: true } } },
  },
  messages: {
    orderBy: { createdAt: "asc" as const },
    include: {
      template: { select: { name: true } },
      attachments: true,
      replyTo: { select: { id: true, content: true, direction: true } },
    },
  },
} satisfies Prisma.ConversationInclude;

export type ConversationDetailRow = Prisma.ConversationGetPayload<{
  include: typeof conversationDetailInclude;
}>;

export async function listConversationsByOrg(
  organizationId: string,
  userId: string,
  filters: GetConversationsInput
): Promise<{ rows: ConversationDetailRow[]; totalCount: number }> {
  const where: Prisma.ConversationWhereInput = { organizationId };

  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status as ConversationStatus;
  }

  if (filters.whatsappAccountId) {
    where.whatsappAccountId = filters.whatsappAccountId;
  }

  if (filters.assignment === "MINE") {
    where.assignedToId = userId;
  } else if (filters.assignment === "UNASSIGNED") {
    where.assignedToId = null;
  } else if (
    filters.assignment &&
    filters.assignment !== "ALL" &&
    /^[0-9a-f-]{36}$/i.test(filters.assignment)
  ) {
    where.assignedToId = filters.assignment;
  }

  if (filters.search) {
    where.OR = [
      { lastMessagePreview: { contains: filters.search, mode: "insensitive" } },
      { contact: { fullName: { contains: filters.search, mode: "insensitive" } } },
      { contact: { phoneNumber: { contains: filters.search, mode: "insensitive" } } },
    ];
  }

  const [rows, totalCount] = await Promise.all([
    prisma.conversation.findMany({
      where,
      take: filters.limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
      orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
      include: conversationDetailInclude,
    }),
    prisma.conversation.count({ where }),
  ]);

  return { rows, totalCount };
}

export async function findConversationDetailById(
  organizationId: string,
  conversationId: string
): Promise<ConversationDetailRow | null> {
  return prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    include: conversationDetailInclude,
  });
}

export async function assignConversationRecord(params: {
  organizationId: string;
  conversationId: string;
  assignedToId: string | null;
  assignedById: string;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.conversation.findFirst({
      where: {
        id: params.conversationId,
        organizationId: params.organizationId,
      },
      select: { id: true },
    });
    if (!existing) {
      return null;
    }

    const updated = await tx.conversation.update({
      where: { id: params.conversationId },
      data: { assignedToId: params.assignedToId },
      include: { assignedTo: { select: { id: true, name: true } } },
    });

    await tx.conversationAssignment.create({
      data: {
        conversationId: params.conversationId,
        assignedToId: params.assignedToId,
        assignedById: params.assignedById,
      },
    });

    return updated;
  });
}

export async function updateConversationStatusRecord(params: {
  organizationId: string;
  conversationId: string;
  status?: ConversationStatus;
  priority?: ConversationPriority;
}) {
  const existing = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    select: { id: true },
  });
  if (!existing) return null;

  return prisma.conversation.update({
    where: { id: params.conversationId },
    data: {
      ...(params.status ? { status: params.status } : {}),
      ...(params.priority ? { priority: params.priority } : {}),
    },
    select: {
      id: true,
      status: true,
      priority: true,
      updatedAt: true,
    },
  });
}

export async function updateConversationUnreadCount(params: {
  organizationId: string;
  conversationId: string;
  unreadCount: number;
}) {
  const updated = await prisma.conversation.updateMany({
    where: { id: params.conversationId, organizationId: params.organizationId },
    data: { unreadCount: params.unreadCount },
  });
  return updated.count > 0;
}

export async function createConversationInternalNote(params: {
  organizationId: string;
  conversationId: string;
  authorId: string;
  content: string;
}) {
  const conv = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    select: { id: true },
  });
  if (!conv) return null;

  return prisma.internalNote.create({
    data: {
      conversationId: params.conversationId,
      authorId: params.authorId,
      content: params.content,
    },
    include: { author: { select: { id: true, name: true } } },
  });
}

export async function upsertOrDeleteConversationLabel(params: {
  organizationId: string;
  conversationId: string;
  label: string;
  color: string;
  operation: "add" | "remove";
}) {
  const conv = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    select: { id: true },
  });
  if (!conv) return null;

  if (params.operation === "remove") {
    await prisma.conversationLabel.deleteMany({
      where: { conversationId: params.conversationId, label: params.label },
    });
    return { removed: true, label: params.label };
  }

  const row = await prisma.conversationLabel.upsert({
    where: {
      conversationId_label: {
        conversationId: params.conversationId,
        label: params.label,
      },
    },
    update: { color: params.color },
    create: {
      conversationId: params.conversationId,
      label: params.label,
      color: params.color,
    },
  });

  return { removed: false, row };
}
