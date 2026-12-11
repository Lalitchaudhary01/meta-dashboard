import { ConversationPriority, ConversationStatus } from "@prisma/client";

import { isServiceWindowActive } from "@/features/inbox/services/service-window.helpers";
import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dispatchWorkflowTriggerEvent } from "@/server/queue/workflow-execution.service";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import type { InboxMessage } from "@/types/crm";
import {
  assignConversationRecord,
  createConversationInternalNote,
  findConversationDetailById,
  listConversationsByOrg,
  updateConversationStatusRecord,
  updateConversationUnreadCount,
  upsertOrDeleteConversationLabel,
  type ConversationDetailRow,
} from "../repositories/conversation.repository";
import type {
  AddInternalNoteInput,
  AssignConversationInput,
  GetConversationsInput,
  ManageConversationLabelInput,
  MarkConversationReadInput,
  OpenOrCreateConversationInput,
  UpdateConversationStatusInput,
} from "../schemas/conversation.schema";
import type {
  ConversationDetailDTO,
  PaginatedConversationsResult,
} from "../types/conversation.types";

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(d);
}

function mapConversationRowToDTO(row: ConversationDetailRow): ConversationDetailDTO {
  const windowOpen = isServiceWindowActive(row.lastIncomingMessageAt);
  return {
    id: row.id,
    organizationId: row.organizationId,
    contactId: row.contactId,
    whatsappAccountId: row.whatsappAccountId,
    whatsappPhoneDisplay:
      row.whatsappAccount?.phoneNumbers[0]?.displayPhoneNumber ?? null,
    assignedToId: row.assignedToId,
    assignedToName: row.assignedTo?.name ?? null,
    status: row.status.toLowerCase() as ConversationDetailDTO["status"],
    priority: row.priority.toLowerCase() as ConversationDetailDTO["priority"],
    unreadCount: row.unreadCount,
    lastIncomingMessageAt: row.lastIncomingMessageAt
      ? row.lastIncomingMessageAt.toISOString()
      : null,
    serviceWindowExpiresAt: row.serviceWindowExpiresAt
      ? row.serviceWindowExpiresAt.toISOString()
      : null,
    isServiceWindowOpen: windowOpen,
    lastMessagePreview: row.lastMessagePreview ?? "",
    lastMessageAt: row.lastMessageAt ? row.lastMessageAt.toISOString() : null,
    contact: {
      id: row.contact.id,
      name: row.contact.fullName,
      phone: row.contact.phoneNumber,
      email: row.contact.email,
      countryCode: row.contact.countryCode,
      status: row.contact.status,
    },
    labels: row.labels.map((l) => ({
      id: l.id,
      label: l.label,
      color: l.color,
    })),
    internalNotes: row.internalNotes.map((n) => ({
      id: n.id,
      authorId: n.authorId,
      authorName: n.author?.name ?? "Workspace Member",
      content: n.content,
      createdAt: formatDateTime(n.createdAt),
    })),
    messages: row.messages.map((m): InboxMessage => ({
      id: m.id,
      conversationId: row.id,
      direction: m.direction === "INBOUND" ? "inbound" : "outbound",
      messageType: m.type.toLowerCase() as NonNullable<InboxMessage["messageType"]>,
      senderName:
        m.direction === "INBOUND" ? row.contact.fullName : "Workspace Agent",
      text: m.content,
      timestamp: formatDateTime(m.createdAt),
      dateLabel: formatShortDate(m.createdAt),
      status: m.status.toLowerCase() as NonNullable<InboxMessage["status"]>,
      metaMessageId: m.metaMessageId,
      errorCode: m.errorCode,
      errorMessage: m.errorMessage,
      templateName: m.template?.name,
      attachment: m.attachments[0]
        ? {
            type:
              m.attachments[0].mediaType === "IMAGE"
                ? "image"
                : m.attachments[0].mediaType === "VIDEO"
                  ? "video"
                  : m.attachments[0].mediaType === "AUDIO"
                    ? "audio"
                    : "document",
            fileName: m.attachments[0].fileName,
            fileSize: `${Math.max(1, Math.round(Number(m.attachments[0].fileSize) / 1024))} KB`,
            caption: m.attachments[0].caption ?? undefined,
            mediaUrl: m.attachments[0].storageKey,
          }
        : undefined,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            senderName:
              m.replyTo.direction === "INBOUND" ? row.contact.fullName : "Agent",
            snippet: m.replyTo.content.slice(0, 60),
          }
        : undefined,
    })),
  };
}

