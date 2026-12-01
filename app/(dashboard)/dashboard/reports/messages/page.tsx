import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Message Reports" };

export default function MessageReportsPage() {
  return <ComingSoonPage path="/dashboard/reports/messages" />;
}

