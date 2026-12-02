"use client";

import { useMemo, useState } from "react";
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsRangePicker } from "@/components/analytics/analytics-range-picker";
import { ChartCard } from "@/components/shared/chart-card";
import { ChartTooltip } from "@/components/shared/chart-tooltip";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import {
  buildMessageReportCsv,
  getAnalyticsSnapshot,
} from "@/services/analytics.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import { cn, formatNumber, formatSignedPercent } from "@/lib/utils";
import type { AnalyticsRangeSelection, ManagedTemplate } from "@/types/modules";

export function AnalyticsWorkspace() {
  const mounted = useHydrated();
  const { templates, campaigns, contacts } = useCrmState();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [refreshing, setRefreshing] = useState(false);

  const snapshot = useMemo(() => getAnalyticsSnapshot(range), [range]);

  const topTemplates = useMemo(
    () =>
      [...templates]
        .filter((t) => t.sentCount > 0)
        .sort((a, b) => b.readCount - a.readCount),
    [templates]
  );

  const campaignComparisonData = useMemo(
    () =>
      campaigns
        .filter((c) => c.sent > 0)
        .slice(0, 4)
        .map((c) => ({
          name: c.name.length > 18 ? `${c.name.slice(0, 16)}…` : c.name,
          deliveryRate:
            c.sent > 0 ? Math.round((c.delivered / c.sent) * 100) : 0,
          readRate:
            c.delivered > 0 ? Math.round((c.read / c.delivered) * 100) : 0,
          failed: c.failed,
        })),
    [campaigns]
  );

  const funnelStages = useMemo(() => {
    const sent = snapshot.totals.sent || 1;
    return [
      {
        label: "Total Sent",
        value: snapshot.totals.sent,
        pct: 100,
        color: "var(--chart-sent)",
      },
      {
        label: "Delivered",
        value: snapshot.totals.delivered,
        pct: Math.round((snapshot.totals.delivered / sent) * 100),
        color: "var(--chart-delivered)",
      },
      {
        label: "Read",
        value: snapshot.totals.read,
        pct: Math.round((snapshot.totals.read / sent) * 100),
        color: "var(--chart-read)",
      },
      {
        label: "Failed",
        value: snapshot.totals.failed,
        pct: Math.max(1, Math.round((snapshot.totals.failed / sent) * 100)),
        color: "var(--danger)",
      },
    ];
  }, [snapshot.totals]);

  const templateColumns: DataTableColumn<ManagedTemplate>[] = [
    {
      id: "name",
      header: "Template Name",
      render: (t) => (
        <span className="font-mono text-xs font-semibold text-foreground">
          {t.name}
        </span>
      ),
    },
    {
      id: "category",
      header: "Category",
      render: (t) => <span className="text-muted-foreground">{t.category}</span>,
    },
    {
      id: "sent",
      header: "Sent",
      align: "right",
      render: (t) => formatNumber(t.sentCount),
    },
    {
      id: "delivered",
      header: "Delivered",
      align: "right",
      render: (t) => formatNumber(t.deliveredCount),
    },
    {
      id: "read",
      header: "Read",
      align: "right",
      render: (t) => formatNumber(t.readCount),
    },
    {
      id: "performance",
      header: "Performance",
      align: "right",
      render: (t) => {
        const rate =
          t.deliveredCount > 0
            ? Math.round((t.readCount / t.deliveredCount) * 100)
            : 0;
        return (
          <StatusBadge
            label={`${rate}% read`}
            tone={rate >= 80 ? "success" : "info"}
          />
        );
      },
    },
  ];

  function handleRefresh() {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      toast({
        title: "Analytics refreshed",
        description: `Showing demo metrics for ${snapshot.rangeLabel}.`,
        tone: "info",
      });
    }, 450);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics"
        description="Understand your messaging performance and customer engagement."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Data
          </span>
        }
        actions={
          <>
            <AnalyticsRangePicker value={range} onChange={setRange} />
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5 text-tertiary",
                  refreshing && "animate-spin text-primary"
                )}
              />
              <span>Refresh</span>
            </Button>
            <ExportButton
              onExport={() => {
                triggerCsvDownload(
                  `connectflow-analytics-${range.preset}.csv`,
                  buildMessageReportCsv(snapshot.dailyVolume)
                );
                toast({
                  title: "Analytics report exported",
                  tone: "success",
                });
              }}
            />
          </>
        }
      />

      {/* 6 KPI Cards with previous period comparison & sparkline */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {snapshot.kpis.map((kpi) => {
          const isFailed = kpi.id === "failed-msg";
          const favorable = isFailed
            ? kpi.changePercent <= 0
            : kpi.changePercent >= 0;
          const sparkData = kpi.trend.map((val, i) => ({ i, val }));

          return (
            <Card key={kpi.id} className="hover:border-foreground/15">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-medium text-muted-foreground">
                    {kpi.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums",
                      favorable
                        ? "bg-success-soft text-primary-light-foreground"
                        : "bg-danger-soft text-danger"
                    )}
                  >
                    {kpi.changePercent >= 0 ? (
                      <TrendingUp className="h-2.5 w-2.5" />
                    ) : (
                      <TrendingDown className="h-2.5 w-2.5" />
                    )}
                    {formatSignedPercent(kpi.changePercent)}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="mt-1.5 text-[11px] text-tertiary">
                      vs {kpi.previousValue} prev.
                    </p>
                  </div>

                  <div className="h-8 w-16 shrink-0">
                    {mounted ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={sparkData}>
                          <Line
                            type="monotone"
                            dataKey="val"
                            stroke={
                              favorable ? "var(--chart-sent)" : "var(--danger)"
                            }
                            strokeWidth={1.5}
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Row 2: Message Volume + Delivery Funnel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <ChartCard
          title="Message Volume"
          description={`Sent, delivered, read and failed messages (${snapshot.rangeLabel}).`}
        >
          <div className="h-[250px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={[...snapshot.dailyVolume]}
                  margin={{ top: 6, right: 6, left: -14, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="sent"
                    name="Sent"
                    stroke="var(--chart-sent)"
                    strokeWidth={1.75}
                    fill="var(--chart-sent)"
                    fillOpacity={0.08}
                  />
                  <Area
                    type="monotone"
                    dataKey="delivered"
                    name="Delivered"
                    stroke="var(--chart-delivered)"
                    strokeWidth={1.75}
                    fill="var(--chart-delivered)"
                    fillOpacity={0.05}
                  />
                  <Area
                    type="monotone"
                    dataKey="read"
                    name="Read"
                    stroke="var(--chart-read)"
                    strokeWidth={1.75}
                    fill="transparent"
                  />
                  <Area
                    type="monotone"
                    dataKey="failed"
                    name="Failed"
                    stroke="var(--danger)"
                    strokeWidth={1.5}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-md bg-muted/50" />
            )}
          </div>
        </ChartCard>

        <ChartCard
          title="Delivery Funnel"
          description="Conversion from dispatch to customer read receipt."
        >
          <div className="space-y-4 pt-2">
            {funnelStages.map((stage) => (
              <div key={stage.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {stage.label}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    <strong className="text-foreground">
                      {formatNumber(stage.value)}
                    </strong>{" "}
                    ({stage.pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${stage.pct}%`,
                      backgroundColor: stage.color,
                    }}
                  />
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs">
              <div>
                <p className="text-tertiary">Response Rate</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {snapshot.totals.responseRate.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-tertiary">Avg. Response Time</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {snapshot.totals.avgResponseMinutes} min
                </p>
              </div>
            </div>
          </div>
        </ChartCard>
      </div>

      {/* Row 3: Message Categories + Incoming vs Outgoing + Peak Hours */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Message Categories"
          description="Distribution by WhatsApp conversation category."
        >
          <div className="flex flex-col items-center gap-4">
            <div className="h-[175px] w-full max-w-[200px]">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[...snapshot.categories]}
                      dataKey="count"
                      nameKey="category"
                      innerRadius={52}
                      outerRadius={70}
                      paddingAngle={2.5}
                      cornerRadius={3}
                      strokeWidth={0}
                    >
                      {snapshot.categories.map((cat) => (
                        <Cell key={cat.category} fill={cat.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : null}
            </div>
            <div className="w-full space-y-1.5 text-xs">
              {snapshot.categories.map((cat) => (
                <div
                  key={cat.category}
                  className="flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.category}
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatNumber(cat.count)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>

        <ChartCard
          title="Incoming vs Outgoing"
          description="Daily two-way customer conversation traffic."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...snapshot.dailyVolume]}
                  margin={{ top: 6, right: 6, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="outgoing"
                    name="Outgoing"
                    fill="var(--chart-sent)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="incoming"
                    name="Incoming"
                    fill="var(--chart-delivered)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>

        <ChartCard
          title="Peak Messaging Hours"
          description="Hourly engagement distribution (UTC)."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...snapshot.peakHours]}
                  margin={{ top: 6, right: 6, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="hour"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="messages"
                    name="Messages"
                    fill="var(--chart-read)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>
      </div>

      {/* Row 4: Top Performing Templates + Campaign Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ChartCard
          title="Top Performing Templates"
          description="Ranked by customer read volume in demo telemetry."
        >
          <div className="-mx-5 -mb-5">
            <DataTable
              rows={topTemplates}
              columns={templateColumns}
              getRowId={(t) => t.id}
              ariaLabel="Top performing templates"
            />
          </div>
        </ChartCard>

        <ChartCard
          title="Campaign Insights"
          description="Delivery and read-rate comparison across active campaigns."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={campaignComparisonData}
                  margin={{ top: 6, right: 6, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10.5, fill: "var(--text-tertiary)" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <Tooltip content={<ChartTooltip unitSuffix="%" />} />
                  <Bar
                    dataKey="deliveryRate"
                    name="Delivery Rate"
                    fill="var(--chart-sent)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="readRate"
                    name="Read Rate"
                    fill="var(--chart-read)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>
      </div>

      {/* Row 5: Contact Growth */}
      <ChartCard
        title="Contact Growth"
        description={`Directory expansion and WhatsApp opt-in growth (${contacts.length} local demo contacts synced).`}
      >
        <div className="h-[220px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={[...snapshot.contactGrowth]}
                margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="2 4"
                  vertical={false}
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  dataKey="period"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Contacts"
                  stroke="var(--chart-sent)"
                  strokeWidth={1.75}
                  fill="var(--chart-sent)"
                  fillOpacity={0.09}
                />
                <Area
                  type="monotone"
                  dataKey="optedIn"
                  name="Opted-in Contacts"
                  stroke="var(--chart-delivered)"
                  strokeWidth={1.75}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : null}
        </div>
      </ChartCard>
    </div>
  );
}

