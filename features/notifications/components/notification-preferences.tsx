"use client";

import { useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  Mail,
  MessageSquare,
  Moon,
  RotateCcw,
  Volume2,
} from "lucide-react";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type {
  EmailNotificationToggles,
  InAppNotificationToggles,
  NotificationPreferencesState,
  WhatsAppNotificationToggles,
} from "@/types/settings";

interface NotificationPreferencesProps {
  preferences: NotificationPreferencesState;
  onSave: (next: NotificationPreferencesState) => void;
  onToggleAll: (enabled: boolean) => void;
}

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        checked
          ? "border-primary bg-primary"
          : "border-border bg-muted"
      )}
    >
      <span
        className={cn(
          "pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
          checked ? "translate-x-4" : "translate-x-0.5"
        )}
      />
    </button>
  );
}

const EMAIL_ITEMS: readonly {
  key: keyof EmailNotificationToggles;
  label: string;
  description: string;
}[] = [
  {
    key: "campaignCompleted",
    label: "Campaign Completed",
    description: "Receive summary reports once a broadcast finishes sending.",
  },
  {
    key: "campaignFailed",
    label: "Campaign Failed",
    description: "Alert immediately when a scheduled campaign fails validation.",
  },
  {
    key: "newIncomingMessage",
    label: "New Incoming Message",
    description: "Send email alerts when a new customer WhatsApp message arrives.",
  },
  {
    key: "newContactAdded",
    label: "New Contact Added",
    description: "Notify when contacts are created manually or via import.",
  },
  {
    key: "newTeamMemberJoined",
    label: "New Team Member Joined",
    description: "Notify workspace admins when an invited teammate joins.",
  },
  {
    key: "teamInvitations",
    label: "Team Invitations",
    description: "Updates on workspace invite delivery and expiry events.",
  },
  {
    key: "apiConnectionIssues",
    label: "API Connection Issues",
    description: "Alert when demo or cloud channel connectivity degrades.",
  },
  {
    key: "webhookFailures",
    label: "Webhook Failures",
    description: "Notify on repeated 4xx/5xx webhook callback failures.",
  },
  {
    key: "securityAlerts",
    label: "Security Alerts",
    description: "Password changes, 2FA updates, and blocked login attempts.",
  },
  {
    key: "weeklyPerformanceSummary",
    label: "Weekly Performance Summary",
    description: "Digest of conversation volume, SLAs, and campaign read rates.",
  },
];

const IN_APP_ITEMS: readonly {
  key: keyof InAppNotificationToggles;
  label: string;
  description: string;
}[] = [
  {
    key: "newMessages",
    label: "New Messages",
    description: "Badge & toast notification for incoming customer replies.",
  },
  {
    key: "unreadConversations",
    label: "Unread Conversations",
    description: "Highlight unassigned or unread threads in the inbox.",
  },
  {
    key: "campaignStatusUpdates",
    label: "Campaign Status Updates",
    description: "Notify when broadcasts transition between running and sent.",
  },
  {
    key: "contactImportCompleted",
    label: "Contact Import Completed",
    description: "Banner alert once CSV import parsing finishes.",
  },
  {
    key: "templateApprovalUpdates",
    label: "Template Approval Updates",
    description: "Notify when template statuses change (Approved / Rejected).",
  },
  {
    key: "teamActivity",
    label: "Team Activity",
    description: "Mentions, assignments, and internal conversation notes.",
  },
  {
    key: "systemAlerts",
    label: "System Alerts",
    description: "Important workspace maintenance and demo environment notices.",
  },
];

const WHATSAPP_ITEMS: readonly {
  key: keyof WhatsAppNotificationToggles;
  label: string;
  description: string;
}[] = [
  {
    key: "campaignCompletionAlerts",
    label: "Campaign Completion Alerts",
    description: "Simulated WhatsApp alert to admins when campaigns finish.",
  },
  {
    key: "failedCampaignAlerts",
    label: "Failed Campaign Alerts",
    description: "Simulated immediate ping if a dispatch encounters errors.",
  },
  {
    key: "dailyUsageSummary",
    label: "Daily Usage Summary",
    description: "Evening digest of daily WhatsApp message counts.",
  },
  {
    key: "importantAccountAlerts",
    label: "Important Account Alerts",
    description: "Quality rating drops or messaging tier threshold alerts.",
  },
];

