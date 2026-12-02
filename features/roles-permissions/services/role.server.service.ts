import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import {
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
    permissionKeys: input.permissions,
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

  if (isAdminRoleName(role.name) && !ctx.roleNames.some(isAdminRoleName)) {
    throw new Error("Only an ADMIN can modify ADMIN role permissions.");
  }

  if (!preventsSelfAdminLockout(role.name, input.permissions)) {
    throw new Error(
      "Critical Admin permissions cannot be revoked from the ADMIN role."
    );
  }

  const count = await replaceRolePermissions(role.id, input.permissions);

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

