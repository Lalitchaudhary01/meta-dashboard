import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Automation" };

export default function AutomationPage() {
  return <ComingSoonPage path="/dashboard/automation" />;
}

