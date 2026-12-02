"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import {
  assignConversationForSession,
  markConversationReadForSession,
  openOrCreateConversationForSession,
  updateConversationStatusForSession,
} from "@/features/conversations/services/conversation.server.service";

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
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.close",
    schema: updateStatusSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateConversationStatusForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}

export async function assignConversationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.assign",
    schema: assignConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      return assignConversationForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}

export async function setConversationReadStateAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: markReadSchema,
    input,
    handler: async (ctx, parsed) => {
      return markConversationReadForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}

export async function openOrCreateConversationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.conversations.view",
    schema: openOrCreateConversationSchema,
    input,
    handler: async (ctx, parsed) => {
      const created = await openOrCreateConversationForSession(ctx, parsed);
      return { id: created.conversationId };
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
