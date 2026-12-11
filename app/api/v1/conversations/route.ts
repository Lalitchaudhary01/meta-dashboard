import { NextRequest } from "next/server";

import { mapZodFieldErrors } from "@/lib/auth";
import { getConversationsSchema } from "@/features/conversations/schemas/conversation.schema";
import { getConversationsForSession } from "@/features/conversations/services/conversation.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

export async function GET(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "conversations.read",
    endpointLabel: "/api/v1/conversations",
    handler: async ({ requestId, sessionContext }) => {
      const { searchParams } = new URL(request.url);
      const parsed = getConversationsSchema.safeParse({
        status: searchParams.get("status") ?? undefined,
        assignment: searchParams.get("assignment") ?? undefined,
        search: searchParams.get("search") ?? undefined,
        whatsappAccountId: searchParams.get("whatsappAccountId") ?? undefined,
        limit: searchParams.get("limit")
          ? Number(searchParams.get("limit"))
          : undefined,
        cursor: searchParams.get("cursor") ?? undefined,
      });

      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Invalid conversation query parameters.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const result = await getConversationsForSession(sessionContext, parsed.data);
      return apiJsonSuccess({
        requestId,
        data: result.items,
        meta: {
          nextCursor: result.nextCursor,
          totalCount: result.totalCount,
        },
      });
    },
  });
}
