"use client";

import { useState } from "react";
import { Monitor, Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/utils";
import type { WhatsAppBusinessAccount } from "@/types/admin";
import type {
  MessagingPreferencesSettings,
  RegionalPreferencesSettings,
  TimeFormatOption,
  UiDensityOption,
  WorkspaceAppPreferences,
} from "@/types/settings";

export function RegionalPreferencesCard({
  regional,
  onSave,
}: {
  regional: RegionalPreferencesSettings;
  onSave: (next: RegionalPreferencesSettings) => void;
}) {
  const [draft, setDraft] = useState<RegionalPreferencesSettings>(regional);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(regional);

  return (
    <SettingsSectionCard
      title="Regional Preferences"
      description="Formatting defaults for timestamps, currency estimates, and calendars."
      headerRight={
        isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null
      }
      footer={
        <>
          <span className="text-[11px] text-muted-foreground">
            {isDirty ? "Modified regional formatting preferences." : "Saved."}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isDirty}
              onClick={() => setDraft(regional)}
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Default Language
          </label>
          <Select
            value={draft.defaultLanguage}
            onChange={(e) =>
              setDraft((p) => ({ ...p, defaultLanguage: e.target.value }))
            }
          >
            <option value="English (US)">English (US)</option>
            <option value="English (UK)">English (UK)</option>
            <option value="Spanish">Spanish</option>
            <option value="Portuguese (BR)">Portuguese (BR)</option>
            <option value="German">German</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Timezone
          </label>
          <Select
            value={draft.timezone}
            onChange={(e) =>
              setDraft((p) => ({ ...p, timezone: e.target.value }))
            }
          >
            <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
            <option value="America/New_York">America/New_York (ET)</option>
            <option value="Europe/London">Europe/London (GMT)</option>
            <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
            <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Date Format
          </label>
          <Select
            value={draft.dateFormat}
            onChange={(e) =>
              setDraft((p) => ({ ...p, dateFormat: e.target.value }))
            }
          >
            <option value="MMM DD, YYYY">MMM DD, YYYY (Dec 02, 2026)</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY (02/12/2026)</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-02)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Time Format
          </label>
          <Select
            value={draft.timeFormat}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                timeFormat: e.target.value as TimeFormatOption,
              }))
            }
          >
            <option value="12h">12-hour (02:30 PM)</option>
            <option value="24h">24-hour (14:30)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Currency
          </label>
          <Select
            value={draft.currency}
            onChange={(e) =>
              setDraft((p) => ({ ...p, currency: e.target.value }))
            }
          >
            <option value="USD ($)">USD ($)</option>
            <option value="EUR (€)">EUR (€)</option>
            <option value="GBP (£)">GBP (£)</option>
            <option value="INR (₹)">INR (₹)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Week Start Day
          </label>
          <Select
            value={draft.weekStartDay}
            onChange={(e) =>
              setDraft((p) => ({ ...p, weekStartDay: e.target.value }))
            }
          >
            <option value="Monday">Monday</option>
            <option value="Sunday">Sunday</option>
            <option value="Saturday">Saturday</option>
          </Select>
        </div>
      </div>
    </SettingsSectionCard>
  );
}

export function MessagingPreferencesCard({
  messaging,
  whatsappAccounts,
  onSave,
}: {
  messaging: MessagingPreferencesSettings;
  whatsappAccounts: readonly WhatsAppBusinessAccount[];
  onSave: (next: MessagingPreferencesSettings) => void;
}) {
  const [draft, setDraft] = useState<MessagingPreferencesSettings>(messaging);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(messaging);

  return (
    <SettingsSectionCard
      title="Messaging Preferences"
      description="Defaults applied when composing campaigns, templates, and inbox replies."
      headerRight={
        isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null
      }
      footer={
        <>
          <span className="text-[11px] text-muted-foreground">
            {isDirty ? "Messaging defaults updated." : "Saved."}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isDirty}
              onClick={() => setDraft(messaging)}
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
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Default WhatsApp Account
            </label>
            <Select
              value={draft.defaultWhatsAppAccountId}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  defaultWhatsAppAccountId: e.target.value,
                }))
              }
            >
              {whatsappAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.businessName} ({acc.connectionStatus})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Default Message Language
            </label>
            <Select
              value={draft.defaultMessageLanguage}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  defaultMessageLanguage: e.target.value,
                }))
              }
            >
              <option value="en_US">English (en_US)</option>
              <option value="en_GB">English UK (en_GB)</option>
              <option value="es">Spanish (es)</option>
              <option value="hi">Hindi (hi)</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Default Country Code
            </label>
            <Input
              value={draft.defaultCountryCode}
              onChange={(e) =>
                setDraft((p) => ({ ...p, defaultCountryCode: e.target.value }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Default Template Category
            </label>
            <Select
              value={draft.defaultTemplateCategory}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  defaultTemplateCategory: e.target
                    .value as MessagingPreferencesSettings["defaultTemplateCategory"],
                }))
              }
            >
              <option value="Utility">Utility</option>
              <option value="Marketing">Marketing</option>
              <option value="Authentication">Authentication</option>
            </Select>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border pt-4">
          <p className="text-xs font-semibold text-foreground">
            Message Preview Preferences
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
            <Checkbox
              checked={draft.showTemplatePreviews}
              onCheckedChange={(next) =>
                setDraft((p) => ({ ...p, showTemplatePreviews: next }))
              }
              ariaLabel="Show live template variable previews"
            />
            <div>
              <p className="font-medium text-foreground">
                Show sample variable substitution in template previews
              </p>
              <p className="text-[11px] text-muted-foreground">
                Replaces placeholders like {"{{1}}"} with realistic sample data
                inside composers.
              </p>
            </div>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
            <Checkbox
              checked={draft.includeOptOutReminder}
              onCheckedChange={(next) =>
                setDraft((p) => ({ ...p, includeOptOutReminder: next }))
              }
              ariaLabel="Include opt-out reminder footer"
            />
            <div>
              <p className="font-medium text-foreground">
                Prompt opt-out footer on Marketing templates
              </p>
              <p className="text-[11px] text-muted-foreground">
                Displays a compliance reminder when drafting promotional
                broadcasts.
              </p>
            </div>
          </label>
        </div>
      </div>
    </SettingsSectionCard>
  );
}

