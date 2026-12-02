"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { generateSecureToken, sha256Hex } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import { inviteMemberSchema } from "../schemas/team.schema";

const updateMemberSchema = z.object({
  memberId: z.string().uuid(),
  name: z.string().trim().min(2).max(80).optional(),
  department: z.string().trim().min(2).max(40).optional(),
  roleId: z.string().uuid().optional(),
  status: z
    .enum(["ACTIVE", "INVITED", "PENDING", "SUSPENDED", "INACTIVE"])
    .optional(),
});

const bulkRoleUpdateSchema = z.object({
  memberIds: z.array(z.string().uuid()).min(1),
  roleId: z.string().uuid(),
});

const memberIdSchema = z.object({
  id: z.string().min(1),
});

export async function inviteMemberAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.invite",
    schema: inviteMemberSchema,
    input,
    handler: async (ctx, parsed) => {
      const role = await prisma.role.findFirst({
        where: { id: parsed.roleId, organizationId: ctx.organizationId },
      });
      if (!role) {
        throw new Error("Selected role does not belong to this organization.");
      }

      const emailLower = parsed.email.toLowerCase();
      const existingMember = await prisma.organizationMember.findFirst({
        where: {
          organizationId: ctx.organizationId,
          user: { email: emailLower },
        },
        select: { id: true },
      });
      if (existingMember) {
        throw new Error("A member with this email is already in the workspace.");
      }

      const rawInviteToken = generateSecureToken("inv");
      const invitation = await prisma.invitation.create({
        data: {
          organizationId: ctx.organizationId,
          email: emailLower,
          roleId: role.id,
          department: parsed.department,
          message: parsed.invitationMessage || null,
          tokenHash: sha256Hex(rawInviteToken),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          invitedById: ctx.userId,
        },
      });

      await recordActivityLog(ctx, {
        module: "Team Members",
        category: "Team Management",
        action: "CREATED",
        entityType: "Invitation",
        entityId: invitation.id,
        affectedResource: emailLower,
        description: `Invited ${emailLower} with role ${role.name}`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/team");
      return { id: invitation.id };
    },
  });
}

export async function updateMemberAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: updateMemberSchema,
    input,
    handler: async (ctx, parsed) => {
      const member = await prisma.organizationMember.findFirst({
        where: { id: parsed.memberId, organizationId: ctx.organizationId },
      });
      if (!member) {
        throw new Error("Team member not found.");
      }
      if (member.userId === ctx.userId && parsed.status === "SUSPENDED") {
        throw new Error("You cannot suspend your own active Admin account.");
      }

      await prisma.$transaction(async (tx) => {
        if (parsed.name) {
          await tx.user.update({
            where: { id: member.userId },
            data: { name: parsed.name },
          });
        }
        await tx.organizationMember.update({
          where: { id: member.id },
          data: {
            department: parsed.department ?? member.department,
            status: parsed.status ?? member.status,
          },
        });
        if (parsed.roleId && member.userId !== ctx.userId) {
          const validRole = await tx.role.findFirst({
            where: { id: parsed.roleId, organizationId: ctx.organizationId },
            select: { id: true },
          });
          if (!validRole) {
            throw new Error("Target role not found in organization.");
          }
          await tx.userRole.deleteMany({ where: { memberId: member.id } });
          await tx.userRole.create({
            data: { memberId: member.id, roleId: validRole.id },
          });
        }
      });

      await recordActivityLog(ctx, {
        module: "Team Members",
        category: "Team Management",
        action: "UPDATED",
        entityType: "OrganizationMember",
        entityId: member.id,
        description: `Updated workspace member configuration`,
        isSecurityEvent: Boolean(parsed.roleId || parsed.status),
      });

      revalidatePath("/dashboard/team");
      return { id: member.id };
    },
  });
}

export async function bulkUpdateMemberRoleAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: bulkRoleUpdateSchema,
    input,
    handler: async (ctx, parsed) => {
      const role = await prisma.role.findFirst({
        where: { id: parsed.roleId, organizationId: ctx.organizationId },
      });
      if (!role) throw new Error("Target role not found.");

      const members = await prisma.organizationMember.findMany({
        where: {
          organizationId: ctx.organizationId,
          id: { in: parsed.memberIds },
          userId: { not: ctx.userId },
        },
        select: { id: true },
      });

      await prisma.$transaction(async (tx) => {
        for (const m of members) {
          await tx.userRole.deleteMany({ where: { memberId: m.id } });
          await tx.userRole.create({
            data: { memberId: m.id, roleId: role.id },
          });
        }
      });

      await recordActivityLog(ctx, {
        module: "Team Members",
        category: "Team Management",
        action: "UPDATED",
        entityType: "UserRole",
        description: `Bulk assigned role ${role.name} to ${members.length} member(s)`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/team");
      return { updatedCount: members.length };
    },
  });
}

export async function removeMemberAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.suspend",
    schema: memberIdSchema,
    input,
    handler: async (ctx, parsed) => {
      if (parsed.id.startsWith("inv:")) {
        const invId = parsed.id.slice(4);
        await prisma.invitation.updateMany({
          where: { id: invId, organizationId: ctx.organizationId },
          data: { status: "CANCELLED" },
        });
      } else {
        const member = await prisma.organizationMember.findFirst({
          where: { id: parsed.id, organizationId: ctx.organizationId },
        });
        if (!member) throw new Error("Member not found.");
        if (member.userId === ctx.userId) {
          throw new Error("You cannot remove your own active session membership.");
        }
        await prisma.organizationMember.delete({ where: { id: member.id } });
      }

      await recordActivityLog(ctx, {
        module: "Team Members",
        category: "Team Management",
        action: "DELETED",
        entityType: "OrganizationMember",
        entityId: parsed.id,
        description: "Removed member or cancelled pending workspace invitation",
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/team");
      return { removedId: parsed.id };
    },
  });
}

