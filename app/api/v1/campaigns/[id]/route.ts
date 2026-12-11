import { NextRequest } from "next/server";
import { z } from "zod";

import { getCampaignByIdForSession } from "@/features/campaigns/services/campaign.server.service";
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
    requiredScope: "campaigns.read",
    endpointLabel: "/api/v1/campaigns/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Campaign ID must be a valid UUID.",
        });
      }

      const result = await getCampaignByIdForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: result.campaign });
    },
  });
}
