import type { Metadata } from "next";
import { ScheduledWorkspace } from "@/components/scheduled/scheduled-workspace";

export const metadata: Metadata = {
  title: "Scheduled Messages",
  description: "Plan and manage messages scheduled for future delivery.",
};

export default function ScheduledPage() {
  return <ScheduledWorkspace />;
}
