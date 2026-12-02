import type { Metadata } from "next";
import { AnalyticsWorkspace } from "@/features/analytics";

export const metadata: Metadata = {
  title: "Analytics",
  description:
    "Understand your WhatsApp messaging performance and customer engagement.",
};

export default function AnalyticsPage() {
  return <AnalyticsWorkspace />;
}