export async function getConversationsForSession(
  ctx: AuthSessionContext,
  input: GetConversationsInput
): Promise<PaginatedConversationsResult> {
  const { rows, totalCount } = await listConversationsByOrg(
    ctx.organizationId,
    ctx.userId,
    input
  );

  const hasMore = rows.length > input.limit;
  const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  return {
    items: pageRows.map(mapConversationRowToDTO),
    nextCursor,
    totalCount,
  };
}

export async function getConversationByIdForSession(
  ctx: AuthSessionContext,
  conversationId: string
): Promise<ConversationDetailDTO> {
  const row = await findConversationDetailById(ctx.organizationId, conversationId);
  if (!row) {
    throw new Error("Conversation not found in active workspace.");
  }
  return mapConversationRowToDTO(row);
}

export async function assignConversationForSession(
  ctx: AuthSessionContext,
  input: AssignConversationInput
) {
  let targetUserName: string | null = null;
  if (input.assignedToUserId) {
    const member = await prisma.organizationMember.findFirst({
      where: {
        organizationId: ctx.organizationId,
        userId: input.assignedToUserId,
        status: "ACTIVE",
      },
      include: { user: { select: { name: true } } },
    });
    if (!member) {
      throw new Error("Target assignee is not an active member of this workspace.");
    }
    targetUserName = member.user.name;
  }

  const updated = await assignConversationRecord({
    organizationId: ctx.organizationId,
    conversationId: input.conversationId,
    assignedToId: input.assignedToUserId,
    assignedById: ctx.userId,
  });
  if (!updated) {
    throw new Error("Conversation not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Conversations",
    action: "UPDATED",
    entityType: "Conversation",
    entityId: input.conversationId,
    description: targetUserName
      ? `Assigned conversation to ${targetUserName}`
      : "Unassigned conversation",
  });

  void dispatchWorkflowTriggerEvent({
    organizationId: ctx.organizationId,
    triggerType: "CONVERSATION_ASSIGNED",
    triggerEventId: `conv:${updated.id}:assign:${updated.assignedToId ?? "none"}:${Date.now()}`,
    conversationId: updated.id,
  }).catch(() => {});

  void dispatchConnectFlowEvent({
    organizationId: ctx.organizationId,
    eventType: "conversation.updated",
    externalEventId: `conv:${updated.id}:assign:${Date.now()}`,
    data: {
      conversationId: updated.id,
      assignedToId: updated.assignedToId,
      assignedToName: updated.assignedTo?.name ?? null,
    },
  }).catch(() => {});

  return {
    conversationId: updated.id,
    assignedToId: updated.assignedToId,
    assignedToName: updated.assignedTo?.name ?? null,
  };
}

export async function updateConversationStatusForSession(
  ctx: AuthSessionContext,
  input: UpdateConversationStatusInput
) {
  if (!input.status && !input.priority) {
    throw new Error("Provide status or priority to update.");
  }

  const updated = await updateConversationStatusRecord({
    organizationId: ctx.organizationId,
    conversationId: input.conversationId,
    status: input.status as ConversationStatus | undefined,
    priority: input.priority as ConversationPriority | undefined,
  });
  if (!updated) {
    throw new Error("Conversation not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Conversations",
    action: "UPDATED",
    entityType: "Conversation",
    entityId: updated.id,
    description: `Updated conversation${input.status ? ` status to ${input.status}` : ""}${input.priority ? ` priority to ${input.priority}` : ""}`,
  });

  if (input.status) {
    void dispatchWorkflowTriggerEvent({
      organizationId: ctx.organizationId,
      triggerType: "CONVERSATION_STATUS_CHANGED",
      triggerEventId: `conv:${updated.id}:status:${updated.status}:${Date.now()}`,
      conversationId: updated.id,
      conversationStatus: updated.status,
    }).catch(() => {});

    void dispatchConnectFlowEvent({
      organizationId: ctx.organizationId,
      eventType: "conversation.updated",
      externalEventId: `conv:${updated.id}:status:${updated.status}:${Date.now()}`,
      data: {
        conversationId: updated.id,
        status: updated.status,
        priority: updated.priority,
      },
    }).catch(() => {});
  }

  return {
    conversationId: updated.id,
    status: updated.status.toLowerCase(),
    priority: updated.priority.toLowerCase(),
  };
}

