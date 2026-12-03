import { Prisma, ScheduledMessageStatus, ScheduledMessageType } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { GetScheduledMessagesQueryInput } from "../schemas/scheduled.schema";

const scheduledInclude = {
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
  contact: {
    select: {
      id: true,
      fullName: true,
      normalizedPhoneNumber: true,
    },
  },
  group: { select: { id: true, name: true } },
  template: { select: { id: true, name: true, status: true, whatsappAccountId: true } },
  createdBy: { select: { name: true } },
} satisfies Prisma.ScheduledMessageInclude;

export type ScheduledMessageFullRow = Prisma.ScheduledMessageGetPayload<{
  include: typeof scheduledInclude;
}>;

export async function listScheduledMessagesPaginated(
  organizationId: string,
  filters: GetScheduledMessagesQueryInput
) {
  const where: Prisma.ScheduledMessageWhereInput = { organizationId };

  if (filters.status !== "ALL") {
    where.status = filters.status as ScheduledMessageStatus;
  }
  if (filters.messageType !== "ALL") {
    where.messageType = filters.messageType as ScheduledMessageType;
  }
  if (filters.search) {
    where.OR = [
      { content: { contains: filters.search, mode: "insensitive" } },
      { contact: { fullName: { contains: filters.search, mode: "insensitive" } } },
      {
        contact: {
          normalizedPhoneNumber: { contains: filters.search, mode: "insensitive" },
        },
      },
      { template: { name: { contains: filters.search, mode: "insensitive" } } },
    ];
  }

  const skip = (filters.page - 1) * filters.pageSize;
  const [rows, totalCount, groupedCounts] = await Promise.all([
    prisma.scheduledMessage.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
      include: scheduledInclude,
    }),
    prisma.scheduledMessage.count({ where }),
    prisma.scheduledMessage.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
  ]);

  const counts = new Map<ScheduledMessageStatus, number>();
  let total = 0;
  for (const r of groupedCounts) {
    counts.set(r.status, r._count._all);
    total += r._count._all;
  }

  return {
    rows,
    totalCount,
    kpis: {
      total,
      scheduled:
        (counts.get("PENDING") ?? 0) +
        (counts.get("SCHEDULED") ?? 0) +
        (counts.get("QUEUED") ?? 0) +
        (counts.get("PROCESSING") ?? 0),
      sentOrDelivered:
        (counts.get("SENT") ?? 0) +
        (counts.get("DELIVERED") ?? 0) +
        (counts.get("READ") ?? 0),
      failed: counts.get("FAILED") ?? 0,
      cancelled: counts.get("CANCELLED") ?? 0,
    },
  };
}

export async function findScheduledMessageByIdForOrg(
  organizationId: string,
  id: string
): Promise<ScheduledMessageFullRow | null> {
  return prisma.scheduledMessage.findFirst({
    where: { id, organizationId },
    include: scheduledInclude,
  });
}

export async function findScheduledByIdempotencyKey(key: string) {
  return prisma.scheduledMessage.findUnique({
    where: { idempotencyKey: key },
    select: { id: true },
  });
}

export async function createScheduledMessageRecord(params: {
  organizationId: string;
  whatsappAccountId: string | null;
  contactId: string;
  messageType: ScheduledMessageType;
  templateId: string | null;
  content: string;
  variableMappings: Record<string, string>;
  scheduledAt: Date;
  timezone: string;
  status: ScheduledMessageStatus;
  idempotencyKey: string;
  internalNotes: string | null;
  createdById: string;
}): Promise<ScheduledMessageFullRow> {
  return prisma.scheduledMessage.create({
    data: {
      organizationId: params.organizationId,
      whatsappAccountId: params.whatsappAccountId,
      contactId: params.contactId,
      messageType: params.messageType,
      templateId: params.templateId,
      content: params.content,
      variableMappings: params.variableMappings as Prisma.InputJsonValue,
      scheduledAt: params.scheduledAt,
      timezone: params.timezone,
      status: params.status,
      idempotencyKey: params.idempotencyKey,
      internalNotes: params.internalNotes,
      createdById: params.createdById,
    },
    include: scheduledInclude,
  });
}

export async function updateScheduledMessageRecord(params: {
  id: string;
  whatsappAccountId?: string | null;
  contactId?: string;
  messageType?: ScheduledMessageType;
  templateId?: string | null;
  content?: string;
  variableMappings?: Record<string, string>;
  scheduledAt?: Date;
  timezone?: string;
  status?: ScheduledMessageStatus;
  internalNotes?: string | null;
}): Promise<ScheduledMessageFullRow> {
  return prisma.scheduledMessage.update({
    where: { id: params.id },
    data: {
      ...(params.whatsappAccountId !== undefined
        ? { whatsappAccountId: params.whatsappAccountId }
        : {}),
      ...(params.contactId !== undefined ? { contactId: params.contactId } : {}),
      ...(params.messageType !== undefined
        ? { messageType: params.messageType }
        : {}),
      ...(params.templateId !== undefined
        ? { templateId: params.templateId }
        : {}),
      ...(params.content !== undefined ? { content: params.content } : {}),
      ...(params.variableMappings !== undefined
        ? { variableMappings: params.variableMappings as Prisma.InputJsonValue }
        : {}),
      ...(params.scheduledAt !== undefined
        ? { scheduledAt: params.scheduledAt }
        : {}),
      ...(params.timezone !== undefined ? { timezone: params.timezone } : {}),
      ...(params.status !== undefined ? { status: params.status } : {}),
      ...(params.internalNotes !== undefined
        ? { internalNotes: params.internalNotes }
        : {}),
    },
    include: scheduledInclude,
  });
}
