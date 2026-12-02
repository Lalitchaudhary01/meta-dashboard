"use server";

import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const rangeSchema = z.object({
  days: z.number().int().min(1).max(365).default(30),
});

export async function getAnalyticsSummaryAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: rangeSchema,
    input,
    handler: async (ctx, parsed) => {
      const since = new Date(
        Date.now() - parsed.days * 24 * 60 * 60 * 1000
      );

      const [
        totalContacts,
        totalMessages,
        deliveredMessages,
        readMessages,
        failedMessages,
        dailySeries,
      ] = await Promise.all([
        prisma.contact.count({
          where: { organizationId: ctx.organizationId, deletedAt: null },
        }),
        prisma.message.count({
          where: {
            organizationId: ctx.organizationId,
            createdAt: { gte: since },
          },
        }),
        prisma.message.count({
          where: {
            organizationId: ctx.organizationId,
            status: { in: ["DELIVERED", "READ"] },
            createdAt: { gte: since },
          },
        }),
        prisma.message.count({
          where: {
            organizationId: ctx.organizationId,
            status: "READ",
            createdAt: { gte: since },
          },
        }),
        prisma.message.count({
          where: {
            organizationId: ctx.organizationId,
            status: "FAILED",
            createdAt: { gte: since },
          },
        }),
        prisma.dailyAnalytics.findMany({
          where: {
            organizationId: ctx.organizationId,
            date: { gte: since },
          },
          orderBy: { date: "asc" },
        }),
      ]);

      return {
        totalContacts,
        totalMessages,
        deliveredMessages,
        readMessages,
        failedMessages,
        dailySeries,
      };
    },
  });
}

