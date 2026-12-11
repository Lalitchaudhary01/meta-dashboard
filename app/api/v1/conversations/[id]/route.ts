import { NextRequest } from "next/server";
import { z } from "zod";

import { getConversationByIdForSession } from "@/features/conversations/services/conversation.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

const uuidSchema = z.string().uuid();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handlePublicApiRequest({
    request,
    requiredScope: "conversations.read",
    endpointLabel: "/api/v1/conversations/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Conversation ID must be a valid UUID.",
        });
      }

      const conversation = await getConversationByIdForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: conversation });
    },
  });
}
