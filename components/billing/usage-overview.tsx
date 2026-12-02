"use client";

import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Info,
  MessageSquare,
  Send,
} from "lucide-react";

import { StatsCard } from "@/components/shared/stats-card";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/utils";
import type {
  BillingUsageHistoryEntry,
  UsageAlertsConfig,
} from "@/types/settings";

interface UsageOverviewProps {
  usageHistory: readonly BillingUsageHistoryEntry[];
  alerts: UsageAlertsConfig;
}

export function UsageOverview({ usageHistory, alerts }: UsageOverviewProps) {
  const totalSent = usageHistory.reduce((sum, r) => sum + r.messagesSent, 0);
  const totalDelivered = usageHistory.reduce((sum, r) => sum + r.delivered, 0);
  const totalEstimatedCost = usageHistory.reduce(
    (sum, r) => sum + r.estimatedCostUsd,
    0
  );
  const serviceConversations = usageHistory
    .filter((r) => r.category === "Service")
    .reduce((sum, r) => sum + r.messagesSent, 0);

  const monthlyProjectedMessages = totalSent + 6110;
  const triggerThreshold = Math.round(
    (alerts.monthlyMessageThreshold * alerts.warningPercent) / 100
  );
  const alertTriggered = monthlyProjectedMessages >= triggerThreshold;
  const percentUsed = Math.min(
    100,
    Math.round(
      (monthlyProjectedMessages / alerts.monthlyMessageThreshold) * 100
    )
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">
              Demo Usage Estimates — No Live Billing Active
            </span>
            <Badge variant="outline" className="text-[10px]">
              Illustrative Data Only
            </Badge>
          </div>
          <p className="mt-0.5">
            Figures below are illustrative demo estimates for capacity planning.
            ConnectFlow is not processing payments or issuing live Meta billing
            charges in this environment.
          </p>
        </div>
      </div>

      {alertTriggered ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                Demo Usage Alert Threshold Reached ({percentUsed}% of{" "}
                {formatNumber(alerts.monthlyMessageThreshold)} limit)
              </p>
              <p className="mt-0.5">
                Projected monthly demo volume (
                {formatNumber(monthlyProjectedMessages)}) exceeded your{" "}
                {alerts.warningPercent}% warning trigger (
                {formatNumber(triggerThreshold)} messages).
              </p>
            </div>
          </div>
          <Badge variant="warning" className="shrink-0">
            Demo Alert
          </Badge>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Messages Sent (Demo)"
          value={formatNumber(monthlyProjectedMessages)}
          helperText="Demo estimate this month"
          icon={Send}
        />
        <StatsCard
          label="Messages Delivered (Demo)"
          value={formatNumber(totalDelivered + 5940)}
          helperText="Estimated sample delivery"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Est. Messaging Cost"
          value={`$${totalEstimatedCost.toFixed(2)}`}
          helperText="Illustrative demo estimate"
          icon={DollarSign}
          tone="warning"
        />
        <StatsCard
          label="Total Conversations"
          value={formatNumber(serviceConversations + 1240)}
          helperText="Demo conversation count"
          icon={MessageSquare}
        />
      </div>
    </div>
  );
}

