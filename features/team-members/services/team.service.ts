import type { TeamMember } from "@/types/admin";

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

