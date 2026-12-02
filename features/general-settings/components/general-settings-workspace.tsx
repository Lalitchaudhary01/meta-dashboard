"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Globe, Palette, ShieldCheck } from "lucide-react";

import { BusinessInformationForm } from "./business-information-form";
import {
  AppearanceAndWorkspaceCard,
  MessagingPreferencesCard,
  RegionalPreferencesCard,
} from "./general-preferences-panels";
import { SettingsLayout } from "@/components/shared/settings/settings-layout";
import { WorkspaceProfileForm } from "./workspace-profile-form";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import {
  updateBusinessInformationSettingsAction,
  updateMessagingSettingsAction,
  updateRegionalSettingsAction,
  updateWorkspacePrefsAction,
  updateWorkspaceProfileSettingsAction,
} from "../actions/settings.action";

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
  const router = useRouter();
  const { workspaceSettings, whatsappAccounts } = useCrmState();
  const { toast } = useToast();
  const [tab, setTab] = useState<GeneralTab>("profile");
  const [savingSection, setSavingSection] = useState<string | null>(null);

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

      {savingSection ? (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Saving {savingSection}...
        </div>
      ) : null}

      {tab === "profile" ? (
        <div className="space-y-6">
          <WorkspaceProfileForm
            key={JSON.stringify(workspaceSettings.profile)}
            profile={workspaceSettings.profile}
            onSave={async (profile) => {
              setSavingSection("workspace profile");
              try {
                const res = await updateWorkspaceProfileSettingsAction(profile);
                if (!res.success) {
                  toast({
                    title: "Could not save profile",
                    description: res.error ?? "Validation or permission error.",
                    tone: "danger",
                  });
                  return;
                }
                toast({
                  title: "Workspace profile saved",
                  description: "Updated organization identity in PostgreSQL.",
                  tone: "success",
                });
                router.refresh();
              } finally {
                setSavingSection(null);
              }
            }}
          />
          <BusinessInformationForm
            key={JSON.stringify(workspaceSettings.business)}
            business={workspaceSettings.business}
            onSave={async (business) => {
              setSavingSection("business information");
              try {
                const res = await updateBusinessInformationSettingsAction(business);
                if (!res.success) {
                  toast({
                    title: "Could not save business information",
                    description: res.error ?? "Validation or permission error.",
                    tone: "danger",
                  });
                  return;
                }
                toast({
                  title: "Business information saved",
                  description: "Updated address and business timezone defaults.",
                  tone: "success",
                });
                router.refresh();
              } finally {
                setSavingSection(null);
              }
            }}
          />
        </div>
      ) : null}

      {tab === "regional" ? (
        <div className="space-y-6">
          <RegionalPreferencesCard
            key={JSON.stringify(workspaceSettings.regional)}
            regional={workspaceSettings.regional}
            onSave={async (regional) => {
              setSavingSection("regional preferences");
              try {
                const res = await updateRegionalSettingsAction(regional);
                if (!res.success) {
                  toast({
                    title: "Could not save regional preferences",
                    description: res.error ?? "Validation or permission error.",
                    tone: "danger",
                  });
                  return;
                }
                toast({
                  title: "Regional preferences saved",
                  description: "Updated date, time, language, and currency formats.",
                  tone: "success",
                });
                router.refresh();
              } finally {
                setSavingSection(null);
              }
            }}
          />
          <MessagingPreferencesCard
            key={JSON.stringify(workspaceSettings.messaging)}
            messaging={workspaceSettings.messaging}
            whatsappAccounts={whatsappAccounts}
            onSave={async (messaging) => {
              setSavingSection("messaging preferences");
              try {
                const res = await updateMessagingSettingsAction(messaging);
                if (!res.success) {
                  toast({
                    title: "Could not save messaging preferences",
                    description: res.error ?? "Validation or permission error.",
                    tone: "danger",
                  });
                  return;
                }
                toast({
                  title: "Messaging preferences saved",
                  description: "Updated default WhatsApp channel and template rules.",
                  tone: "success",
                });
                router.refresh();
              } finally {
                setSavingSection(null);
              }
            }}
          />
        </div>
      ) : null}

      {tab === "appearance" ? (
        <AppearanceAndWorkspaceCard
          key={JSON.stringify(workspaceSettings.workspacePrefs)}
          workspacePrefs={workspaceSettings.workspacePrefs}
          onSave={async (workspacePrefs) => {
            setSavingSection("workspace preferences");
            try {
              const res = await updateWorkspacePrefsAction(workspacePrefs);
              if (!res.success) {
                toast({
                  title: "Could not save workspace preferences",
                  description: res.error ?? "Validation or permission error.",
                  tone: "danger",
                });
                return;
              }
              toast({
                title: "Workspace preferences saved",
                description: "Saved UI density and dashboard navigation defaults.",
                tone: "success",
              });
              router.refresh();
            } finally {
              setSavingSection(null);
            }
          }}
        />
      ) : null}

      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span>
          Organization settings are scoped to your active tenant and enforced
          with server-side RBAC permissions.
        </span>
      </div>
    </SettingsLayout>
  );
}
