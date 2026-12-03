"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions/rbac";
import { getReportDataQuerySchema } from "../schemas/analytics.schema";
import { getReportDataForSession } from "../services/analytics.server.service";

export async function getReportDataAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "analytics.view",
    schema: getReportDataQuerySchema,
    input,
    rateLimitKey: "analytics:report-data",
    maxRequestsPerMinute: 120,
    handler: async (ctx, parsed) => {
      if (
        (parsed.reportType === "MESSAGES" ||
          parsed.reportType === "CAMPAIGNS") &&
        !hasPermission(ctx.permissions, "reports.analytics.view")
      ) {
        throw new Error(
          "Viewing message or campaign reports requires reports.analytics.view permission."
        );
      }
      if (
        parsed.reportType === "TEAM" &&
        !hasPermission(ctx.permissions, "reports.team.view")
      ) {
        throw new Error(
          "Viewing team performance reports requires reports.team.view permission."
        );
      }
      return getReportDataForSession(ctx, parsed);
    },
  });
}
