import type { Metadata } from "next";
import { CampaignReportsWorkspace } from "@/features/campaign-reports";

export const metadata: Metadata = {
  title: "Campaign Reports",
};

export default function CampaignReportsPage() {
  return <CampaignReportsWorkspace />;
}
