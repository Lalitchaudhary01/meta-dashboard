"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Terminal,
  Webhook,
} from "lucide-react";

import { ApiDocsTab } from "@/components/developers/api-docs-tab";
import { ApiKeysTab } from "@/components/developers/api-keys-tab";
import { ApiLogsTab } from "@/components/developers/api-logs-tab";
import { WebhooksTab } from "@/components/developers/webhooks-tab";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";

type DeveloperTab = "keys" | "webhooks" | "logs" | "docs";

const TABS: readonly {
  id: DeveloperTab;
  label: string;
  icon: typeof KeyRound;
}[] = [
  { id: "keys", label: "API Keys", icon: KeyRound },
  { id: "webhooks", label: "Webhooks", icon: Webhook },
  { id: "logs", label: "API Logs", icon: Terminal },
  { id: "docs", label: "API Documentation", icon: BookOpen },
];

export function DevelopersWorkspace() {
  const { apiKeys, webhooks, apiLogs } = useCrmState();
  const [activeTab, setActiveTab] = useState<DeveloperTab>("keys");

  const stats = useMemo(() => {
    const activeKeys = apiKeys.filter((k) => k.status === "Active").length;
    const enabledHooks = webhooks.filter((w) => w.enabled).length;
    const avgSuccess =
      webhooks.length > 0
        ? (
            webhooks.reduce((sum, w) => sum + w.successRate, 0) /
            webhooks.length
          ).toFixed(1)
        : "0.0";
    return {
      activeKeys,
      totalWebhooks: webhooks.length,
      enabledHooks,
      avgSuccess: `${avgSuccess}%`,
      totalLogs: apiLogs.length,
    };
  }, [apiKeys, webhooks, apiLogs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="API & Webhooks"
        description="Manage API credentials, webhook endpoints, request logs and developer references."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Active API Keys"
          value={stats.activeKeys}
          helperText={`${apiKeys.length} total provisioned`}
          icon={KeyRound}
          tone="success"
        />
        <StatsCard
          label="Webhook Endpoints"
          value={stats.totalWebhooks}
          helperText={`${stats.enabledHooks} currently enabled`}
          icon={Webhook}
        />
        <StatsCard
          label="Avg Webhook Delivery"
          value={stats.avgSuccess}
          helperText="Simulated callback success rate"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="API Request Logs"
          value={stats.totalLogs}
          helperText="Recent gateway request traces"
          icon={Activity}
        />
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "keys" ? <ApiKeysTab apiKeys={apiKeys} /> : null}
      {activeTab === "webhooks" ? <WebhooksTab webhooks={webhooks} /> : null}
      {activeTab === "logs" ? <ApiLogsTab apiLogs={apiLogs} /> : null}
      {activeTab === "docs" ? <ApiDocsTab /> : null}
    </div>
  );
}

