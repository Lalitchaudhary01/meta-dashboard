import type { Metadata } from "next";
import { BillingWorkspace } from "@/features/billing";

export const metadata: Metadata = { title: "Billing & Usage" };

export default function BillingPage() {
  return <BillingWorkspace />;
}
