import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Campaign Reports" };

export default function CampaignReportsPage() {
  return <ComingSoonPage path="/dashboard/reports/campaigns" />;
}

