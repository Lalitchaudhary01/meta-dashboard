import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "API & Webhooks" };

export default function DevelopersPage() {
  return <ComingSoonPage path="/dashboard/developers" />;
}

