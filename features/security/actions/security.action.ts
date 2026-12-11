"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { hashPassword, sha256Hex, verifyPassword } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import { appendSecurityEvent } from "@/server/services/audit.service";
import { changePasswordSchema, updateEmailSchema } from "../schemas/security.schema";

const sessionIdSchema = z.object({ sessionId: z.string().uuid() });
const toggleSchema = z.object({ enabled: z.boolean() });
const enableTwoFactorSchema = z.object({
  recoveryCodes: z.array(z.string().min(6)).min(1),
});

export async function changePasswordAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: changePasswordSchema,
    input,
    handler: async (ctx, parsed) => {
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: ctx.userId },
        select: { passwordHash: true },
      });

      if (
        !user.passwordHash ||
        !verifyPassword(parsed.currentPassword, user.passwordHash)
      ) {
        throw new Error("Current password is incorrect.");
      }

      await prisma.$transaction([
        prisma.user.update({
          where: { id: ctx.userId },
          data: {
            passwordHash: hashPassword(parsed.newPassword),
            passwordUpdatedAt: new Date(),
          },
        }),
        prisma.userSession.updateMany({
          where: {
            userId: ctx.userId,
            id: { not: ctx.sessionId },
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        }),
      ]);

      await appendSecurityEvent({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        category: "Password",
        title: "Account password rotated",
        details: "Password updated and all other active device sessions revoked.",
        severity: "INFO",
        ipAddress: ctx.ipAddress,
      });

      await recordActivityLog(ctx, {
        module: "Security",
        category: "Authentication",
        action: "UPDATED",
        entityType: "User",
        entityId: ctx.userId,
        description: "Rotated account password",
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/settings/security");
      return { updated: true };
    },
  });
}

export async function updateSecurityEmailAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: updateEmailSchema,
    input,
    handler: async (ctx, parsed) => {
      const emailLower = parsed.email.toLowerCase();
      const exists = await prisma.user.findFirst({
        where: { email: emailLower, id: { not: ctx.userId } },
        select: { id: true },
      });
      if (exists) throw new Error("Email is already in use by another account.");

      await prisma.user.update({
        where: { id: ctx.userId },
        data: { email: emailLower },
      });

      revalidatePath("/dashboard/settings/security");
      return { email: emailLower };
    },
  });
}

export async function enableTwoFactorAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: enableTwoFactorSchema,
    input,
    handler: async (ctx, parsed) => {
      const hashedCodes = parsed.recoveryCodes.map((c) => sha256Hex(c));

      await prisma.user.update({
        where: { id: ctx.userId },
        data: {
          twoFactorEnabled: true,
          recoveryCodesHashed: hashedCodes,
        },
      });

      await appendSecurityEvent({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        category: "Security Alert",
        title: "Two-factor authentication enabled",
        details: `Enrolled authenticator with ${hashedCodes.length} hashed recovery codes.`,
        severity: "INFO",
        ipAddress: ctx.ipAddress,
      });

      revalidatePath("/dashboard/settings/security");
      return { enabled: true };
    },
  });
}

export async function disableTwoFactorAction() {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: z.object({}).optional(),
    input: {},
    handler: async (ctx) => {
      await prisma.user.update({
        where: { id: ctx.userId },
        data: {
          twoFactorEnabled: false,
          twoFactorSecretEncrypted: null,
          recoveryCodesHashed: [],
        },
      });

      await appendSecurityEvent({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        category: "Security Alert",
        title: "Two-factor authentication disabled",
        details: "Disabled authenticator enforcement on user account.",
        severity: "WARNING",
        ipAddress: ctx.ipAddress,
      });

      revalidatePath("/dashboard/settings/security");
      return { enabled: false };
    },
  });
}

export async function toggleLoginVerificationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: toggleSchema,
    input,
    handler: async (ctx, parsed) => {
      await prisma.user.update({
        where: { id: ctx.userId },
        data: { loginVerification: parsed.enabled },
      });
      revalidatePath("/dashboard/settings/security");
      return { enabled: parsed.enabled };
    },
  });
}

export async function revokeUserSessionAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: sessionIdSchema,
    input,
    handler: async (ctx, parsed) => {
      if (parsed.sessionId === ctx.sessionId) {
        throw new Error("Use Sign Out to terminate your current active session.");
      }

      const revoked = await prisma.userSession.updateMany({
        where: {
          id: parsed.sessionId,
          userId: ctx.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      if (revoked.count === 0) throw new Error("Session not found.");

      await appendSecurityEvent({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        category: "Session",
        title: "Revoked device session",
        details: `Terminated session ${parsed.sessionId}`,
        severity: "WARNING",
        ipAddress: ctx.ipAddress,
      });

      revalidatePath("/dashboard/settings/security");
      return { revoked: true };
    },
  });
}

export async function revokeOtherUserSessionsAction() {
  return runAuthenticatedAction({
    permission: "security.manage",
    schema: z.object({}).optional(),
    input: {},
    handler: async (ctx) => {
      const res = await prisma.userSession.updateMany({
        where: {
          userId: ctx.userId,
          id: { not: ctx.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      await appendSecurityEvent({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        category: "Session",
        title: `Revoked ${res.count} other session(s)`,
        details: "Cleared all non-current active device sessions.",
        severity: "WARNING",
        ipAddress: ctx.ipAddress,
      });

      revalidatePath("/dashboard/settings/security");
      return { revokedCount: res.count };
    },
  });
}

