import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Security" };

export default function SecuritySettingsPage() {
  return <ComingSoonPage path="/dashboard/settings/security" />;
}

