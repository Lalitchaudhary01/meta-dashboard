import type { Metadata } from "next";
import { NotificationsWorkspace } from "@/features/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsSettingsPage() {
  return <NotificationsWorkspace />;
}
