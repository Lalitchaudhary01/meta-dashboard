import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return <ComingSoonPage path="/dashboard/integrations" />;
}

