import { NextRequest } from "next/server";

import { mapZodFieldErrors } from "@/lib/auth";
import { getTemplatesQuerySchema } from "@/features/templates/schemas/template.schema";
import { getTemplatesForSession } from "@/features/templates/services/template.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

export async function GET(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "templates.read",
    endpointLabel: "/api/v1/templates",
    handler: async ({ requestId, sessionContext }) => {
      const { searchParams } = new URL(request.url);
      // Public REST API exposes Meta-approved templates by default (or filtered explicitly to APPROVED).
      const parsed = getTemplatesQuerySchema.safeParse({
        search: searchParams.get("search") ?? undefined,
        category: searchParams.get("category") ?? undefined,
        language: searchParams.get("language") ?? undefined,
        status: "APPROVED",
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
          message: "Invalid template list query parameters.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const result = await getTemplatesForSession(sessionContext, parsed.data);
      return apiJsonSuccess({
        requestId,
        data: result.items,
        meta: {
          page: result.page,
          pageSize: result.pageSize,
          total: result.totalCount,
          totalPages: result.totalPages,
        },
      });
    },
  });
}
