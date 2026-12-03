import { ScheduledMessageStatus, ScheduledMessageType } from "@prisma/client";

import { isServiceWindowActive } from "@/features/inbox/services/service-window.helpers";
import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveWabaTemplateCredentials } from "@/server/integrations/whatsapp";
import { enqueueIdempotentJob, isRedisConfigured, QUEUE_NAMES } from "@/server/queue";
import type { ScheduledMessage } from "@/types/modules";
import {
  createScheduledMessageRecord,
  findScheduledByIdempotencyKey,
  findScheduledMessageByIdForOrg,
  listScheduledMessagesPaginated,
  updateScheduledMessageRecord,
  type ScheduledMessageFullRow,
} from "../repositories/scheduled.repository";
import type {
  CreateScheduledMessageInput,
  GetScheduledMessagesQueryInput,
  UpdateScheduledMessageInput,
} from "../schemas/scheduled.schema";
import type {
  PaginatedScheduledMessagesResult,
  ScheduledMessageDTO,
  ScheduledMessageStatusCode,
  ScheduledReadiness,
} from "../types/scheduled.types";
import {
  formatUtcInTimezone,
  localDateTimeInTimezoneToUtc,
} from "./timezone.helpers";

function mapStatusToUi(
  status: ScheduledMessageStatusCode
): ScheduledMessage["status"] {
  switch (status) {
    case "PENDING":
    case "SCHEDULED":
      return "Upcoming";
    case "QUEUED":
      return "Queued";
    case "PROCESSING":
      return "Processing";
    case "SENT":
      return "Sent";
    case "DELIVERED":
      return "Delivered";
    case "READ":
      return "Read";
    case "FAILED":
      return "Failed";
    case "CANCELLED":
      return "Cancelled";
    case "DRAFT":
    default:
      return "Draft";
  }
}

