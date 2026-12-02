"use client";

import { useMemo } from "react";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/utils";
import type {
  BillingMessageCategory,
  BillingUsageHistoryEntry,
} from "@/types/settings";

interface CategoryBreakdownProps {
  usageHistory: readonly BillingUsageHistoryEntry[];
}

const CATEGORIES: readonly {
  id: BillingMessageCategory;
  label: string;
  barClass: string;
}[] = [
  { id: "Marketing", label: "Marketing Messages", barClass: "bg-primary" },
  { id: "Utility", label: "Utility Messages", barClass: "bg-blue-500" },
  {
    id: "Authentication",
    label: "Authentication Messages",
    barClass: "bg-amber-500",
  },
  {
    id: "Service",
    label: "Service Conversations",
    barClass: "bg-emerald-400",
  },
];

export function CategoryBreakdown({ usageHistory }: CategoryBreakdownProps) {
  const breakdown = useMemo(() => {
    const totalVolume = usageHistory.reduce(
      (sum, row) => sum + row.messagesSent,
      0
    );
    return CATEGORIES.map((cat) => {
      const matching = usageHistory.filter((r) => r.category === cat.id);
      const volume = matching.reduce((s, r) => s + r.messagesSent, 0);
      const cost = matching.reduce((s, r) => s + r.estimatedCostUsd, 0);
      const pct = totalVolume > 0 ? Math.round((volume / totalVolume) * 100) : 0;
      return {
        ...cat,
        volume,
        cost,
        pct,
      };
    });
  }, [usageHistory]);

  return (
    <SettingsSectionCard
      title="Message Category Breakdown"
      description="Illustrative category volume and charge estimates. Not an official Meta invoice."
      headerRight={
        <Badge variant="outline" className="text-[10px]">
          Illustrative Estimates Only
        </Badge>
      }
    >
      <div className="space-y-4">
        {breakdown.map((item) => (
          <div key={item.id} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${item.barClass}`} />
                <span className="font-medium text-foreground">
                  {item.label}
                </span>
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  ({item.pct}% of demo volume)
                </span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="text-muted-foreground">
                  {formatNumber(item.volume)} msgs
                </span>
                <span className="font-semibold text-foreground">
                  ${item.cost.toFixed(2)} est.
                </span>
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${item.barClass}`}
                style={{ width: `${item.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </SettingsSectionCard>
  );
}

