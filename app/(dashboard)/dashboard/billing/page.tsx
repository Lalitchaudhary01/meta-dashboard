import type { Metadata } from "next";
import { BillingWorkspace } from "@/components/billing/billing-workspace";

export const metadata: Metadata = { title: "Billing & Usage" };

export default function BillingPage() {
  return <BillingWorkspace />;
}
