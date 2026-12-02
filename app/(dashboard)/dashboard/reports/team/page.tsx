import type { Metadata } from "next";
import { TeamPerformanceWorkspace } from "@/features/team-performance";

export const metadata: Metadata = {
  title: "Team Performance",
};

export default function TeamPerformancePage() {
  return <TeamPerformanceWorkspace />;
}
