import type { Prisma } from "@prisma/client";

import {
  DEFAULT_ROLE_DEFINITIONS,
  SERVER_PERMISSION_CATALOG,
} from "@/lib/permissions";

/**
 * Ensures the global `Permission` catalog table is populated idempotently,
 * then provisions the 4 default system roles (`ADMIN`, `MANAGER`, `AGENT`, `ANALYST`)
 * for the given organization without creating any `SUPER_ADMIN` role.
 */
export async function syncSystemPermissionsCatalog(
  tx: Prisma.TransactionClient
): Promise<Map<string, string>> {
  const keyToId = new Map<string, string>();
  const existing = await tx.permission.findMany({
    select: { id: true, key: true },
  });
  for (const p of existing) {
    keyToId.set(p.key, p.id);
  }

  for (const perm of SERVER_PERMISSION_CATALOG) {
    if (!keyToId.has(perm.key)) {
      const created = await tx.permission.upsert({
        where: { key: perm.key },
        update: {
          module: perm.module,
          label: perm.label,
          description: perm.description,
          sensitive: perm.sensitive,
        },
        create: {
          key: perm.key,
          module: perm.module,
          label: perm.label,
          description: perm.description,
          sensitive: perm.sensitive,
        },
      });
      keyToId.set(created.key, created.id);
    }
  }

  return keyToId;
}

export async function provisionDefaultOrganizationRoles(
  tx: Prisma.TransactionClient,
  organizationId: string
): Promise<{ adminRoleId: string; roleIdsByName: Record<string, string> }> {
  const permIdsByKey = await syncSystemPermissionsCatalog(tx);
  const roleIdsByName: Record<string, string> = {};

  for (const def of DEFAULT_ROLE_DEFINITIONS) {
    const existingRole = await tx.role.findFirst({
      where: {
        organizationId,
        name: { equals: def.name, mode: "insensitive" },
      },
      select: { id: true },
    });

    const role =
      existingRole ??
      (await tx.role.create({
        data: {
          organizationId,
          name: def.name,
          description: def.description,
          isSystem: true,
        },
      }));

    roleIdsByName[def.name] = role.id;

    if (!existingRole) {
      const rpRows = def.permissions
        .map((key) => permIdsByKey.get(key))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({
          roleId: role.id,
          permissionId,
        }));

      if (rpRows.length > 0) {
        await tx.rolePermission.createMany({
          data: rpRows,
          skipDuplicates: true,
        });
      }
    }
  }

  return {
    adminRoleId: roleIdsByName.ADMIN,
    roleIdsByName,
  };
}

