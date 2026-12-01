import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return <ComingSoonPage path="/dashboard/analytics" />;
}

