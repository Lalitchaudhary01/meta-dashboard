"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  Eye,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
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
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import {
  buildMessageReportCsv,
  getAnalyticsSnapshot,
} from "@/services/analytics.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import { formatNumber } from "@/lib/utils";
import type {
  AnalyticsRangeSelection,
  ErrorBreakdownItem,
  ManagedTemplate,
} from "@/types/modules";

export function MessageReportsWorkspace() {
  const mounted = useHydrated();
  const { templates } = useCrmState();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });

  const snapshot = useMemo(() => getAnalyticsSnapshot(range), [range]);

  const templateUsageColumns: DataTableColumn<ManagedTemplate>[] = [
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

  const errorColumns: DataTableColumn<ErrorBreakdownItem>[] = [
    {
      id: "code",
      header: "Meta Error Code",
      render: (e) => (
        <StatusBadge label={e.code} tone="danger" withDot={false} />
      ),
    },
    {
      id: "reason",
      header: "Failure Diagnostic",
      render: (e) => <span className="text-foreground">{e.reason}</span>,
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
        description="Granular delivery receipts, failure diagnostics, and template throughput logs."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Data
          </span>
        }
        actions={
          <>
            <AnalyticsRangePicker value={range} onChange={setRange} />
            <ExportButton
              onExport={() => {
                triggerCsvDownload(
                  `connectflow-message-reports-${range.preset}.csv`,
                  buildMessageReportCsv(snapshot.dailyVolume)
                );
                toast({ title: "Message report exported", tone: "success" });
              }}
            />
          </>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          label="Total Outgoing"
          value={snapshot.totals.outgoing}
          helperText="Templates & agent replies"
          icon={ArrowUpRight}
        />
        <StatsCard
          label="Total Incoming"
          value={snapshot.totals.incoming}
          helperText="Customer-initiated messages"
          icon={ArrowDownLeft}
          tone="success"
        />
        <StatsCard
          label="Sent vs Delivered"
          value={`${snapshot.totals.deliveryRate.toFixed(1)}%`}
          helperText={`${formatNumber(snapshot.totals.delivered)} of ${formatNumber(snapshot.totals.sent)}`}
          icon={CheckCheck}
          tone="success"
        />
        <StatsCard
          label="Read Rate"
          value={`${snapshot.totals.readRate.toFixed(1)}%`}
          helperText={`${formatNumber(snapshot.totals.read)} read receipts`}
          icon={Eye}
          tone="success"
        />
        <StatsCard
          label="Failed Messages"
          value={snapshot.totals.failed}
          helperText={`${snapshot.totals.failedRate.toFixed(2)}% bounce rate`}
          icon={AlertTriangle}
          tone="danger"
        />
      </div>

      {/* Daily Volume + Category Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <ChartCard
          title="Daily Message Volume"
          description="Sent, delivered, read, and incoming traffic over time."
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
                    fill="transparent"
                  />
                  <Area
                    type="monotone"
                    dataKey="incoming"
                    name="Incoming"
                    stroke="var(--chart-read)"
                    strokeWidth={1.75}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>

        <ChartCard
          title="Category Distribution"
          description="Share across WhatsApp pricing & template tiers."
        >
          <div className="flex flex-col items-center gap-3">
            <div className="h-[175px] w-full max-w-[190px]">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[...snapshot.categories]}
                      dataKey="count"
                      nameKey="category"
                      innerRadius={50}
                      outerRadius={68}
                      paddingAngle={2.5}
                      cornerRadius={3}
                      strokeWidth={0}
                    >
                      {snapshot.categories.map((c) => (
                        <Cell key={c.category} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : null}
            </div>
            <div className="w-full space-y-1.5 text-xs">
              {snapshot.categories.map((c) => (
                <div key={c.category} className="flex justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    {c.category}
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatNumber(c.count)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      {/* Template Usage + Error Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Template Usage" description="Throughput by approved template.">
          <div className="-mx-5 -mb-5">
            <DataTable
              rows={templates.filter((t) => t.sentCount > 0)}
              columns={templateUsageColumns}
              getRowId={(t) => t.id}
              ariaLabel="Template usage table"
            />
          </div>
        </ChartCard>

        <ChartCard
          title="Error Breakdown"
          description="Simulated Meta Cloud API delivery diagnostics."
        >
          <div className="-mx-5 -mb-5">
            <DataTable
              rows={snapshot.errors}
              columns={errorColumns}
              getRowId={(e) => e.code}
              ariaLabel="Message error breakdown table"
            />
          </div>
        </ChartCard>
      </div>
    </div>
  );
}

