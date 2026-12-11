"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { generateSecureToken, sha256Hex } from "@/lib/auth/encryption";
import { isAdminRoleName } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  canAssignTargetRole,
  inviteMemberToOrganization,
  removeOrganizationMember,
} from "@/features/organizations/services/organization.service";
import { countActiveAdminMembersExcluding } from "@/features/organizations/repositories/organization.repository";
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
  const res = await runAuthenticatedAction({
    permission: "team.invite",
    schema: inviteMemberSchema,
    input,
    rateLimitKey: "team:invite",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return inviteMemberToOrganization(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/team");
  }
  return res;
}

export async function resendInvitationAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.invite",
    schema: memberIdSchema,
    input,
    rateLimitKey: "team:resend_invite",
    maxRequestsPerMinute: 20,
    handler: async (ctx, parsed) => {
      const invId = parsed.id.startsWith("inv:")
        ? parsed.id.slice(4)
        : parsed.id;
      const existing = await prisma.invitation.findFirst({
        where: {
          id: invId,
          organizationId: ctx.organizationId,
          status: { in: ["PENDING", "EXPIRED"] },
        },
        include: { role: { select: { name: true } } },
      });
      if (!existing) {
        throw new Error("Pending invitation not found in this organization.");
      }

      const rawToken = generateSecureToken("inv");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await prisma.invitation.update({
        where: { id: existing.id },
        data: {
          status: "PENDING",
          tokenHash: sha256Hex(rawToken),
          expiresAt,
        },
      });

      const appUrl = (
        process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
      ).replace(/\/$/, "");
      const inviteUrl = `${appUrl}/invite/${encodeURIComponent(rawToken)}`;

      if (
        process.env.INVITATION_WEBHOOK_URL &&
        (await import("@/lib/security/url-safety")).isSafePublicHttpsUrl(
          process.env.INVITATION_WEBHOOK_URL
        )
      ) {
        void fetch(process.env.INVITATION_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "organization_invitation_resend",
            email: existing.email,
            organizationName: ctx.organizationName,
            roleName: existing.role.name,
            inviteUrl,
            expiresAt: expiresAt.toISOString(),
          }),
        }).catch(() => {});
      } else if (process.env.NODE_ENV !== "production") {
        console.info(
          `[ConnectFlow Invite Resent] Invitation URL for ${existing.email}: ${inviteUrl}`
        );
      }

      await recordActivityLog(ctx, {
        module: "Team Members",
        category: "Team Management",
        action: "SENT",
        entityType: "Invitation",
        entityId: existing.id,
        affectedResource: existing.email,
        description: `Resent invitation to ${existing.email}`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/team");
      return {
        id: existing.id,
        inviteUrl: process.env.NODE_ENV !== "production" ? inviteUrl : undefined,
      };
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
        include: {
          userRoles: { include: { role: { select: { id: true, name: true } } } },
        },
      });
      if (!member) {
        throw new Error("Team member not found in this organization.");
      }

      const targetCurrentlyAdmin = member.userRoles.some((ur) =>
        isAdminRoleName(ur.role.name)
      );
      const actorIsAdmin = ctx.roleNames.some(isAdminRoleName);

      if (targetCurrentlyAdmin && !actorIsAdmin) {
        throw new Error("Only an ADMIN can modify another ADMIN member.");
      }

      if (
        member.userId === ctx.userId &&
        (parsed.status === "SUSPENDED" || parsed.status === "INACTIVE")
      ) {
        throw new Error("You cannot suspend or deactivate your own active session.");
      }

      if (member.userId === ctx.userId && parsed.roleId) {
        throw new Error("You cannot change your own active role.");
      }

      let validTargetRole: { id: string; name: string } | null = null;
      if (parsed.roleId) {
        validTargetRole = await prisma.role.findFirst({
          where: { id: parsed.roleId, organizationId: ctx.organizationId },
          select: { id: true, name: true },
        });
        if (!validTargetRole) {
          throw new Error("Target role does not belong to this organization.");
        }
        if (
          !canAssignTargetRole({
            actorRoleNames: ctx.roleNames,
            targetRoleName: validTargetRole.name,
          })
        ) {
          throw new Error("Only an organization ADMIN can assign the ADMIN role.");
        }
      }

      const losesAdminStatus =
        targetCurrentlyAdmin &&
        ((parsed.status !== undefined && parsed.status !== "ACTIVE") ||
          (validTargetRole !== null && !isAdminRoleName(validTargetRole.name)));

      if (losesAdminStatus) {
        const remainingAdmins = await countActiveAdminMembersExcluding(
          ctx.organizationId,
          member.id
        );
        if (remainingAdmins === 0) {
          throw new Error(
            "Cannot remove or demote the last active ADMIN in the organization."
          );
        }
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
        if (validTargetRole && member.userId !== ctx.userId) {
          await tx.userRole.deleteMany({ where: { memberId: member.id } });
          await tx.userRole.create({
            data: { memberId: member.id, roleId: validTargetRole.id },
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

      if (
        !canAssignTargetRole({
          actorRoleNames: ctx.roleNames,
          targetRoleName: role.name,
        })
      ) {
        throw new Error("Only an organization ADMIN can assign the ADMIN role.");
      }

      const members = await prisma.organizationMember.findMany({
        where: {
          organizationId: ctx.organizationId,
          id: { in: parsed.memberIds },
          userId: { not: ctx.userId },
        },
        include: {
          userRoles: { include: { role: { select: { name: true } } } },
        },
      });

      const actorIsAdmin = ctx.roleNames.some(isAdminRoleName);
      const anyTargetIsAdmin = members.some((m) =>
        m.userRoles.some((ur) => isAdminRoleName(ur.role.name))
      );

      if (anyTargetIsAdmin && !actorIsAdmin) {
        throw new Error("Only an ADMIN can modify another ADMIN member.");
      }

      if (anyTargetIsAdmin && !isAdminRoleName(role.name)) {
        const allActiveAdmins = await prisma.organizationMember.count({
          where: {
            organizationId: ctx.organizationId,
            status: "ACTIVE",
            id: { notIn: members.map((m) => m.id) },
            userRoles: { some: { role: { name: { equals: "ADMIN", mode: "insensitive" } } } },
          },
        });
        if (allActiveAdmins === 0) {
          throw new Error(
            "Cannot bulk-demote the last remaining active ADMIN in the organization."
          );
        }
      }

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
  const res = await runAuthenticatedAction({
    permission: "team.suspend",
    schema: memberIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return removeOrganizationMember(ctx, parsed.id);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/team");
  }
  return res;
}
