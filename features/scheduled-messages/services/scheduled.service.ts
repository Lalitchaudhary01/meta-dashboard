import type { ScheduledMessage } from "@/types/modules";

export function buildScheduledMessagesCsv(
  messages: readonly ScheduledMessage[]
): string {
  const header = [
    "Recipient",
    "Phone",
    "Type",
    "Date",
    "Time",
    "Timezone",
    "Status",
    "Created By",
    "Preview",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = messages.map((m) =>
    [
      esc(m.recipientName),
      esc(m.phoneNumber),
      esc(m.messageType),
      esc(m.scheduledDate),
      esc(m.scheduledTime),
      esc(m.timezone),
      esc(m.status),
      esc(m.createdBy),
      esc(m.messagePreview),
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

