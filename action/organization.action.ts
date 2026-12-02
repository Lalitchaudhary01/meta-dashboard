"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  recordActivityLog,
  runAuthenticatedAction,
  setSessionCookies,
  SESSION_COOKIE_NAME,
  verifySignedSessionCookie,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

const switchOrganizationSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
});

const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  legalName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email(),
  phone: z.string().trim().max(24).optional(),
  website: z.string().trim().url().optional(),
});

export async function switchOrganizationAction(input: unknown) {
  return runAuthenticatedAction({
    schema: switchOrganizationSchema,
    input,
    handler: async (ctx, parsed) => {
      const membership = await prisma.organizationMember.findFirst({
        where: {
          organizationId: parsed.organizationId,
          userId: ctx.userId,
          status: "ACTIVE",
        },
        select: { organizationId: true },
      });

      if (!membership) {
        throw new Error("You do not belong to the requested organization.");
      }

      const cookieStore = await cookies();
      const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const rawToken = rawSession
        ? verifySignedSessionCookie(rawSession)
        : null;
      if (rawToken) {
        await setSessionCookies(rawToken, membership.organizationId);
      }

      revalidatePath("/dashboard");
      return { organizationId: membership.organizationId };
    },
  });
}

export async function updateOrganizationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: updateOrganizationSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.organization.update({
        where: { id: ctx.organizationId },
        data: {
          name: parsed.name,
          legalName: parsed.legalName,
          email: parsed.email,
          phone: parsed.phone,
          website: parsed.website,
        },
      });

      await recordActivityLog(ctx, {
        module: "General Settings",
        category: "Settings",
        action: "UPDATED",
        entityType: "Organization",
        entityId: updated.id,
        affectedResource: updated.name,
        description: `Updated organization profile for ${updated.name}`,
      });

      revalidatePath("/dashboard/settings");
      return { id: updated.id };
    },
  });
}