export async function markConversationReadForSession(
  ctx: AuthSessionContext,
  input: MarkConversationReadInput
) {
  const ok = await updateConversationUnreadCount({
    organizationId: ctx.organizationId,
    conversationId: input.conversationId,
    unreadCount: input.unreadCount,
  });
  if (!ok) {
    throw new Error("Conversation not found in active workspace.");
  }
  return {
    conversationId: input.conversationId,
    unreadCount: input.unreadCount,
  };
}

export async function addInternalNoteForSession(
  ctx: AuthSessionContext,
  input: AddInternalNoteInput
) {
  const created = await createConversationInternalNote({
    organizationId: ctx.organizationId,
    conversationId: input.conversationId,
    authorId: ctx.userId,
    content: input.content,
  });
  if (!created) {
    throw new Error("Conversation not found in active workspace.");
  }

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Conversations",
    action: "UPDATED",
    entityType: "Conversation",
    entityId: input.conversationId,
    description: "Added internal note to conversation",
  });

  return {
    id: created.id,
    authorId: created.authorId,
    authorName: created.author?.name ?? ctx.userName,
    content: created.content,
    createdAt: formatDateTime(created.createdAt),
  };
}

export async function manageConversationLabelForSession(
  ctx: AuthSessionContext,
  input: ManageConversationLabelInput
) {
  const result = await upsertOrDeleteConversationLabel({
    organizationId: ctx.organizationId,
    conversationId: input.conversationId,
    label: input.label,
    color: input.color,
    operation: input.operation,
  });
  if (!result) {
    throw new Error("Conversation not found in active workspace.");
  }

  return result;
}

export async function openOrCreateConversationForSession(
  ctx: AuthSessionContext,
  input: OpenOrCreateConversationInput
) {
  const contact = await prisma.contact.findFirst({
    where: { id: input.contactId, organizationId: ctx.organizationId },
    select: { id: true, fullName: true },
  });
  if (!contact) {
    throw new Error("Contact not found in active workspace.");
  }

  const existing = await prisma.conversation.findFirst({
    where: { organizationId: ctx.organizationId, contactId: input.contactId },
    orderBy: { updatedAt: "desc" },
  });
  if (existing) {
    if (existing.status === "ARCHIVED") {
      await prisma.conversation.update({
        where: { id: existing.id },
        data: { status: "OPEN" },
      });
    }
    return { conversationId: existing.id, created: false };
  }

  let resolvedAccountId = input.whatsappAccountId ?? null;
  if (!resolvedAccountId) {
    const primaryAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        organizationId: ctx.organizationId,
        status: { in: ["CONNECTED", "PENDING_SETUP", "REQUIRES_ATTENTION"] },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    resolvedAccountId = primaryAccount?.id ?? null;
  }

  const created = await prisma.conversation.create({
    data: {
      organizationId: ctx.organizationId,
      contactId: input.contactId,
      whatsappAccountId: resolvedAccountId,
      status: "OPEN",
      priority: "NORMAL",
      lastMessagePreview: "Conversation opened",
    },
  });

  await recordActivityLog(ctx, {
    module: "WhatsApp Inbox",
    category: "Conversations",
    action: "CREATED",
    entityType: "Conversation",
    entityId: created.id,
    description: `Started conversation with ${contact.fullName}`,
  });

  return { conversationId: created.id, created: true };
}