export function AppearanceAndWorkspaceCard({
  workspacePrefs,
  onSave,
}: {
  workspacePrefs: WorkspaceAppPreferences;
  onSave: (next: WorkspaceAppPreferences) => void;
}) {
  const hydrated = useHydrated();
  const { theme, setTheme } = useTheme();
  const { isCollapsed, setCollapsed } = useSidebar();
  const [draft, setDraft] = useState<WorkspaceAppPreferences>(workspacePrefs);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(workspacePrefs);

  const activeTheme = hydrated ? theme : "system";

  return (
    <div className="space-y-6">
      <SettingsSectionCard
        title="Appearance"
        description="Customize theme mode, sidebar layout, and interface density."
      >
        <div className="space-y-5">
          {/* Theme Picker */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">Color Theme</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {[
                { id: "light", label: "Light Theme", icon: Sun },
                { id: "dark", label: "Dark Theme", icon: Moon },
                { id: "system", label: "System Theme", icon: Monitor },
              ].map((option) => {
                const Icon = option.icon;
                const active = activeTheme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setTheme(option.id)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:bg-muted/40"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sidebar & Density */}
          <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                Sidebar Preference
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={!isCollapsed ? "default" : "outline"}
                  onClick={() => setCollapsed(false)}
                >
                  <PanelLeftOpen className="mr-1.5 h-3.5 w-3.5" />
                  Expanded
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isCollapsed ? "default" : "outline"}
                  onClick={() => setCollapsed(true)}
                >
                  <PanelLeftClose className="mr-1.5 h-3.5 w-3.5" />
                  Collapsed
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">UI Density</p>
              <div className="flex gap-2">
                {(["comfortable", "compact"] as const).map((density) => (
                  <Button
                    key={density}
                    type="button"
                    size="sm"
                    variant={draft.uiDensity === density ? "default" : "outline"}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        uiDensity: density as UiDensityOption,
                      }))
                    }
                  >
                    {density === "comfortable" ? "Comfortable" : "Compact"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Workspace Preferences"
        description="Default navigation routes, date windows, and dashboard layout behaviors."
        headerRight={
          isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              {isDirty ? "Workspace preferences modified." : "Saved."}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isDirty}
                onClick={() => setDraft(workspacePrefs)}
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
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Default Landing Page
              </label>
              <Select
                value={draft.defaultLandingPage}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    defaultLandingPage: e.target
                      .value as WorkspaceAppPreferences["defaultLandingPage"],
                  }))
                }
              >
                <option value="/dashboard">Overview (/dashboard)</option>
                <option value="/dashboard/inbox">WhatsApp Inbox</option>
                <option value="/dashboard/campaigns">Campaigns</option>
                <option value="/dashboard/analytics">Analytics</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Default Analytics Date Range
              </label>
              <Select
                value={draft.defaultDateRange}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    defaultDateRange: e.target
                      .value as WorkspaceAppPreferences["defaultDateRange"],
                  }))
                }
              >
                <option value="today">Today</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="last_90_days">Last 90 Days</option>
              </Select>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border pt-4">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
              <div>
                <p className="font-medium text-foreground">
                  Display Workspace Name in Header
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Shows the active organization title next to breadcrumbs.
                </p>
              </div>
              <Checkbox
                checked={draft.showWorkspaceNameInHeader}
                onCheckedChange={(next) =>
                  setDraft((p) => ({ ...p, showWorkspaceNameInHeader: next }))
                }
                ariaLabel="Display workspace name in header"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
              <div>
                <p className="font-medium text-foreground">
                  Show Overview Summary Metrics Banner
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Includes quick KPI comparison hints on dashboard overview
                  cards.
                </p>
              </div>
              <Checkbox
                checked={draft.showDemoSummaryBanner}
                onCheckedChange={(next) =>
                  setDraft((p) => ({ ...p, showDemoSummaryBanner: next }))
                }
                ariaLabel="Show summary banner"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
              <div>
                <p className="font-medium text-foreground">
                  Prefer Compact Data Table Rows
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Reduces vertical padding in directory and log tables.
                </p>
              </div>
              <Checkbox
                checked={draft.compactTableRows}
                onCheckedChange={(next) =>
                  setDraft((p) => ({ ...p, compactTableRows: next }))
                }
                ariaLabel="Compact table rows"
              />
            </label>
          </div>
        </div>
      </SettingsSectionCard>
    </div>
  );
}

