import { CRITICAL_SELF_LOCK_PERMISSIONS } from "@/config/permissions";
import type { AuditLogEntry, TeamMember } from "@/types/admin";

export function buildTeamMembersCsv(members: readonly TeamMember[]): string {
  const header = [
    "Name",
    "Email",
    "Role",
    "Department",
    "Assigned Conversations",
    "Status",
    "Last Active",
    "Joined Date",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = members.map((m) =>
    [
      esc(m.name),
      esc(m.email),
      esc(m.roleName),
      esc(m.department),
      String(m.assignedConversations),
      esc(m.status),
      esc(m.lastActive),
      esc(m.joinedDate),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function buildAuditLogsCsv(logs: readonly AuditLogEntry[]): string {
  const header = [
    "Timestamp",
    "User",
    "Category",
    "Module",
    "Action",
    "Activity",
    "Affected Resource",
    "Demo IP",
    "Status",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [
      esc(l.timestamp),
      esc(l.user),
      esc(l.category),
      esc(l.module),
      esc(l.action),
      esc(l.activity),
      esc(l.affectedResource),
      esc(l.demoIpAddress),
      esc(l.status),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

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

