import type { Metadata } from "next";
import { AutomationWorkspace } from "@/features/automation";

export const metadata: Metadata = {
  title: "Automation",
  description: "Automate repetitive customer conversations and follow-ups.",
};

export default function AutomationPage() {
  return <AutomationWorkspace />;
}
