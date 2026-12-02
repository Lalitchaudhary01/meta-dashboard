import type { Metadata } from "next";
import { AutomationWorkspace } from "@/components/automation/automation-workspace";

export const metadata: Metadata = {
  title: "Automation",
  description: "Automate repetitive customer conversations and follow-ups.",
};

export default function AutomationPage() {
  return <AutomationWorkspace />;
}
