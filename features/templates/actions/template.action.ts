"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncMetaTemplatesForAccount } from "@/server/integrations/meta-whatsapp.service";
import { templateWizardSchema } from "../schemas/template.schema";

const createTemplateInputSchema = templateWizardSchema.extend({
  buttons: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["quick_reply", "url", "phone"]),
        label: z.string().trim().min(1).max(30),
        value: z.string().trim().optional(),
      })
    )
    .default([]),
  sampleValues: z.record(z.string(), z.string()).default({}),
  status: z.enum(["DRAFT", "PENDING"]).default("DRAFT"),
});

const templateIdSchema = z.object({ id: z.string().uuid() });

export async function createTemplateAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "templates.create",
    schema: createTemplateInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const varMatches = Array.from(
        new Set(Array.from(parsed.body.matchAll(/\{\{(\d+)\}\}/g)).map((m) => `{{${m[1]}}}`))
      );

      const created = await prisma.$transaction(async (tx) => {
        const template = await tx.messageTemplate.create({
          data: {
            organizationId: ctx.organizationId,
            name: parsed.name,
            category:
              parsed.category === "Marketing"
                ? "MARKETING"
                : parsed.category === "Authentication"
                  ? "AUTHENTICATION"
                  : "UTILITY",
            language: parsed.language,
            headerType: parsed.headerType.toUpperCase() as
              | "NONE"
              | "TEXT"
              | "IMAGE"
              | "VIDEO"
              | "DOCUMENT",
            headerContent: parsed.headerText || null,
            body: parsed.body,
            footer: parsed.footer || null,
            buttons: parsed.buttons,
            status: parsed.status,
            createdById: ctx.userId,
          },
        });

        if (varMatches.length > 0) {
          await tx.templateVariable.createMany({
            data: varMatches.map((key) => ({
              templateId: template.id,
              key,
              sampleValue: parsed.sampleValues[key] ?? "",
            })),
          });
        }
        return template;
      });

      await recordActivityLog(ctx, {
        module: "Message Templates",
        category: "Templates",
        action: "CREATED",
        entityType: "MessageTemplate",
        entityId: created.id,
        affectedResource: created.name,
        description: `Created template "${created.name}" (${created.status})`,
      });

      revalidatePath("/dashboard/templates");
      return { id: created.id };
    },
  });
}

export async function submitTemplateForApprovalAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "templates.edit",
    schema: templateIdSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.messageTemplate.updateMany({
        where: { id: parsed.id, organizationId: ctx.organizationId },
        data: { status: "PENDING" },
      });
      if (updated.count === 0) throw new Error("Template not found.");

      revalidatePath("/dashboard/templates");
      return { status: "PENDING" };
    },
  });
}

export async function deleteTemplateAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "templates.delete",
    schema: templateIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.messageTemplate.deleteMany({
        where: { id: parsed.id, organizationId: ctx.organizationId },
      });

      await recordActivityLog(ctx, {
        module: "Message Templates",
        category: "Templates",
        action: "DELETED",
        entityType: "MessageTemplate",
        entityId: parsed.id,
        description: "Deleted message template",
      });

      revalidatePath("/dashboard/templates");
      return { deleted: true };
    },
  });
}

export async function syncTemplatesAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "templates.edit",
    schema: z.object({ whatsappAccountId: z.string().uuid() }),
    input,
    handler: async (ctx, parsed) => {
      const result = await syncMetaTemplatesForAccount(
        ctx.organizationId,
        parsed.whatsappAccountId
      );
      if (!result.ok) {
        throw new Error(result.error ?? "Template sync failed.");
      }
      revalidatePath("/dashboard/templates");
      return { syncedCount: result.syncedCount };
    },
  });
}

