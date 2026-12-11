import { NextRequest } from "next/server";

import { mapZodFieldErrors } from "@/lib/auth";
import { getGroupsQuerySchema } from "@/features/contact-groups/schemas/group.schema";
import { getGroupsForSession } from "@/features/contact-groups/services/group.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

export async function GET(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "contacts.read",
    endpointLabel: "/api/v1/groups",
    handler: async ({ requestId, sessionContext }) => {
      const { searchParams } = new URL(request.url);
      const parsed = getGroupsQuerySchema.safeParse({
        page: searchParams.get("page") ? Number(searchParams.get("page")) : undefined,
        pageSize: searchParams.get("pageSize")
          ? Number(searchParams.get("pageSize"))
          : undefined,
        search: searchParams.get("search") ?? undefined,
        type: searchParams.get("type") ?? undefined,
      });

      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Invalid group query parameters.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const result = await getGroupsForSession(sessionContext, parsed.data);
      return apiJsonSuccess({
        requestId,
        data: result.items,
        meta: {
          page: result.page,
          pageSize: result.pageSize,
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    },
  });
}
