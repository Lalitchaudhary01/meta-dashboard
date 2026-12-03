"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  Eye,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { ChartCard } from "@/components/shared/chart-card";
import { ChartTooltip } from "@/components/shared/chart-tooltip";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/hooks/use-hydrated";
import { useToast } from "@/providers/toast-provider";
import { cn, formatNumber } from "@/lib/utils";
import type { AnalyticsRangeSelection } from "@/types/modules";
import {
  exportReportAction,
  triggerAnalyticsDownload,
  useMessageAnalytics,
  type ProviderErrorBreakdownDTO,
  type TopTemplateMetricDTO,
} from "@/features/analytics";

export function MessageReportsWorkspace() {
  const mounted = useHydrated();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, refresh } = useMessageAnalytics(range);

  async function handleExport(format: "csv" | "excel") {
    setExporting(true);
    try {
      const res = await exportReportAction({
        reportType: "MESSAGES",
        format,
        preset: range.preset,
        custom: range.custom,
      });
      if (res.success && res.data) {
        triggerAnalyticsDownload(
          res.data.fileName,
          res.data.mimeType,
          res.data.content
        );
        toast({
          title: `Message report exported (${res.data.rowCount} rows)`,
          tone: "success",
        });
      } else {
        toast({
          title: "Export failed",
          description: res.error ?? "Unable to export message report.",
          tone: "danger",
        });
      }
    } finally {
      setExporting(false);
    }
  }

  const templateUsageColumns: DataTableColumn<TopTemplateMetricDTO>[] = [
    {
      id: "name",
      header: "Template",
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
  ];

  const errorColumns: DataTableColumn<ProviderErrorBreakdownDTO>[] = [
    {
      id: "code",
      header: "Meta Error Code",
      render: (e) => (
        <StatusBadge label={e.errorCode} tone="danger" withDot={false} />
      ),
    },
    {
      id: "reason",
      header: "Failure Diagnostic",
      render: (e) => <span className="text-foreground">{e.errorMessage}</span>,
    },
    {
      id: "count",
      header: "Occurrences",
      align: "right",
      render: (e) => formatNumber(e.count),
    },
    {
      id: "pct",
      header: "Share",
      align: "right",
      render: (e) => `${e.percentage.toFixed(1)}%`,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Message Reports"
        description="Granular delivery receipts, provider error diagnostics, hourly heat, and message-type telemetry."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {data ? `Timezone: ${data.bounds.timezone}` : "Live Telemetry"}
          </span>
        }
        actions={
          <>
            <AnalyticsRangePicker value={range} onChange={setRange} />
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={loading}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5 text-tertiary",
                  loading && "animate-spin text-primary"
                )}
              />
              <span>Refresh</span>
            </Button>
            <ExportButton
              label="Export CSV"
              disabled={exporting}
              onExport={() => handleExport("csv")}
            />
            <ExportButton
              label="Export Excel"
              disabled={exporting}
              onExport={() => handleExport("excel")}
            />
          </>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-xs text-danger">
          {error}
        </div>
      ) : null}

      {/* KPIs */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[10px] border border-border bg-card/60"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatsCard
              label="Total Outgoing"
              value={data.totals.outgoingCount}
              helperText={`${formatNumber(data.totals.pendingCount)} queued · ${formatNumber(data.totals.sentOnlyCount)} sent-only`}
              icon={ArrowUpRight}
            />
            <StatsCard
              label="Total Incoming"
              value={data.totals.incomingCount}
              helperText="Customer-initiated messages"
              icon={ArrowDownLeft}
              tone="success"
            />
            <StatsCard
              label="Delivery Rate"
              value={`${data.totals.deliveryRate.toFixed(1)}%`}
              helperText={`${formatNumber(data.totals.deliveredTotal)} of ${formatNumber(data.totals.totalSent)} sent`}
              icon={CheckCheck}
              tone="success"
            />
            <StatsCard
              label="Read Rate"
              value={`${data.totals.readRate.toFixed(1)}%`}
              helperText={`${formatNumber(data.totals.readTotal)} read receipts`}
              icon={Eye}
              tone="success"
            />
            <StatsCard
              label="Failed Messages"
              value={data.totals.failedTotal}
              helperText={`${data.totals.failureRate.toFixed(1)}% failure rate`}
              icon={AlertTriangle}
              tone={data.totals.failedTotal > 0 ? "danger" : "default"}
            />
          </div>

          {/* Daily Volume + Status Distribution */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            <ChartCard
              title="Daily Message Volume"
              description="Sent, delivered, read, failed, and incoming volume over time."
            >
              <div className="h-[250px] w-full">
                {mounted ? (
                  data.dailyVolume.every(
                    (p) => p.sent === 0 && p.incoming === 0 && p.failed === 0
                  ) ? (
                    <EmptyState
                      icon={MessageSquare}
                      title="No message traffic recorded"
                      description="Send or receive WhatsApp messages to view daily volume trends."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.dailyVolume}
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
                          fill="transparent"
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
                          dataKey="incoming"
                          name="Incoming"
                          stroke="#6366F1"
                          strokeWidth={1.5}
                          fill="transparent"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )
                ) : null}
              </div>
            </ChartCard>

            <ChartCard
              title="Status Distribution"
              description="Current lifecycle breakdown across outbound messages."
            >
              <div className="flex flex-col items-center gap-3">
                <div className="h-[175px] w-full max-w-[190px]">
                  {mounted ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.statusDistribution}
                          dataKey="count"
                          nameKey="label"
                          innerRadius={50}
                          outerRadius={68}
                          paddingAngle={2.5}
                          strokeWidth={0}
                        >
                          {data.statusDistribution.map((s) => (
                            <Cell key={s.status} fill={s.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : null}
                </div>
                <div className="w-full space-y-1.5 text-xs">
                  {data.statusDistribution.map((s) => (
                    <div key={s.status} className="flex justify-between">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        {s.label}
                      </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {formatNumber(s.count)} ({s.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </ChartCard>
          </div>

          {/* Hourly Activity + Message Type Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ChartCard
              title="Hourly Activity"
              description={`Inbound & outbound traffic by hour (${data.bounds.timezone}).`}
            >
              <div className="h-[230px] w-full">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.hourlyActivity}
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
                        tick={{ fontSize: 10, fill: "var(--text-tertiary)" }}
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
              title="Message Type Breakdown"
              description="Distribution by WhatsApp message payload type."
            >
              <div className="space-y-2.5 text-xs">
                {data.typeBreakdown.length === 0 ? (
                  <p className="text-muted-foreground">No message payloads recorded.</p>
                ) : (
                  data.typeBreakdown.map((t) => (
                    <div key={t.type} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-foreground">{t.type}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatNumber(t.count)} ({t.percentage}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(100, t.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ChartCard>
          </div>

          {/* Template Usage + Error Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Template Usage"
              description="Throughput from real template Message records."
            >
              <div className="-mx-5 -mb-5">
                <DataTable
                  rows={data.topTemplates}
                  columns={templateUsageColumns}
                  getRowId={(t) => t.id}
                  ariaLabel="Template usage table"
                  emptyState={
                    <EmptyState
                      title="No template messages sent"
                      description="Approved templates used in this date range appear here."
                    />
                  }
                />
              </div>
            </ChartCard>

            <ChartCard
              title="Provider Error Breakdown"
              description="Meta Cloud API delivery failures from MessageStatusEvent & Message logs."
            >
              <div className="-mx-5 -mb-5">
                <DataTable
                  rows={data.providerErrors}
                  columns={errorColumns}
                  getRowId={(e) => `${e.errorCode}-${e.errorMessage}`}
                  ariaLabel="Message error breakdown table"
                  emptyState={
                    <EmptyState
                      title="No delivery failures"
                      description="Zero Meta Cloud API errors recorded for the active range."
                    />
                  }
                />
              </div>
            </ChartCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
