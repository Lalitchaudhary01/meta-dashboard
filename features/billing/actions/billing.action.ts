"use server";

import { revalidatePath } from "next/cache";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { billingInfoSchema, usageAlertsSchema } from "../schemas/billing.schema";

export async function updateBillingProfileAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "billing.manage",
    schema: billingInfoSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.billingProfile.upsert({
        where: { organizationId: ctx.organizationId },
        update: {
          billingContact: parsed.billingContact,
          billingEmail: parsed.billingEmail,
          businessName: parsed.businessName,
          address: parsed.billingAddress,
          country: parsed.country,
          currency: parsed.currency,
        },
        create: {
          organizationId: ctx.organizationId,
          billingContact: parsed.billingContact,
          billingEmail: parsed.billingEmail,
          businessName: parsed.businessName,
          address: parsed.billingAddress,
          country: parsed.country,
          currency: parsed.currency,
        },
      });

      await recordActivityLog(ctx, {
        module: "Billing & Usage",
        category: "Settings",
        action: "UPDATED",
        entityType: "BillingProfile",
        description: `Updated billing profile (${parsed.billingEmail})`,
      });

      revalidatePath("/dashboard/billing");
      return { saved: true };
    },
  });
}

export async function updateUsageAlertsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "billing.manage",
    schema: usageAlertsSchema,
    input,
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

      revalidatePath("/dashboard/billing");
      return { saved: true };
    },
  });
}

