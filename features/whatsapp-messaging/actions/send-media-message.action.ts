"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { sendMediaMessageSchema } from "../schemas/messaging.schema";
import { sendMediaMessageForSession } from "../services/message.server.service";

export async function sendMediaMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendMediaMessageSchema,
    input,
    rateLimitKey: "inbox:send-media",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return sendMediaMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
