import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsSettingsPage() {
  return <ComingSoonPage path="/dashboard/settings/notifications" />;
}

