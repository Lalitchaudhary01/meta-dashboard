import { NextRequest } from "next/server";
import { z } from "zod";

import { getGroupByIdForSession } from "@/features/contact-groups/services/group.server.service";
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
    requiredScope: "contacts.read",
    endpointLabel: "/api/v1/groups/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Group ID must be a valid UUID.",
        });
      }

      const group = await getGroupByIdForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: group });
    },
  });
}
