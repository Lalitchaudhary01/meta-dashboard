"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { isSafeLogoDataUrlOrHttps } from "@/lib/security/url-safety";
import { prisma } from "@/lib/prisma";
import { businessInfoSchema, workspaceProfileSchema } from "../schemas/settings.schema";

const saveProfileInput = workspaceProfileSchema.extend({
  logoDataUrl: z
    .string()
    .nullable()
    .optional()
    .refine(
      (val) => isSafeLogoDataUrlOrHttps(val),
      "Logo must be a valid raster image data URL (PNG/JPEG/WebP/GIF under 512 KB) or a public HTTPS URL."
    ),
});

const regionalSchema = z.object({
  defaultLanguage: z.string().min(2),
  timezone: z.string().min(2),
  dateFormat: z.string().min(2),
  timeFormat: z.enum(["12h", "24h"]),
  currency: z.string().min(2),
  weekStartDay: z.string().min(2),
});

const messagingSchema = z.object({
  defaultWhatsAppAccountId: z.string(),
  defaultMessageLanguage: z.string().min(2),
  defaultCountryCode: z.string().regex(/^\+\d{1,4}$/),
  defaultTemplateCategory: z.enum(["Marketing", "Utility", "Authentication"]),
  showTemplatePreviews: z.boolean(),
  includeOptOutReminder: z.boolean(),
});

const workspacePrefsSchema = z.object({
  showWorkspaceNameInHeader: z.boolean(),
  defaultLandingPage: z.string(),
  defaultDateRange: z.string(),
  showDemoSummaryBanner: z.boolean(),
  compactTableRows: z.boolean(),
  uiDensity: z.enum(["comfortable", "compact"]),
});

export async function updateWorkspaceProfileSettingsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: saveProfileInput,
    input,
    handler: async (ctx, parsed) => {
      await prisma.$transaction([
        prisma.organization.update({
          where: { id: ctx.organizationId },
          data: {
            name: parsed.workspaceName,
            legalName: parsed.companyLegalName,
            email: parsed.companyEmail,
            phone: parsed.companyPhone,
            website: parsed.websiteUrl,
            logo: parsed.logoDataUrl ?? null,
          },
        }),
        prisma.companyProfile.upsert({
          where: { organizationId: ctx.organizationId },
          update: {
            businessDescription: parsed.businessDescription,
            website: parsed.websiteUrl,
          },
          create: {
            organizationId: ctx.organizationId,
            businessDescription: parsed.businessDescription,
            website: parsed.websiteUrl,
          },
        }),
      ]);

      await recordActivityLog(ctx, {
        module: "General Settings",
        category: "Settings",
        action: "UPDATED",
        entityType: "Organization",
        description: `Updated workspace profile "${parsed.workspaceName}"`,
      });

      revalidatePath("/dashboard/settings");
      return { saved: true };
    },
  });
}

export async function updateBusinessInformationSettingsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: businessInfoSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.$transaction([
        prisma.companyProfile.upsert({
          where: { organizationId: ctx.organizationId },
          update: {
            address: parsed.address,
            country: parsed.country,
            state: parsed.state,
            city: parsed.city,
            postalCode: parsed.postalCode,
          },
          create: {
            organizationId: ctx.organizationId,
            address: parsed.address,
            country: parsed.country,
            state: parsed.state,
            city: parsed.city,
            postalCode: parsed.postalCode,
          },
        }),
        prisma.workspace.update({
          where: { id: ctx.workspaceId },
          data: { timezone: parsed.timezone },
        }),
        prisma.workspaceSettings.upsert({
          where: { workspaceId: ctx.workspaceId },
          update: { defaultCountryCode: parsed.defaultCountryCode },
          create: {
            workspaceId: ctx.workspaceId,
            defaultCountryCode: parsed.defaultCountryCode,
          },
        }),
      ]);

      revalidatePath("/dashboard/settings");
      return { saved: true };
    },
  });
}

export async function updateRegionalSettingsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: regionalSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.$transaction([
        prisma.workspace.update({
          where: { id: ctx.workspaceId },
          data: {
            defaultLanguage: parsed.defaultLanguage,
            timezone: parsed.timezone,
            defaultCurrency: parsed.currency,
          },
        }),
        prisma.workspaceSettings.upsert({
          where: { workspaceId: ctx.workspaceId },
          update: {
            dateFormat: parsed.dateFormat,
            timeFormat: parsed.timeFormat === "24h" ? "H24" : "H12",
            weekStartDay: parsed.weekStartDay,
          },
          create: {
            workspaceId: ctx.workspaceId,
            dateFormat: parsed.dateFormat,
            timeFormat: parsed.timeFormat === "24h" ? "H24" : "H12",
            weekStartDay: parsed.weekStartDay,
          },
        }),
      ]);

      revalidatePath("/dashboard/settings");
      return { saved: true };
    },
  });
}

export async function updateMessagingSettingsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: messagingSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.workspaceSettings.upsert({
        where: { workspaceId: ctx.workspaceId },
        update: {
          defaultWhatsAppAccountId: parsed.defaultWhatsAppAccountId || null,
          defaultMessageLanguage: parsed.defaultMessageLanguage,
          defaultCountryCode: parsed.defaultCountryCode,
          defaultTemplateCategory:
            parsed.defaultTemplateCategory.toUpperCase() as
              | "MARKETING"
              | "UTILITY"
              | "AUTHENTICATION",
          showTemplatePreviews: parsed.showTemplatePreviews,
          includeOptOutReminder: parsed.includeOptOutReminder,
        },
        create: {
          workspaceId: ctx.workspaceId,
          defaultWhatsAppAccountId: parsed.defaultWhatsAppAccountId || null,
          defaultMessageLanguage: parsed.defaultMessageLanguage,
          defaultCountryCode: parsed.defaultCountryCode,
        },
      });

      revalidatePath("/dashboard/settings");
      return { saved: true };
    },
  });
}

export async function updateWorkspacePrefsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: workspacePrefsSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.workspaceSettings.upsert({
        where: { workspaceId: ctx.workspaceId },
        update: {
          showWorkspaceNameHeader: parsed.showWorkspaceNameInHeader,
          defaultLandingPage: parsed.defaultLandingPage,
          defaultDateRange: parsed.defaultDateRange,
          showSummaryBanner: parsed.showDemoSummaryBanner,
          compactMode: parsed.compactTableRows,
          uiDensity: parsed.uiDensity === "compact" ? "COMPACT" : "COMFORTABLE",
        },
        create: {
          workspaceId: ctx.workspaceId,
          showWorkspaceNameHeader: parsed.showWorkspaceNameInHeader,
          defaultLandingPage: parsed.defaultLandingPage,
          defaultDateRange: parsed.defaultDateRange,
          showSummaryBanner: parsed.showDemoSummaryBanner,
          compactMode: parsed.compactTableRows,
          uiDensity: parsed.uiDensity === "compact" ? "COMPACT" : "COMFORTABLE",
        },
      });

      revalidatePath("/dashboard/settings");
      return { saved: true };
    },
  });
}

