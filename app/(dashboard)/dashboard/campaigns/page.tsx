import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Campaigns" };

export default function CampaignsPage() {
  return <ComingSoonPage path="/dashboard/campaigns" />;
}

