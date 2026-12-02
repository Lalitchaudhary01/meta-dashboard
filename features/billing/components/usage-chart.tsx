"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatNumber } from "@/lib/utils";
import type { BillingUsageChartPoint } from "@/types/settings";

interface UsageChartProps {
  data: readonly BillingUsageChartPoint[];
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

function UsageTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-sm backdrop-blur-xs">
      <p className="mb-1.5 text-[11px] font-medium text-tertiary">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.name}
            className="flex items-center justify-between gap-5"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {formatNumber(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UsageChart({ data }: UsageChartProps) {
  const hydrated = useHydrated();
  const [viewMode, setViewMode] = useState<"daily" | "cumulative">("daily");
  const [showPrevious, setShowPrevious] = useState(true);

  return (
    <SettingsSectionCard
      title="Messaging Usage Trend (Demo Estimates)"
      description="Compare daily message volume, monthly cumulative growth, and previous period estimates."
      headerRight={
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={viewMode === "daily" ? "default" : "outline"}
            onClick={() => setViewMode("daily")}
          >
            Daily Trend
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === "cumulative" ? "default" : "outline"}
            onClick={() => setViewMode("cumulative")}
          >
            Monthly Cumulative
          </Button>
          {viewMode === "daily" ? (
            <Button
              type="button"
              size="sm"
              variant={showPrevious ? "secondary" : "ghost"}
              onClick={() => setShowPrevious((prev) => !prev)}
            >
              Prev. Period
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="h-[270px] w-full">
        {hydrated ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={[...data]}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="billingCurrentGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--chart-sent)"
                    stopOpacity={0.26}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--chart-sent)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
                <linearGradient id="billingPrevGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--chart-delivered)"
                    stopOpacity={0.18}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--chart-delivered)"
                    stopOpacity={0.0}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <Tooltip content={<UsageTooltip />} />

              {viewMode === "daily" ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="currentMessages"
                    name="Current Period (Demo)"
                    stroke="var(--chart-sent)"
                    strokeWidth={2}
                    fill="url(#billingCurrentGrad)"
                  />
                  {showPrevious ? (
                    <Area
                      type="monotone"
                      dataKey="previousMessages"
                      name="Previous Period (Demo)"
                      stroke="var(--chart-delivered)"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      fill="url(#billingPrevGrad)"
                    />
                  ) : null}
                </>
              ) : (
                <Area
                  type="monotone"
                  dataKey="monthlyCumulative"
                  name="Monthly Cumulative (Demo)"
                  stroke="var(--chart-sent)"
                  strokeWidth={2}
                  fill="url(#billingCurrentGrad)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full animate-pulse rounded-lg bg-muted/40" />
        )}
      </div>
    </SettingsSectionCard>
  );
}

