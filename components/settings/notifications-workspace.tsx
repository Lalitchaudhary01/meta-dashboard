"use client";

import { SettingsLayout } from "@/components/settings/settings-layout";
import { NotificationHistory } from "@/components/settings/notification-history";
import { NotificationPreferences } from "@/components/settings/notification-preferences";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";

export function NotificationsWorkspace() {
  const { notificationPrefs, notificationHistory } = useCrmState();
  const { toast } = useToast();

  const prefsKey = JSON.stringify(notificationPrefs);

  return (
    <SettingsLayout
      title="Notifications"
      description="Control which activities and updates you want to receive."
    >
      <NotificationPreferences
        key={prefsKey}
        preferences={notificationPrefs}
        onSave={(next) => {
          crmActions.updateNotificationPrefs(next);
          toast({
            title: "Notification preferences saved",
            description: "Updated email, in-app, and quiet-hours settings.",
            tone: "success",
          });
        }}
        onToggleAll={(enabled) => {
          crmActions.setAllNotificationsEnabled(enabled);
          toast({
            title: enabled
              ? "All notification channels enabled"
              : "All notification channels disabled",
            description:
              "Updated Email, In-App, and WhatsApp notification toggles.",
            tone: "info",
          });
        }}
      />

      <NotificationHistory
        items={notificationHistory}
        onMarkRead={(id) => {
          crmActions.markNotificationRead(id);
        }}
        onMarkAllRead={() => {
          crmActions.markAllNotificationsRead();
          toast({
            title: "All notifications marked as read",
            tone: "success",
          });
        }}
        onDelete={(id) => {
          crmActions.deleteNotification(id);
          toast({
            title: "Notification removed",
          });
        }}
      />
    </SettingsLayout>
  );
}

