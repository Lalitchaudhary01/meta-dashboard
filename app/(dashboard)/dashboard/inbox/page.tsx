import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "WhatsApp Inbox" };

export default function InboxPage() {
  return <ComingSoonPage path="/dashboard/inbox" />;
}

