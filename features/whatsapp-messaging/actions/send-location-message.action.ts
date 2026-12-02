"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { sendLocationMessageSchema } from "../schemas/messaging.schema";
import { sendLocationMessageForSession } from "../services/message.server.service";

export async function sendLocationMessageAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "inbox.messages.send",
    schema: sendLocationMessageSchema,
    input,
    rateLimitKey: "inbox:send-location",
    maxRequestsPerMinute: 60,
    handler: async (ctx, parsed) => {
      return sendLocationMessageForSession(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/inbox");
  }
  return res;
}
