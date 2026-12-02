"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { retryMessageSchema } from "../schemas/messaging.schema";
import { retryFailedMessageForSession } from "../services/message.server.service";

export async function retryMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: retryMessageSchema,
    input,
    rateLimitKey: "inbox:retry",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return retryFailedMessageForSession(ctx, parsed.messageId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