export function mapScheduledRowToDTO(
  row: ScheduledMessageFullRow
): ScheduledMessageDTO {
  const local = formatUtcInTimezone(row.scheduledAt, row.timezone);
  const accPhone =
    row.whatsappAccount?.phoneNumbers[0]?.displayPhoneNumber ?? null;
  const whatsappAccountLabel = row.whatsappAccount
    ? accPhone
      ? `${row.whatsappAccount.businessName} (${accPhone})`
      : row.whatsappAccount.businessName
    : null;

  return {
    id: row.id,
    organizationId: row.organizationId,
    whatsappAccountId: row.whatsappAccountId,
    whatsappAccountLabel,
    contactId: row.contactId,
    groupId: row.groupId,
    recipientName:
      row.contact?.fullName ?? row.group?.name ?? "Selected Contact",
    phoneNumber: row.contact?.normalizedPhoneNumber ?? "—",
    messageType: row.messageType as ScheduledMessageDTO["messageType"],
    templateId: row.templateId,
    templateName: row.template?.name ?? null,
    content: row.content,
    variableMappings: (row.variableMappings ?? {}) as Record<string, string>,
    scheduledAt: row.scheduledAt.toISOString(),
    scheduledDate: local.date,
    scheduledTime: local.time,
    timezone: row.timezone,
    status: row.status as ScheduledMessageStatusCode,
    idempotencyKey: row.idempotencyKey,
    metaMessageId: row.metaMessageId,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    attemptCount: row.attemptCount,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    failedAt: row.failedAt ? row.failedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    internalNotes: row.internalNotes ?? "",
    createdByName: row.createdBy?.name ?? "Workspace Member",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapScheduledDTOToUi(dto: ScheduledMessageDTO): ScheduledMessage {
  return {
    id: dto.id,
    recipientType: dto.groupId ? "group" : "contact",
    contactId: dto.contactId ?? undefined,
    groupId: dto.groupId ?? undefined,
    recipientName: dto.recipientName,
    phoneNumber: dto.phoneNumber,
    messageType: dto.messageType === "TEMPLATE" ? "Template" : "Session Reply",
    templateId: dto.templateId ?? undefined,
    templateName: dto.templateName ?? undefined,
    variableMappings: dto.variableMappings,
    messagePreview: dto.content,
    scheduledDate: dto.scheduledDate,
    scheduledTime: dto.scheduledTime,
    timezone: dto.timezone,
    status: mapStatusToUi(dto.status),
    createdBy: dto.createdByName,
    internalNotes: dto.internalNotes,
    activities: [
      ...(dto.errorMessage
        ? [
            {
              id: `err-${dto.id}`,
              title: `Failure (${dto.errorCode ?? "ERROR"})`,
              description: dto.errorMessage,
              timestamp: dto.failedAt ?? dto.updatedAt,
            },
          ]
        : []),
      {
        id: `init-${dto.id}`,
        title: `Scheduled (${dto.status})`,
        description: `${dto.scheduledDate} ${dto.scheduledTime} (${dto.timezone})`,
        timestamp: dto.createdAt,
      },
    ],
  };
}

export async function getScheduledReadiness(
  organizationId: string,
  whatsappAccountId?: string | null
): Promise<ScheduledReadiness> {
  const creds = await resolveWabaTemplateCredentials(
    organizationId,
    whatsappAccountId
  );
  const redisConfigured = isRedisConfigured();

  let reason: string | null = null;
  if (!creds.configured) {
    reason =
      creds.error ??
      "Meta Cloud API credentials unavailable. You may save Drafts and configure WABA credentials before scheduling live messages.";
  } else if (!redisConfigured) {
    reason =
      "REDIS_URL is required for BullMQ delayed job scheduling. Save Drafts now or configure Redis to schedule.";
  }

  return {
    metaConfigured: creds.configured,
    redisConfigured,
    canScheduleLive: creds.configured && redisConfigured,
    reason,
  };
}

function buildScheduledIdempotencyKey(params: {
  organizationId: string;
  contactId: string;
  templateId: string | null;
  scheduledAtIso: string;
  salt?: string;
}): string {
  const base = `sched:${params.organizationId}:${params.contactId}:${params.templateId ?? "text"}:${params.scheduledAtIso}`;
  return params.salt ? `${base}:${params.salt}` : base;
}

async function enqueueDelayedScheduledJob(
  scheduledMessageId: string,
  scheduledAt: Date,
  attemptSuffix = ""
) {
  const delayMs = Math.max(0, scheduledAt.getTime() - Date.now());
  return enqueueIdempotentJob(
    QUEUE_NAMES.SCHEDULED_MESSAGES,
    "send-scheduled-message",
    { scheduledMessageId },
    `schedmsg:${scheduledMessageId}${attemptSuffix}`,
    { delay: delayMs }
  );
}

export async function getScheduledMessagesForSession(
  ctx: AuthSessionContext,
  filters: GetScheduledMessagesQueryInput
): Promise<PaginatedScheduledMessagesResult> {
  const [{ rows, totalCount, kpis }, readiness] = await Promise.all([
    listScheduledMessagesPaginated(ctx.organizationId, filters),
    getScheduledReadiness(ctx.organizationId),
  ]);

  const items = rows.map(mapScheduledRowToDTO);
  return {
    items,
    uiItems: items.map(mapScheduledDTOToUi),
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / filters.pageSize)),
    kpis,
    readiness,
  };
}

export async function getScheduledMessageByIdForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{
  item: ScheduledMessageDTO;
  ui: ScheduledMessage;
  readiness: ScheduledReadiness;
}> {
  const row = await findScheduledMessageByIdForOrg(ctx.organizationId, id);
  if (!row) {
    throw new Error("Scheduled message not found in active workspace.");
  }
  const item = mapScheduledRowToDTO(row);
  const readiness = await getScheduledReadiness(
    ctx.organizationId,
    row.whatsappAccountId
  );
  return { item, ui: mapScheduledDTOToUi(item), readiness };
}

