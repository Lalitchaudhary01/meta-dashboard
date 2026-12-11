import { NextRequest } from "next/server";
import { z } from "zod";

import { mapZodFieldErrors } from "@/lib/auth";
import { updateContactInputSchema } from "@/features/contacts/schemas/contact.schema";
import {
  deleteSingleContactForSession,
  getContactByIdForSession,
  updateContactForSession,
} from "@/features/contacts/services/contact.server.service";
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
    endpointLabel: "/api/v1/contacts/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Contact ID must be a valid UUID.",
        });
      }
      const contact = await getContactByIdForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: contact });
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handlePublicApiRequest({
    request,
    requiredScope: "contacts.write",
    endpointLabel: "/api/v1/contacts/:id",
    parseJsonBody: true,
    handler: async ({ requestId, sessionContext, body }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Contact ID must be a valid UUID.",
        });
      }

      const rawObj =
        body && typeof body === "object" && !Array.isArray(body)
          ? (body as Record<string, unknown>)
          : {};
      const parsed = updateContactInputSchema.safeParse({
        ...rawObj,
        id,
      });

      if (!parsed.success) {
        return apiJsonError({
          requestId,
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Invalid contact update payload.",
          details: mapZodFieldErrors(parsed.error.issues),
        });
      }

      await updateContactForSession(sessionContext, parsed.data);
      const updated = await getContactByIdForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: updated });
    },
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handlePublicApiRequest({
    request,
    requiredScope: "contacts.write",
    endpointLabel: "/api/v1/contacts/:id",
    handler: async ({ requestId, sessionContext }) => {
      if (!uuidSchema.safeParse(id).success) {
        return apiJsonError({
          requestId,
          status: 400,
          code: "INVALID_ID",
          message: "Contact ID must be a valid UUID.",
        });
      }

      const result = await deleteSingleContactForSession(sessionContext, id);
      return apiJsonSuccess({ requestId, data: result });
    },
  });
}
