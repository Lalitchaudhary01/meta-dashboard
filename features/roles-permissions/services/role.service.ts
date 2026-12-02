import { CRITICAL_SELF_LOCK_PERMISSIONS } from "@/config/permissions";

export function isCriticalSelfPermissionLocked(
  roleId: string,
  permissionId: string,
  currentUserRoleId: string
): boolean {
  return (
    roleId === currentUserRoleId &&
    CRITICAL_SELF_LOCK_PERMISSIONS.includes(permissionId)
  );
}

