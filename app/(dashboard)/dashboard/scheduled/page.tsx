import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Scheduled Messages" };

export default function ScheduledPage() {
  return <ComingSoonPage path="/dashboard/scheduled" />;
}

