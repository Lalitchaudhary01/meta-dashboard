"use client";

import { useState } from "react";
import { Building2, Globe, Palette, Sparkles } from "lucide-react";

import { BusinessInformationForm } from "@/components/settings/business-information-form";
import {
  AppearanceAndWorkspaceCard,
  MessagingPreferencesCard,
  RegionalPreferencesCard,
} from "@/components/settings/general-preferences-panels";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { WorkspaceProfileForm } from "@/components/settings/workspace-profile-form";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";

type GeneralTab = "profile" | "regional" | "appearance";

const TABS: readonly {
  id: GeneralTab;
  label: string;
  icon: typeof Building2;
}[] = [
  { id: "profile", label: "Profile & Business", icon: Building2 },
  { id: "regional", label: "Regional & Messaging", icon: Globe },
  { id: "appearance", label: "Appearance & Workspace", icon: Palette },
];

export function GeneralSettingsWorkspace() {
  const { workspaceSettings, whatsappAccounts } = useCrmState();
  const { toast } = useToast();
  const [tab, setTab] = useState<GeneralTab>("profile");

  return (
    <SettingsLayout
      title="General Settings"
      description="Manage your workspace profile and application preferences."
    >
      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === "profile" ? (
        <div className="space-y-6">
          <WorkspaceProfileForm
            key={JSON.stringify(workspaceSettings.profile)}
            profile={workspaceSettings.profile}
            onSave={(profile) => {
              crmActions.updateWorkspaceSettings({ profile });
              toast({
                title: "Workspace profile saved",
                description: "Updated company identity details in demo state.",
                tone: "success",
              });
            }}
          />
          <BusinessInformationForm
            key={JSON.stringify(workspaceSettings.business)}
            business={workspaceSettings.business}
            onSave={(business) => {
              crmActions.updateWorkspaceSettings({ business });
              toast({
                title: "Business information saved",
                description: "Updated address and business timezone defaults.",
                tone: "success",
              });
            }}
          />
        </div>
      ) : null}

      {tab === "regional" ? (
        <div className="space-y-6">
          <RegionalPreferencesCard
            key={JSON.stringify(workspaceSettings.regional)}
            regional={workspaceSettings.regional}
            onSave={(regional) => {
              crmActions.updateWorkspaceSettings({ regional });
              toast({
                title: "Regional preferences saved",
                description: "Updated date, time, language, and currency formats.",
                tone: "success",
              });
            }}
          />
          <MessagingPreferencesCard
            key={JSON.stringify(workspaceSettings.messaging)}
            messaging={workspaceSettings.messaging}
            whatsappAccounts={whatsappAccounts}
            onSave={(messaging) => {
              crmActions.updateWorkspaceSettings({ messaging });
              toast({
                title: "Messaging preferences saved",
                description: "Updated default WhatsApp channel and template rules.",
                tone: "success",
              });
            }}
          />
        </div>
      ) : null}

      {tab === "appearance" ? (
        <AppearanceAndWorkspaceCard
          key={JSON.stringify(workspaceSettings.workspacePrefs)}
          workspacePrefs={workspaceSettings.workspacePrefs}
          onSave={(workspacePrefs) => {
            crmActions.updateWorkspaceSettings({ workspacePrefs });
            toast({
              title: "Workspace preferences saved",
              description: "Saved UI density and dashboard navigation defaults.",
              tone: "success",
            });
          }}
        />
      ) : null}

      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span>
          Workspace preferences persist locally in your browser&apos;s demo store.
        </span>
      </div>
    </SettingsLayout>
  );
}

