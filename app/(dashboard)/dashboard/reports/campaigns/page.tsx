import type { Metadata } from "next";
import { CampaignReportsWorkspace } from "@/components/reports/campaign-reports-workspace";

export const metadata: Metadata = {
  title: "Campaign Reports",
};

export default function CampaignReportsPage() {
  return <CampaignReportsWorkspace />;
}
