import type { AuditLogEntry } from "@/types/admin";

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

