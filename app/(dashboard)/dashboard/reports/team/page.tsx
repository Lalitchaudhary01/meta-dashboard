import type { Metadata } from "next";
import { TeamPerformanceWorkspace } from "@/components/reports/team-performance-workspace";

export const metadata: Metadata = {
  title: "Team Performance",
};

export default function TeamPerformancePage() {
  return <TeamPerformanceWorkspace />;
}
