"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { sendTextMessageSchema } from "../schemas/messaging.schema";
import { sendTextMessageForSession } from "../services/message.server.service";

export async function sendTextMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendTextMessageSchema,
    input,
    rateLimitKey: "inbox:send-text",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      return sendTextMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
