"use server";

import { revalidatePath } from "next/cache";

import { runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { usageAlertsSchema } from "../schemas/billing.schema";

export async function updateUsageAlertsAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "billing.manage",
    schema: usageAlertsSchema,
    input,
    rateLimitKey: "billing:alerts:update",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      await prisma.usageAlert.upsert({
        where: {
          organizationId_alertType: {
            organizationId: ctx.organizationId,
            alertType: "MONTHLY_MESSAGES",
          },
        },
        update: {
          threshold: parsed.monthlyMessageThreshold,
          warningPercent: parsed.warningPercent,
          emailAlerts: parsed.emailAlerts,
          inAppAlerts: parsed.inAppAlerts,
        },
        create: {
          organizationId: ctx.organizationId,
          alertType: "MONTHLY_MESSAGES",
          threshold: parsed.monthlyMessageThreshold,
          warningPercent: parsed.warningPercent,
          emailAlerts: parsed.emailAlerts,
          inAppAlerts: parsed.inAppAlerts,
        },
      });

      return { saved: true };
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/billing");
  }
  return res;
}
