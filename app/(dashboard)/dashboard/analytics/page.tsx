import type { Metadata } from "next";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";

export const metadata: Metadata = {
  title: "Analytics",
  description:
    "Understand your WhatsApp messaging performance and customer engagement.",
};

export default function AnalyticsPage() {
  return <AnalyticsWorkspace />;
}
