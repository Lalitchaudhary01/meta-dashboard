import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Team Members" };

export default function TeamPage() {
  return <ComingSoonPage path="/dashboard/team" />;
}