export function NotificationPreferences({
  preferences,
  onSave,
  onToggleAll,
}: NotificationPreferencesProps) {
  const [draft, setDraft] = useState<NotificationPreferencesState>(preferences);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(preferences);

  return (
    <div className="space-y-6">
      {/* Delivery Controls & Global Actions */}
      <SettingsSectionCard
        title="Notification Preferences"
        description="Global controls, Do Not Disturb schedule, and desktop sound behavior."
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            {isDirty ? (
              <Badge variant="warning">Unsaved changes</Badge>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onToggleAll(true)}
            >
              <Bell className="mr-1.5 h-3.5 w-3.5" />
              Enable All
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onToggleAll(false)}
            >
              <BellOff className="mr-1.5 h-3.5 w-3.5" />
              Disable All
            </Button>
          </div>
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              {isDirty
                ? "Notification preference changes have not been saved yet."
                : "All notification preferences are saved."}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isDirty}
                onClick={() => setDraft(preferences)}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!isDirty}
                onClick={() => onSave(draft)}
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Save Changes
              </Button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="flex items-start gap-2.5">
                <Moon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Do Not Disturb
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Pause all non-critical in-app alerts temporarily.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={draft.controls.doNotDisturb}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    controls: { ...p.controls, doNotDisturb: next },
                  }))
                }
                ariaLabel="Toggle Do Not Disturb"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="flex items-start gap-2.5">
                <Volume2 className="mt-0.5 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Notification Sound
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Play subtle chime for live inbox messages.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={draft.controls.soundEnabled}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    controls: { ...p.controls, soundEnabled: next },
                  }))
                }
                ariaLabel="Toggle notification sound"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Quiet Hours
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Suppress notifications overnight in your selected timezone.
                </p>
              </div>
              <ToggleSwitch
                checked={draft.controls.quietHoursEnabled}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    controls: { ...p.controls, quietHoursEnabled: next },
                  }))
                }
                ariaLabel="Toggle quiet hours"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Desktop Notifications
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Browser push alert preference (simulated locally).
                </p>
              </div>
              <ToggleSwitch
                checked={draft.controls.desktopNotificationsEnabled}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    controls: {
                      ...p.controls,
                      desktopNotificationsEnabled: next,
                    },
                  }))
                }
                ariaLabel="Toggle desktop notifications"
              />
            </div>
          </div>

          {draft.controls.quietHoursEnabled ? (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-3.5 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Quiet Hours Start
                </label>
                <Input
                  type="time"
                  value={draft.controls.quietHoursStart}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      controls: {
                        ...p.controls,
                        quietHoursStart: e.target.value,
                      },
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Quiet Hours End
                </label>
                <Input
                  type="time"
                  value={draft.controls.quietHoursEnd}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      controls: { ...p.controls, quietHoursEnd: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Timezone
                </label>
                <Select
                  value={draft.controls.timezone}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      controls: { ...p.controls, timezone: e.target.value },
                    }))
                  }
                >
                  <option value="America/Los_Angeles">
                    America/Los_Angeles
                  </option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                </Select>
              </div>
            </div>
          ) : null}
        </div>
      </SettingsSectionCard>

      {/* Email Notifications */}
      <SettingsSectionCard
        title="Email Notifications"
        description="Choose which workspace alerts are routed to your team email inbox."
        headerRight={<Mail className="h-4 w-4 text-muted-foreground" />}
      >
        <div className="divide-y divide-border">
          {EMAIL_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="text-xs font-medium text-foreground">
                  {item.label}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {item.description}
                </p>
              </div>
              <ToggleSwitch
                checked={draft.email[item.key]}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    email: { ...p.email, [item.key]: next },
                  }))
                }
                ariaLabel={`Toggle email ${item.label}`}
              />
            </div>
          ))}
        </div>
      </SettingsSectionCard>

      {/* In-App Notifications */}
      <SettingsSectionCard
        title="In-App Notifications"
        description="Control real-time alerts inside the ConnectFlow dashboard."
        headerRight={<Bell className="h-4 w-4 text-muted-foreground" />}
      >
        <div className="divide-y divide-border">
          {IN_APP_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="text-xs font-medium text-foreground">
                  {item.label}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {item.description}
                </p>
              </div>
              <ToggleSwitch
                checked={draft.inApp[item.key]}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    inApp: { ...p.inApp, [item.key]: next },
                  }))
                }
                ariaLabel={`Toggle in-app ${item.label}`}
              />
            </div>
          ))}
        </div>
      </SettingsSectionCard>

      {/* WhatsApp Notifications */}
      <SettingsSectionCard
        title="WhatsApp Notifications"
        description="Optional administrative notifications via WhatsApp (Demo Mode preview)."
        headerRight={<MessageSquare className="h-4 w-4 text-primary" />}
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              {isDirty ? "Save changes to persist preferences." : "Synced."}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isDirty}
                onClick={() => setDraft(preferences)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!isDirty}
                onClick={() => onSave(draft)}
              >
                Save Changes
              </Button>
            </div>
          </>
        }
      >
        <div className="divide-y divide-border">
          {WHATSAPP_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="text-xs font-medium text-foreground">
                  {item.label}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {item.description}
                </p>
              </div>
              <ToggleSwitch
                checked={draft.whatsapp[item.key]}
                onChange={(next) =>
                  setDraft((p) => ({
                    ...p,
                    whatsapp: { ...p.whatsapp, [item.key]: next },
                  }))
                }
                ariaLabel={`Toggle WhatsApp ${item.label}`}
              />
            </div>
          ))}
        </div>
      </SettingsSectionCard>
    </div>
  );
}

