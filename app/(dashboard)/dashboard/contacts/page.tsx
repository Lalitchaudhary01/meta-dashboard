import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Contacts" };

export default function ContactsPage() {
  return <ComingSoonPage path="/dashboard/contacts" />;
}

