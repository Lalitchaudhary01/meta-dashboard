import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Billing & Usage" };

export default function BillingPage() {
  return <ComingSoonPage path="/dashboard/billing" />;
}

