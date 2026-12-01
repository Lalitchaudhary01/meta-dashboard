import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "WhatsApp Accounts" };

export default function WhatsAppChannelPage() {
  return <ComingSoonPage path="/dashboard/channels/whatsapp" />;
}

