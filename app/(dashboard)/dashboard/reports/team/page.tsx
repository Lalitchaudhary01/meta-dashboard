import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Team Performance" };

export default function TeamPerformancePage() {
  return <ComingSoonPage path="/dashboard/reports/team" />;
}

