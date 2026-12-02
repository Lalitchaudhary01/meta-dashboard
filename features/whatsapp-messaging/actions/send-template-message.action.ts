"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { sendTemplateMessageSchema } from "../schemas/messaging.schema";
import { sendTemplateMessageForSession } from "../services/message.server.service";

export async function sendTemplateMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendTemplateMessageSchema,
    input,
    rateLimitKey: "inbox:send-template",
    maxRequestsPerMinute: 90,
    handler: async (ctx, parsed) => {
      return sendTemplateMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