export async function createScheduledMessageForSession(
  ctx: AuthSessionContext,
  input: CreateScheduledMessageInput
): Promise<{ item: ScheduledMessageDTO; ui: ScheduledMessage }> {
  const contact = await prisma.contact.findFirst({
    where: {
      id: input.contactId,
      organizationId: ctx.organizationId,
      deletedAt: null,
    },
    include: {
      consents: {
        where: { channel: "WHATSAPP" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
  if (!contact) {
    throw new Error("Selected contact not found in active workspace.");
  }

  const consent = contact.consents[0]?.status;
  if (consent === "OPTED_OUT") {
    throw new Error(
      `Contact "${contact.fullName}" has opted out of WhatsApp messages.`
    );
  }

  const scheduledAtUtc = localDateTimeInTimezoneToUtc(
    input.scheduledDate,
    input.scheduledTime,
    input.timezone
  );
  if (!input.saveAsDraft && scheduledAtUtc.getTime() < Date.now() - 30_000) {
    throw new Error("Scheduled date and time cannot be in the past.");
  }

  let resolvedContent = input.content.trim();
  const targetAccountId = input.whatsappAccountId ?? null;

  if (input.messageType === "TEMPLATE") {
    if (!input.templateId) {
      throw new Error("Select an approved template.");
    }
    const tpl = await prisma.messageTemplate.findFirst({
      where: { id: input.templateId, organizationId: ctx.organizationId },
      select: {
        id: true,
        name: true,
        body: true,
        status: true,
        whatsappAccountId: true,
        category: true,
      },
    });
    if (!tpl) {
      throw new Error("Selected template was not found.");
    }
    if (!input.saveAsDraft && tpl.status !== "APPROVED") {
      throw new Error(
        `Template "${tpl.name}" is ${tpl.status}. Live scheduled messages require an APPROVED template.`
      );
    }
    if (
      targetAccountId &&
      tpl.whatsappAccountId &&
      tpl.whatsappAccountId !== targetAccountId
    ) {
      throw new Error(
        "Selected template belongs to a different WhatsApp Business Account."
      );
    }
    if (!input.saveAsDraft && tpl.category === "MARKETING" && consent !== "OPTED_IN") {
      throw new Error(
        `Marketing templates require explicit WhatsApp OPTED_IN consent for "${contact.fullName}".`
      );
    }
    if (!resolvedContent) {
      resolvedContent = tpl.body;
    }
  } else {
    if (!input.saveAsDraft) {
      const conv = await prisma.conversation.findFirst({
        where: { organizationId: ctx.organizationId, contactId: contact.id },
        orderBy: { lastIncomingMessageAt: "desc" },
        select: { lastIncomingMessageAt: true },
      });
      if (!isServiceWindowActive(conv?.lastIncomingMessageAt ?? null)) {
        throw new Error(
          "24-hour customer service window is closed for this contact. Use an approved WhatsApp template instead."
        );
      }
    }
  }

  if (!input.saveAsDraft) {
    const readiness = await getScheduledReadiness(
      ctx.organizationId,
      targetAccountId
    );
    if (!readiness.canScheduleLive) {
      throw new Error(
        readiness.reason ??
          "Meta Cloud API credentials and REDIS_URL are required to schedule live messages."
      );
    }
  }

  const idempotencyKey = buildScheduledIdempotencyKey({
    organizationId: ctx.organizationId,
    contactId: contact.id,
    templateId: input.templateId ?? null,
    scheduledAtIso: scheduledAtUtc.toISOString(),
  });
  const duplicate = await findScheduledByIdempotencyKey(idempotencyKey);
  if (duplicate) {
    throw new Error(
      "Duplicate schedule prevented: a message with the same contact, template, and timestamp already exists."
    );
  }

  const initialStatus: ScheduledMessageStatus = input.saveAsDraft
    ? "DRAFT"
    : "SCHEDULED";

  const created = await createScheduledMessageRecord({
    organizationId: ctx.organizationId,
    whatsappAccountId: targetAccountId,
    contactId: contact.id,
    messageType: input.messageType as ScheduledMessageType,
    templateId: input.templateId ?? null,
    content: resolvedContent,
    variableMappings: input.variableMappings ?? {},
    scheduledAt: scheduledAtUtc,
    timezone: input.timezone,
    status: initialStatus,
    idempotencyKey,
    internalNotes: input.internalNotes?.trim() || null,
    createdById: ctx.userId,
  });

  if (initialStatus === "SCHEDULED") {
    await enqueueDelayedScheduledJob(created.id, scheduledAtUtc);
  }

  await recordActivityLog(ctx, {
    module: "Scheduled Messages",
    category: "Campaigns",
    action: "CREATED",
    entityType: "ScheduledMessage",
    entityId: created.id,
    affectedResource: contact.fullName,
    description: `${initialStatus === "DRAFT" ? "Saved draft" : "Scheduled"} ${input.messageType} message for ${input.scheduledDate} ${input.scheduledTime} (${input.timezone})`,
  });

  const item = mapScheduledRowToDTO(created);
  return { item, ui: mapScheduledDTOToUi(item) };
}

export async function updateScheduledMessageForSession(
  ctx: AuthSessionContext,
  input: UpdateScheduledMessageInput
): Promise<{ item: ScheduledMessageDTO; ui: ScheduledMessage }> {
  const existing = await findScheduledMessageByIdForOrg(
    ctx.organizationId,
    input.id
  );
  if (!existing) {
    throw new Error("Scheduled message not found in active workspace.");
  }

  if (
    existing.status !== "DRAFT" &&
    existing.status !== "PENDING" &&
    existing.status !== "SCHEDULED"
  ) {
    throw new Error(
      `Only DRAFT or pending SCHEDULED messages can be edited (current: ${existing.status}).`
    );
  }

  const nextTz = input.timezone ?? existing.timezone;
  const existingLocal = formatUtcInTimezone(existing.scheduledAt, nextTz);
  const nextDate = input.scheduledDate ?? existingLocal.date;
  const nextTime = input.scheduledTime ?? existingLocal.time;
  const nextScheduledAt = localDateTimeInTimezoneToUtc(
    nextDate,
    nextTime,
    nextTz
  );

  const promotingToScheduled =
    input.scheduleNow === true || existing.status !== "DRAFT";

  if (promotingToScheduled && nextScheduledAt.getTime() < Date.now() - 30_000) {
    throw new Error("Scheduled date and time cannot be in the past.");
  }

  if (promotingToScheduled) {
    const readiness = await getScheduledReadiness(
      ctx.organizationId,
      input.whatsappAccountId ?? existing.whatsappAccountId
    );
    if (!readiness.canScheduleLive) {
      throw new Error(
        readiness.reason ??
          "Meta Cloud API credentials and REDIS_URL are required to schedule live messages."
      );
    }
  }

  const updated = await updateScheduledMessageRecord({
    id: existing.id,
    whatsappAccountId: input.whatsappAccountId,
    contactId: input.contactId,
    messageType: input.messageType as ScheduledMessageType | undefined,
    templateId: input.templateId,
    content: input.content,
    variableMappings: input.variableMappings,
    scheduledAt: nextScheduledAt,
    timezone: nextTz,
    status: input.scheduleNow ? "SCHEDULED" : undefined,
    internalNotes: input.internalNotes,
  });

  if (updated.status === "SCHEDULED" || updated.status === "PENDING") {
    await enqueueDelayedScheduledJob(
      updated.id,
      nextScheduledAt,
      `:upd:${Date.now()}`
    );
  }

  await recordActivityLog(ctx, {
    module: "Scheduled Messages",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "ScheduledMessage",
    entityId: updated.id,
    description: `Updated scheduled message (${updated.status})`,
  });

  const item = mapScheduledRowToDTO(updated);
  return { item, ui: mapScheduledDTOToUi(item) };
}

export async function cancelScheduledMessageForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ status: "CANCELLED" }> {
  const existing = await findScheduledMessageByIdForOrg(ctx.organizationId, id);
  if (!existing) {
    throw new Error("Scheduled message not found.");
  }

  if (
    existing.status !== "DRAFT" &&
    existing.status !== "PENDING" &&
    existing.status !== "SCHEDULED" &&
    existing.status !== "QUEUED"
  ) {
    throw new Error(
      `Cannot cancel scheduled message in status ${existing.status}.`
    );
  }

  await prisma.scheduledMessage.updateMany({
    where: {
      id: existing.id,
      organizationId: ctx.organizationId,
      status: { in: ["DRAFT", "PENDING", "SCHEDULED", "QUEUED"] },
    },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
    },
  });

  await recordActivityLog(ctx, {
    module: "Scheduled Messages",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "ScheduledMessage",
    entityId: existing.id,
    description: "Cancelled scheduled message prior to execution",
  });

  return { status: "CANCELLED" };
}

export async function duplicateScheduledMessageForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ item: ScheduledMessageDTO; ui: ScheduledMessage }> {
  const source = await findScheduledMessageByIdForOrg(ctx.organizationId, id);
  if (!source || !source.contactId) {
    throw new Error("Source scheduled message not found.");
  }

  const nextTime = new Date(Math.max(Date.now() + 3600_000, source.scheduledAt.getTime() + 86_400_000));
  const created = await createScheduledMessageRecord({
    organizationId: ctx.organizationId,
    whatsappAccountId: source.whatsappAccountId,
    contactId: source.contactId,
    messageType: source.messageType,
    templateId: source.templateId,
    content: source.content,
    variableMappings: (source.variableMappings ?? {}) as Record<string, string>,
    scheduledAt: nextTime,
    timezone: source.timezone,
    status: "DRAFT",
    idempotencyKey: buildScheduledIdempotencyKey({
      organizationId: ctx.organizationId,
      contactId: source.contactId,
      templateId: source.templateId,
      scheduledAtIso: nextTime.toISOString(),
      salt: `copy:${Date.now()}`,
    }),
    internalNotes: source.internalNotes,
    createdById: ctx.userId,
  });

  await recordActivityLog(ctx, {
    module: "Scheduled Messages",
    category: "Campaigns",
    action: "CREATED",
    entityType: "ScheduledMessage",
    entityId: created.id,
    description: "Duplicated scheduled message as DRAFT",
  });

  const item = mapScheduledRowToDTO(created);
  return { item, ui: mapScheduledDTOToUi(item) };
}

export async function retryScheduledMessageForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ status: ScheduledMessageStatusCode }> {
  const existing = await findScheduledMessageByIdForOrg(ctx.organizationId, id);
  if (!existing) {
    throw new Error("Scheduled message not found in active workspace.");
  }
  if (existing.status !== "FAILED") {
    throw new Error("Only FAILED scheduled messages can be retried.");
  }

  const readiness = await getScheduledReadiness(
    ctx.organizationId,
    existing.whatsappAccountId
  );
  if (!readiness.canScheduleLive) {
    throw new Error(
      readiness.reason ??
        "Meta Cloud API credentials and REDIS_URL are required to retry dispatch."
    );
  }

  await prisma.scheduledMessage.update({
    where: { id: existing.id },
    data: {
      status: "QUEUED",
      errorCode: null,
      errorMessage: null,
      failedAt: null,
    },
  });

  await enqueueDelayedScheduledJob(
    existing.id,
    new Date(),
    `:retry:${Date.now()}`
  );

  await recordActivityLog(ctx, {
    module: "Scheduled Messages",
    category: "Campaigns",
    action: "SENT",
    entityType: "ScheduledMessage",
    entityId: existing.id,
    description: "Re-queued failed scheduled message for retry",
  });

  return { status: "QUEUED" };
}
