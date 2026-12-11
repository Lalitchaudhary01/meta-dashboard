import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import {
  ALL_SERVER_PERMISSION_KEYS,
  isAdminRoleName,
  isDisallowedRoleName,
  preventsSelfAdminLockout,
} from "@/lib/permissions";
import {
  createOrganizationRoleWithPermissions,
  findOrganizationRoleById,
  findOrganizationRoleByName,
  replaceRolePermissions,
} from "../repositories/role.repository";

export async function createCustomRole(
  ctx: AuthSessionContext,
  input: {
    name: string;
    description: string;
    permissions: string[];
  }
) {
  if (isDisallowedRoleName(input.name)) {
    throw new Error("Super Admin role is not permitted in workspace RBAC.");
  }

  const normalizedPermissions = Array.from(new Set(input.permissions));
  const unknownPerm = normalizedPermissions.find(
    (p) => !ALL_SERVER_PERMISSION_KEYS.includes(p)
  );
  if (unknownPerm) {
    throw new Error(`Invalid or unrecognized permission key: ${unknownPerm}`);
  }

  const actorIsAdmin = ctx.roleNames.some(isAdminRoleName);
  if (!actorIsAdmin) {
    const unauthorizedPerm = normalizedPermissions.find(
      (p) => !ctx.permissions.includes(p)
    );
    if (unauthorizedPerm) {
      throw new Error(
        `Privilege escalation blocked: cannot grant permission "${unauthorizedPerm}" that you do not hold.`
      );
    }
  }

  const duplicate = await findOrganizationRoleByName(
    ctx.organizationId,
    input.name
  );
  if (duplicate) {
    throw new Error("A role with this name already exists.");
  }

  const role = await createOrganizationRoleWithPermissions({
    organizationId: ctx.organizationId,
    name: input.name,
    description: input.description,
    permissionKeys: normalizedPermissions,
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

  return { id: role.id };
}

export async function updateRolePermissionsForOrg(
  ctx: AuthSessionContext,
  input: {
    roleId: string;
    permissions: string[];
  }
) {
  const role = await findOrganizationRoleById(ctx.organizationId, input.roleId);
  if (!role) {
    throw new Error("Role not found in this organization.");
  }

  const normalizedPermissions = Array.from(new Set(input.permissions));
  const unknownPerm = normalizedPermissions.find(
    (p) => !ALL_SERVER_PERMISSION_KEYS.includes(p)
  );
  if (unknownPerm) {
    throw new Error(`Invalid or unrecognized permission key: ${unknownPerm}`);
  }

  const actorIsAdmin = ctx.roleNames.some(isAdminRoleName);
  if (isAdminRoleName(role.name) && !actorIsAdmin) {
    throw new Error("Only an ADMIN can modify ADMIN role permissions.");
  }

  if (!actorIsAdmin) {
    const unauthorizedPerm = normalizedPermissions.find(
      (p) => !ctx.permissions.includes(p)
    );
    if (unauthorizedPerm) {
      throw new Error(
        `Privilege escalation blocked: cannot grant permission "${unauthorizedPerm}" that you do not hold.`
      );
    }
  }

  if (!preventsSelfAdminLockout(role.name, normalizedPermissions)) {
    throw new Error(
      "Critical Admin permissions cannot be revoked from the ADMIN role."
    );
  }

  const count = await replaceRolePermissions(role.id, normalizedPermissions);

  await recordActivityLog(ctx, {
    module: "Roles & Permissions",
    category: "Permissions",
    action: "UPDATED",
    entityType: "Role",
    entityId: role.id,
    affectedResource: role.name,
    description: `Updated ${count} permission(s) for role ${role.name}`,
    isSecurityEvent: true,
  });

  return { count };
}

