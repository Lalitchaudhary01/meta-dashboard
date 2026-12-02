"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import {
  isDisallowedRoleName,
  preventsSelfAdminLockout,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { createRoleSchema } from "../schemas/role.schema";

const createRoleWithPermsSchema = createRoleSchema.extend({
  permissions: z.array(z.string()).default([]),
});

const updateRolePermsSchema = z.object({
  roleId: z.string().uuid(),
  permissions: z.array(z.string()),
});

export async function createRoleAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: createRoleWithPermsSchema,
    input,
    handler: async (ctx, parsed) => {
      if (isDisallowedRoleName(parsed.name)) {
        throw new Error("Super Admin role is not permitted in workspace RBAC.");
      }

      const duplicate = await prisma.role.findFirst({
        where: {
          organizationId: ctx.organizationId,
          name: { equals: parsed.name.trim(), mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new Error("A role with this name already exists.");
      }

      const role = await prisma.$transaction(async (tx) => {
        const created = await tx.role.create({
          data: {
            organizationId: ctx.organizationId,
            name: parsed.name.trim(),
            description: parsed.description.trim(),
            isSystem: false,
          },
        });

        const perms = await tx.permission.findMany({
          where: { key: { in: parsed.permissions } },
          select: { id: true },
        });
        if (perms.length > 0) {
          await tx.rolePermission.createMany({
            data: perms.map((p) => ({
              roleId: created.id,
              permissionId: p.id,
            })),
          });
        }
        return created;
      });

      await recordActivityLog(ctx, {
        module: "Roles & Permissions",
        category: "Permissions",
        action: "CREATED",
        entityType: "Role",
        entityId: role.id,
        affectedResource: role.name,
        description: `Created custom role "${role.name}"`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/roles");
      return { id: role.id };
    },
  });
}

export async function updateRolePermissionsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: updateRolePermsSchema,
    input,
    handler: async (ctx, parsed) => {
      const role = await prisma.role.findFirst({
        where: { id: parsed.roleId, organizationId: ctx.organizationId },
      });
      if (!role) throw new Error("Role not found in this organization.");

      if (!preventsSelfAdminLockout(role.name, parsed.permissions)) {
        throw new Error(
          "Critical Admin permissions cannot be revoked from the Admin role."
        );
      }

      const validPermissions = await prisma.permission.findMany({
        where: { key: { in: parsed.permissions } },
        select: { id: true },
      });

      await prisma.$transaction(async (tx) => {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        if (validPermissions.length > 0) {
          await tx.rolePermission.createMany({
            data: validPermissions.map((p) => ({
              roleId: role.id,
              permissionId: p.id,
            })),
          });
        }
      });

      await recordActivityLog(ctx, {
        module: "Roles & Permissions",
        category: "Permissions",
        action: "UPDATED",
        entityType: "Role",
        entityId: role.id,
        affectedResource: role.name,
        description: `Updated ${validPermissions.length} permission(s) for role ${role.name}`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/roles");
      return { count: validPermissions.length };
    },
  });
}

