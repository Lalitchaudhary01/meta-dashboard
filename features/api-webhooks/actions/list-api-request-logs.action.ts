"use server";

import { z } from "zod";

import { AuthorizationError, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { ApiRequestLogDTO } from "../types/developers.types";

const listLogsQuerySchema = z.object({
  method: z.enum(["ALL", "GET", "POST", "PATCH", "DELETE"]).optional().default("ALL"),
  statusBucket: z.enum(["ALL", "SUCCESS", "ERROR"]).optional().default("ALL"),
  search: z.string().trim().max(120).optional().default(""),
  limit: z.number().int().min(1).max(200).optional().default(100),
});

export async function listApiRequestLogsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    schema: listLogsQuerySchema.optional().default({
      method: "ALL",
      statusBucket: "ALL",
      search: "",
      limit: 100,
    }),
    input,
    handler: async (ctx, parsed): Promise<ApiRequestLogDTO[]> => {
      if (
        !hasPermission(ctx.permissions, "integrations.api.manage") &&
        !hasPermission(ctx.permissions, "integrations.api.view")
      ) {
        throw new AuthorizationError(
          "FORBIDDEN",
          "You lack permission to inspect API request logs."
        );
      }

      const q = parsed.search.trim();
      const rows = await prisma.apiRequestLog.findMany({
        where: {
          organizationId: ctx.organizationId,
          ...(parsed.method !== "ALL" ? { method: parsed.method } : {}),
          ...(parsed.statusBucket === "SUCCESS"
            ? { statusCode: { gte: 200, lt: 400 } }
            : parsed.statusBucket === "ERROR"
              ? { statusCode: { gte: 400 } }
              : {}),
          ...(q
            ? {
                OR: [
                  { requestId: { contains: q, mode: "insensitive" } },
                  { endpoint: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: parsed.limit,
      });

      return rows.map((l) => ({
        id: l.id,
        apiKeyId: l.apiKeyId,
        requestId: l.requestId,
        method: l.method,
        endpoint: l.endpoint,
        statusCode: l.statusCode,
        durationMs: l.durationMs,
        errorDetails: l.errorDetails,
        createdAt: l.createdAt.toISOString(),
      }));
    },
  });
}
