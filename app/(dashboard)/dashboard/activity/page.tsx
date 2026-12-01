import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Activity Logs" };

export default function ActivityPage() {
  return <ComingSoonPage path="/dashboard/activity" />;
}

