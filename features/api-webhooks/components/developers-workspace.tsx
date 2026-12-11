"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Terminal,
  Webhook,
} from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { cn } from "@/lib/utils";
import { getApiUsageStatisticsAction } from "../actions/get-api-usage-statistics.action";
import { listApiKeysAction } from "../actions/list-api-keys.action";
import { listApiRequestLogsAction } from "../actions/list-api-request-logs.action";
import { listWebhookDeliveriesAction } from "../actions/list-webhook-deliveries.action";
import { listWebhookEndpointsAction } from "../actions/list-webhook-endpoints.action";
import type {
  ApiKeySummaryDTO,
  ApiRequestLogDTO,
  ApiUsageStatisticsDTO,
  WebhookDeliveryDTO,
  WebhookEndpointSummaryDTO,
} from "../types/developers.types";
import { ApiDocsTab } from "./api-docs-tab";
import { ApiKeysTab } from "./api-keys-tab";
import { ApiLogsTab } from "./api-logs-tab";
import { WebhooksTab } from "./webhooks-tab";

type DeveloperTab = "keys" | "webhooks" | "logs" | "docs";

const TABS: readonly {
  id: DeveloperTab;
  label: string;
  icon: typeof KeyRound;
}[] = [
  { id: "keys", label: "API Keys", icon: KeyRound },
  { id: "webhooks", label: "Webhooks & Deliveries", icon: Webhook },
  { id: "logs", label: "API Request Logs", icon: Terminal },
  { id: "docs", label: "API Reference", icon: BookOpen },
];

export function DevelopersWorkspace() {
  const [activeTab, setActiveTab] = useState<DeveloperTab>("keys");
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [stats, setStats] = useState<ApiUsageStatisticsDTO | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKeySummaryDTO[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEndpointSummaryDTO[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryDTO[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiRequestLogDTO[]>([]);

  const fetchDeveloperData = useCallback(async () => {
    const [statsRes, keysRes, hooksRes, deliveriesRes, logsRes] =
      await Promise.all([
        getApiUsageStatisticsAction({}),
        listApiKeysAction({ status: "ALL", search: "" }),
        listWebhookEndpointsAction({ status: "ALL", search: "" }),
        listWebhookDeliveriesAction({ status: "ALL", page: 1, pageSize: 25 }),
        listApiRequestLogsAction({ limit: 100 }),
      ]);
    return { statsRes, keysRes, hooksRes, deliveriesRes, logsRes };
  }, []);

  const applyFetchedData = useCallback(
    (res: Awaited<ReturnType<typeof fetchDeveloperData>>) => {
      if (!res.statsRes.success && !res.keysRes.success && !res.hooksRes.success) {
        setErrorBanner(
          res.statsRes.error ??
            res.keysRes.error ??
            "You do not have permission to view API & Webhook developer controls."
        );
        setLoading(false);
        return;
      }
      setErrorBanner(null);
      if (res.statsRes.success && res.statsRes.data) setStats(res.statsRes.data);
      if (res.keysRes.success && res.keysRes.data) setApiKeys(res.keysRes.data);
      if (res.hooksRes.success && res.hooksRes.data) setWebhooks(res.hooksRes.data);
      if (res.deliveriesRes.success && res.deliveriesRes.data) {
        setDeliveries(res.deliveriesRes.data.items);
      }
      if (res.logsRes.success && res.logsRes.data) setApiLogs(res.logsRes.data);
      setLoading(false);
    },
    []
  );

  const loadDeveloperWorkspace = useCallback(async () => {
    setLoading(true);
    const res = await fetchDeveloperData();
    applyFetchedData(res);
  }, [fetchDeveloperData, applyFetchedData]);

  useEffect(() => {
    let active = true;
    void fetchDeveloperData().then((res) => {
      if (!active) return;
      applyFetchedData(res);
    });
    return () => {
      active = false;
    };
  }, [fetchDeveloperData, applyFetchedData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="API & Webhooks"
        description="Manage scoped API credentials, outbound webhook endpoints, signed deliveries, and REST gateway telemetry."
      />

      {errorBanner ? (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-xs text-danger">
          {errorBanner}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Active API Keys"
          value={stats?.activeKeys ?? apiKeys.filter((k) => k.status === "ACTIVE").length}
          helperText={`${stats?.totalKeys ?? apiKeys.length} provisioned (${stats?.revokedKeys ?? 0} revoked)`}
          icon={KeyRound}
          tone="success"
        />
        <StatsCard
          label="Webhook Endpoints"
          value={stats?.webhookEndpointsTotal ?? webhooks.length}
          helperText={`${stats?.webhookEndpointsEnabled ?? webhooks.filter((w) => w.enabled).length} currently enabled`}
          icon={Webhook}
        />
        <StatsCard
          label="Webhook Delivery (30d)"
          value={`${(stats?.webhookDeliverySuccessRate ?? 100).toFixed(1)}%`}
          helperText={`${stats?.webhookDeliveries30d ?? 0} attempts · ${stats?.deadLetterDeliveries ?? 0} DLQ`}
          icon={CheckCircle2}
          tone={(stats?.deadLetterDeliveries ?? 0) > 0 ? "warning" : "success"}
        />
        <StatsCard
          label="API Quota Usage"
          value={(stats?.monthlyQuotaUsed ?? 0).toLocaleString()}
          helperText={`of ${(stats?.monthlyQuotaLimit ?? 0).toLocaleString()} monthly limit (${stats?.averageLatencyMs ?? 0}ms avg)`}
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
                "flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "keys" ? (
        <ApiKeysTab apiKeys={apiKeys} onRefresh={() => void loadDeveloperWorkspace()} />
      ) : null}
      {activeTab === "webhooks" ? (
        <WebhooksTab
          webhooks={webhooks}
          deliveries={deliveries}
          onRefresh={() => void loadDeveloperWorkspace()}
        />
      ) : null}
      {activeTab === "logs" ? (
        <ApiLogsTab
          apiLogs={apiLogs}
          loading={loading}
          onRefresh={() => void loadDeveloperWorkspace()}
        />
      ) : null}
      {activeTab === "docs" ? <ApiDocsTab /> : null}
    </div>
  );
}
