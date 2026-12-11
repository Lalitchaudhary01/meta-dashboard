import { NextRequest } from "next/server";
import { z } from "zod";

import { getTemplateByIdForSession } from "@/features/templates/services/template.server.service";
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
    requiredScope: "templates.read",
    endpointLabel: "/api/v1/templates/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Template ID must be a valid UUID.",
        });
      }

      const result = await getTemplateByIdForSession(sessionContext, id);
      if (result.template.status !== "APPROVED") {
        return apiJsonError({
          requestId,
          status: 404,
          code: "NOT_FOUND",
          message: "Approved template not found in active workspace.",
        });
      }
      return apiJsonSuccess({ requestId, data: result.template });
    },
  });
}
