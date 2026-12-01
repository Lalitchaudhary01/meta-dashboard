import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Contact Groups" };

export default function GroupsPage() {
  return <ComingSoonPage path="/dashboard/groups" />;
}

