"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatNumber } from "@/lib/utils";
import type { CampaignPerformanceSummary } from "@/types/dashboard";

interface CampaignPerformanceProps {
  summary: CampaignPerformanceSummary;
}

export function CampaignPerformance({ summary }: CampaignPerformanceProps) {
  const mounted = useHydrated();

  const segments = [
    {
      label: "Completed",
      value: summary.completed,
      color: "var(--chart-sent)",
    },
    {
      label: "Running",
      value: summary.running,
      color: "var(--chart-delivered)",
    },
    {
      label: "Scheduled",
      value: summary.scheduled,
      color: "var(--chart-scheduled)",
    },
  ];

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>Campaign Performance</CardTitle>
        <CardDescription>
          Status breakdown across {summary.totalCreated} campaigns.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        <div className="relative mx-auto h-[148px] w-full max-w-[180px]">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={segments}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={52}
                  outerRadius={64}
                  paddingAngle={2.5}
                  cornerRadius={3}
                  strokeWidth={0}
                >
                  {segments.map((segment) => (
                    <Cell key={segment.label} fill={segment.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [
                    `${formatNumber(Number(value ?? 0))} campaigns`,
                    "",
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "0.5rem",
                    fontSize: "12px",
                    color: "var(--popover-foreground)",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="mx-auto h-36 w-36 animate-pulse rounded-full bg-muted/50" />
          )}

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
              {summary.totalCreated}
            </span>
            <span className="mt-1 text-[11px] text-tertiary">Created</span>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border pt-3">
          {segments.map((segment) => {
            const pct =
              summary.totalCreated > 0
                ? Math.round((segment.value / summary.totalCreated) * 100)
                : 0;

            return (
              <div key={segment.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: segment.color }}
                    />
                    <span>{segment.label}</span>
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {segment.value}{" "}
                    <span className="font-normal text-tertiary">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: segment.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
