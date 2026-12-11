import { NextRequest } from "next/server";
import { z } from "zod";

import { mapZodFieldErrors } from "@/lib/auth";
import {
  createContactInputSchema,
  getContactsQuerySchema,
} from "@/features/contacts/schemas/contact.schema";
import {
  createContactForSession,
  getContactByIdForSession,
  getContactsForSession,
} from "@/features/contacts/services/contact.server.service";
import {
  apiJsonError,
  apiJsonSuccess,
  handlePublicApiRequest,
} from "@/features/api-webhooks/services/public-api.service";

const restCreateContactSchema = createContactInputSchema.extend({
  email: z.string().trim().email().or(z.literal("")).optional().default(""),
  company: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(60).optional().default(""),
  country: z.string().trim().max(60).optional().default(""),
  tagsText: z.string().trim().optional().default(""),
  groupIds: z.array(z.string().uuid()).optional().default([]),
  optInStatus: z.enum(["opted_in", "pending", "opted_out"]).optional().default("pending"),
  optInSource: z.string().trim().min(2).optional().default("REST API v1"),
  notes: z.string().trim().max(500).optional().default(""),
});

export async function GET(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "contacts.read",
    endpointLabel: "/api/v1/contacts",
    handler: async ({ requestId, sessionContext }) => {
      const { searchParams } = new URL(request.url);
      const parsed = getContactsQuerySchema.safeParse({
        page: searchParams.get("page") ? Number(searchParams.get("page")) : undefined,
        pageSize: searchParams.get("pageSize")
          ? Number(searchParams.get("pageSize"))
          : undefined,
        search: searchParams.get("search") ?? undefined,
        groupId: searchParams.get("groupId") ?? undefined,
        tag: searchParams.get("tag") ?? undefined,
        optInStatus: searchParams.get("optInStatus") ?? undefined,
        leadStatus: searchParams.get("leadStatus") ?? undefined,
        sortBy: searchParams.get("sortBy") ?? undefined,
        sortDir: searchParams.get("sortDir") ?? undefined,
      });

      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Invalid contact list query parameters.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const result = await getContactsForSession(sessionContext, parsed.data);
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

export async function POST(request: NextRequest) {
  return handlePublicApiRequest({
    request,
    requiredScope: "contacts.write",
    endpointLabel: "/api/v1/contacts",
    parseJsonBody: true,
    handler: async ({ requestId, sessionContext, body }) => {
      const parsed = restCreateContactSchema.safeParse(body);
      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Invalid contact payload.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      const created = await createContactForSession(sessionContext, parsed.data);
      const contact = await getContactByIdForSession(sessionContext, created.id);
      return apiJsonSuccess({
        requestId,
        status: 201,
        data: contact,
      });
    },
  });
}
