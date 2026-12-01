import type { Metadata } from "next";
import { OverviewDashboard } from "@/components/dashboard/overview-dashboard";
import { getDemoDashboardOverview } from "@/config/dashboard";

export const metadata: Metadata = {
  title: "Overview",
  description:
    "Monitor your messaging activity and business communication performance.",
};

export default function DashboardOverviewPage() {
  const initialData = getDemoDashboardOverview({ preset: "last_30_days" });

  return <OverviewDashboard initialData={initialData} />;
}

