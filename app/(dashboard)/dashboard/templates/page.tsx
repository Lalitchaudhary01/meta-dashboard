import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Message Templates" };

export default function TemplatesPage() {
  return <ComingSoonPage path="/dashboard/templates" />;
}

