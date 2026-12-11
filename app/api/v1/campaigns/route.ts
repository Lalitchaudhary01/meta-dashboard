import { NextRequest } from "next/server";

import { mapZodFieldErrors } from "@/lib/auth";
import { getCampaignsQuerySchema } from "@/features/campaigns/schemas/campaign.schema";
import { getCampaignsForSession } from "@/features/campaigns/services/campaign.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

export async function GET(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "campaigns.read",
    endpointLabel: "/api/v1/campaigns",
    handler: async ({ requestId, sessionContext }) => {
      const { searchParams } = new URL(request.url);
      const parsed = getCampaignsQuerySchema.safeParse({
        search: searchParams.get("search") ?? undefined,
        status: searchParams.get("status") ?? undefined,
        category: searchParams.get("category") ?? undefined,
        sortBy: searchParams.get("sortBy") ?? undefined,
        sortDir: searchParams.get("sortDir") ?? undefined,
        page: searchParams.get("page") ? Number(searchParams.get("page")) : undefined,
        pageSize: searchParams.get("pageSize")
          ? Number(searchParams.get("pageSize"))
          : undefined,
      });

      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Invalid campaign query parameters.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const result = await getCampaignsForSession(sessionContext, parsed.data);
      return apiJsonSuccess({
        requestId,
        data: result.items,
        meta: {
          page: result.page,
          pageSize: result.pageSize,
          totalCount: result.totalCount,
          totalPages: result.totalPages,
        },
      });
    },
  });
}
