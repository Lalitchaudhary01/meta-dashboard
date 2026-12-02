"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { scheduledMessageSchema } from "../schemas/scheduled.schema";

const scheduledInputSchema = scheduledMessageSchema.and(
  z.object({
    variableMappings: z.record(z.string(), z.string()).default({}),
  })
);

const scheduledIdSchema = z.object({ id: z.string().uuid() });

export async function createScheduledMessageAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: scheduledInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const scheduledAt = new Date(
        `${parsed.scheduledDate}T${parsed.scheduledTime}:00Z`
      );
      if (Number.isNaN(scheduledAt.getTime())) {
        throw new Error("Invalid scheduled date/time.");
      }

      const idempotencyKey = `sched:${ctx.organizationId}:${parsed.contactId || parsed.groupId}:${scheduledAt.toISOString()}:${Date.now()}`;

      const created = await prisma.scheduledMessage.create({
        data: {
          organizationId: ctx.organizationId,
          contactId:
            parsed.recipientType === "contact" ? parsed.contactId : null,
          groupId: parsed.recipientType === "group" ? parsed.groupId : null,
          messageType:
            parsed.messageType === "Template" ? "TEMPLATE" : "SESSION_REPLY",
          templateId:
            parsed.messageType === "Template" ? parsed.templateId : null,
          content: parsed.customBody || "Scheduled WhatsApp Template Message",
          variableMappings: parsed.variableMappings,
          scheduledAt,
          timezone: parsed.timezone,
          status: "PENDING",
          idempotencyKey,
          internalNotes: parsed.internalNotes || null,
          createdById: ctx.userId,
        },
      });

      const delayMs = Math.max(0, scheduledAt.getTime() - Date.now());
      await enqueueIdempotentJob(
        QUEUE_NAMES.SCHEDULED_MESSAGES,
        "send-scheduled-message",
        { scheduledMessageId: created.id },
        created.id,
        { delay: delayMs }
      );

      await recordActivityLog(ctx, {
        module: "Scheduled Messages",
        category: "Campaigns",
        action: "CREATED",
        entityType: "ScheduledMessage",
        entityId: created.id,
        description: `Scheduled ${parsed.messageType} message for ${parsed.scheduledDate} ${parsed.scheduledTime}`,
      });

      revalidatePath("/dashboard/scheduled");
      return { id: created.id };
    },
  });
}

export async function cancelScheduledMessageAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "scheduled.manage",
    schema: scheduledIdSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.scheduledMessage.updateMany({
        where: {
          id: parsed.id,
          organizationId: ctx.organizationId,
          status: { in: ["PENDING", "QUEUED"] },
        },
        data: { status: "CANCELLED" },
      });
      if (updated.count === 0) {
        throw new Error("Scheduled message cannot be cancelled.");
      }

      revalidatePath("/dashboard/scheduled");
      return { status: "CANCELLED" };
    },
  });
}

