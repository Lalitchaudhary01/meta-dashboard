"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatNumber } from "@/lib/utils";
import type { MessagingActivityPoint } from "@/types/dashboard";

interface MessagingActivityChartProps {
  data: readonly MessagingActivityPoint[];
  rangeLabel: string;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}

function ChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-sm backdrop-blur-xs">
      <p className="mb-1.5 text-[11px] font-medium text-tertiary">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.name}
            className="flex items-center justify-between gap-6"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-medium text-foreground tabular-nums">
              {formatNumber(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const SERIES_LEGEND = [
  { key: "Sent", color: "var(--chart-sent)" },
  { key: "Delivered", color: "var(--chart-delivered)" },
  { key: "Read", color: "var(--chart-read)" },
] as const;

export function MessagingActivityChart({
  data,
  rangeLabel,
}: MessagingActivityChartProps) {
  const mounted = useHydrated();

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-0.5">
          <CardTitle>Messaging Activity</CardTitle>
          <CardDescription>
            Track sent, delivered and read messages over time · {rangeLabel}
          </CardDescription>
        </div>

        <div
          aria-label="Chart series legend"
          className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground"
        >
          {SERIES_LEGEND.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.key}</span>
            </span>
          ))}
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-1">
        <div className="h-[252px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={[...data]}
                margin={{ top: 6, right: 6, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="sentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--chart-sent)"
                      stopOpacity={0.11}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--chart-sent)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                  <linearGradient
                    id="deliveredGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="var(--chart-delivered)"
                      stopOpacity={0.07}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--chart-delivered)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="2 4"
                  vertical={false}
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tickMargin={10}
                  tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickMargin={8}
                  tickCount={5}
                  tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  tickFormatter={(value: number) =>
                    value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`
                  }
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    stroke: "var(--border)",
                    strokeWidth: 1,
                    strokeDasharray: "3 3",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sent"
                  name="Sent"
                  stroke="var(--chart-sent)"
                  strokeWidth={1.75}
                  fill="url(#sentGradient)"
                  activeDot={{ r: 3.5, strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="delivered"
                  name="Delivered"
                  stroke="var(--chart-delivered)"
                  strokeWidth={1.75}
                  fill="url(#deliveredGradient)"
                  activeDot={{ r: 3.5, strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="read"
                  name="Read"
                  stroke="var(--chart-read)"
                  strokeWidth={1.75}
                  fill="transparent"
                  activeDot={{ r: 3.5, strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded-md bg-muted/50" />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
