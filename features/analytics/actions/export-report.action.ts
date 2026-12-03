"use server";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions/rbac";
import { exportReportInputSchema } from "../schemas/analytics.schema";
import { exportReportForSession } from "../services/analytics.server.service";

export async function exportReportAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "reports.export",
    schema: exportReportInputSchema,
    input,
    rateLimitKey: "analytics:export",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      if (
        (parsed.reportType === "MESSAGES" ||
          parsed.reportType === "CAMPAIGNS") &&
        !hasPermission(ctx.permissions, "reports.analytics.view")
      ) {
        throw new Error(
          "Exporting message or campaign reports requires reports.analytics.view permission."
        );
      }
      const exported = await exportReportForSession(ctx, parsed);

      await recordActivityLog(ctx, {
        module: "Analytics",
        action: "CREATED",
        entityType: "Report",
        affectedResource: exported.fileName,
        description: `Exported ${parsed.reportType} report (${parsed.format.toUpperCase()}, ${exported.rowCount} rows)`,
      });

      return exported;
    },
  });
}
