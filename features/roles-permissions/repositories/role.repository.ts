import { prisma } from "@/lib/prisma";
import { syncSystemPermissionsCatalog } from "@/server/services/rbac-bootstrap.service";

export async function findOrganizationRoleByName(
  organizationId: string,
  name: string
) {
  return prisma.role.findFirst({
    where: {
      organizationId,
      name: { equals: name.trim(), mode: "insensitive" },
    },
    select: { id: true },
  });
}

export async function findOrganizationRoleById(
  organizationId: string,
  roleId: string
) {
  return prisma.role.findFirst({
    where: { id: roleId, organizationId },
  });
}

export async function createOrganizationRoleWithPermissions(params: {
  organizationId: string;
  name: string;
  description: string;
  permissionKeys: readonly string[];
}) {
  return prisma.$transaction(async (tx) => {
    await syncSystemPermissionsCatalog(tx);

    const created = await tx.role.create({
      data: {
        organizationId: params.organizationId,
        name: params.name.trim(),
        description: params.description.trim(),
        isSystem: false,
      },
    });

    const perms = await tx.permission.findMany({
      where: { key: { in: [...params.permissionKeys] } },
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
}

export async function replaceRolePermissions(
  roleId: string,
  permissionKeys: readonly string[]
) {
  return prisma.$transaction(async (tx) => {
    await syncSystemPermissionsCatalog(tx);

    const validPermissions = await tx.permission.findMany({
      where: { key: { in: [...permissionKeys] } },
      select: { id: true },
    });

    await tx.rolePermission.deleteMany({ where: { roleId } });
    if (validPermissions.length > 0) {
      await tx.rolePermission.createMany({
        data: validPermissions.map((p) => ({
          roleId,
          permissionId: p.id,
        })),
      });
    }

    return validPermissions.length;
  });
}

