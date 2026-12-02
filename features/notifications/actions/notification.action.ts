"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const notificationPrefsSchema = z.object({
  email: z.record(z.string(), z.boolean()),
  inApp: z.record(z.string(), z.boolean()),
  whatsapp: z.record(z.string(), z.boolean()),
  controls: z.object({
    doNotDisturb: z.boolean(),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: z.string(),
    quietHoursEnd: z.string(),
    timezone: z.string(),
    soundEnabled: z.boolean(),
    desktopNotificationsEnabled: z.boolean(),
  }),
});

const notificationIdSchema = z.object({ id: z.string().uuid() });

export async function updateNotificationPreferencesAction(input: unknown) {
  return runAuthenticatedAction({
    schema: notificationPrefsSchema,
    input,
    handler: async (ctx, parsed) => {
      const emailEnabled = Object.values(parsed.email).some(Boolean);
      const inAppEnabled = Object.values(parsed.inApp).some(Boolean);

      await prisma.notificationPreference.upsert({
        where: { userId: ctx.userId },
        update: {
          emailEnabled,
          inAppEnabled,
          doNotDisturb: parsed.controls.doNotDisturb,
          quietHoursStart: parsed.controls.quietHoursStart,
          quietHoursEnd: parsed.controls.quietHoursEnd,
          timezone: parsed.controls.timezone,
          preferences: {
            email: parsed.email,
            inApp: parsed.inApp,
            whatsapp: parsed.whatsapp,
            soundEnabled: parsed.controls.soundEnabled,
            desktopNotificationsEnabled:
              parsed.controls.desktopNotificationsEnabled,
          } as Prisma.InputJsonValue,
        },
        create: {
          userId: ctx.userId,
          emailEnabled,
          inAppEnabled,
          doNotDisturb: parsed.controls.doNotDisturb,
          quietHoursStart: parsed.controls.quietHoursStart,
          quietHoursEnd: parsed.controls.quietHoursEnd,
          timezone: parsed.controls.timezone,
          preferences: {
            email: parsed.email,
            inApp: parsed.inApp,
            whatsapp: parsed.whatsapp,
            soundEnabled: parsed.controls.soundEnabled,
            desktopNotificationsEnabled:
              parsed.controls.desktopNotificationsEnabled,
          } as Prisma.InputJsonValue,
        },
      });

      revalidatePath("/dashboard/settings/notifications");
      return { saved: true };
    },
  });
}

export async function markNotificationReadAction(input: unknown) {
  return runAuthenticatedAction({
    schema: notificationIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.notification.updateMany({
        where: {
          id: parsed.id,
          organizationId: ctx.organizationId,
          userId: ctx.userId,
        },
        data: { readAt: new Date() },
      });

      revalidatePath("/dashboard/settings/notifications");
      return { read: true };
    },
  });
}

export async function markAllNotificationsReadAction() {
  return runAuthenticatedAction({
    schema: z.object({}).optional(),
    input: {},
    handler: async (ctx) => {
      await prisma.notification.updateMany({
        where: {
          organizationId: ctx.organizationId,
          userId: ctx.userId,
          readAt: null,
        },
        data: { readAt: new Date() },
      });

      revalidatePath("/dashboard/settings/notifications");
      return { markedAll: true };
    },
  });
}

export async function deleteNotificationAction(input: unknown) {
  return runAuthenticatedAction({
    schema: notificationIdSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.notification.deleteMany({
        where: {
          id: parsed.id,
          organizationId: ctx.organizationId,
          userId: ctx.userId,
        },
      });

      revalidatePath("/dashboard/settings/notifications");
      return { deleted: true };
    },
  });
}

