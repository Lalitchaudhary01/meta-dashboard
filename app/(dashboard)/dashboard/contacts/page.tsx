import type { Metadata } from "next";
import { ContactsWorkspace } from "@/components/contacts/contacts-workspace";

export const metadata: Metadata = {
  title: "Contacts",
  description:
    "Manage your customers, leads and WhatsApp communication directory.",
};

export default function ContactsPage() {
  return <ContactsWorkspace />;
}
