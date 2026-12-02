import type { Metadata } from "next";
import { NotificationsWorkspace } from "@/components/settings/notifications-workspace";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsSettingsPage() {
  return <NotificationsWorkspace />;
}
