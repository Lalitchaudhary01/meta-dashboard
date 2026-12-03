"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCheck,
  Eye,
  Inbox,
  Megaphone,
  Percent,
  RefreshCw,
  Send,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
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
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { useToast } from "@/providers/toast-provider";
import { cn, formatNumber, formatSignedPercent } from "@/lib/utils";
import type { AnalyticsRangeSelection } from "@/types/modules";
import type { ReportTypeCode } from "../constants/analytics.constants";
import { useDashboardAnalytics, useReportExplorer } from "../hooks/use-analytics";
import { calculateChangePercent } from "../services/analytics.metrics";
import type { TopTemplateMetricDTO } from "../types/analytics.types";

const REPORT_TABS: ReadonlyArray<{ code: ReportTypeCode; label: string }> = [
  { code: "MESSAGES", label: "Messages" },
  { code: "CAMPAIGNS", label: "Campaigns" },
  { code: "CONTACTS", label: "Contacts" },
  { code: "TEAM", label: "Team Performance" },
  { code: "AUTOMATION", label: "Automation" },
];

export function AnalyticsWorkspace() {
  const mounted = useHydrated();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [reportType, setReportType] = useState<ReportTypeCode>("MESSAGES");
  const [reportSearch, setReportSearch] = useState("");
  const [reportSortOrder, setReportSortOrder] = useState<"asc" | "desc">("desc");
  const [reportPage, setReportPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, refresh, exportReport } =
    useDashboardAnalytics(range);

  const {
    data: reportData,
    loading: reportLoading,
    error: reportError,
  } = useReportExplorer({
    reportType,
    range,
    search: reportSearch,
    sortBy: "createdAt",
    sortOrder: reportSortOrder,
    page: reportPage,
    pageSize: 15,
  });

  const kpiCards = useMemo(() => {
    if (!data) return [];
    const k = data.kpis;
    return [
      {
        id: "total-contacts",
        label: "Total Contacts",
        value: formatNumber(k.totalContacts),
        helper: `${formatNumber(data.contacts.totals.newContactsInRange)} new in range`,
        icon: Users,
      },
      {
        id: "messages-sent",
        label: "Messages Sent",
        value: formatNumber(k.totalMessagesSent),
        helper: `${formatNumber(k.sentOnlyCount)} sent awaiting delivery`,
        changePercent: calculateChangePercent(
          k.totalMessagesSent,
          k.previous.totalMessagesSent
        ),
        icon: Send,
      },
      {
        id: "messages-delivered",
        label: "Messages Delivered",
        value: formatNumber(k.messagesDelivered),
        helper: "Confirmed Meta delivery",
        changePercent: calculateChangePercent(
          k.messagesDelivered,
          k.previous.messagesDelivered
        ),
        icon: CheckCheck,
        tone: "success" as const,
      },
      {
        id: "messages-read",
        label: "Messages Read",
        value: formatNumber(k.messagesRead),
        helper: "Read receipts",
        changePercent: calculateChangePercent(
          k.messagesRead,
          k.previous.messagesRead
        ),
        icon: Eye,
        tone: "success" as const,
      },
      {
        id: "messages-failed",
        label: "Messages Failed",
        value: formatNumber(k.messagesFailed),
        helper: `${k.failureRate}% failure rate`,
        changePercent: calculateChangePercent(
          k.messagesFailed,
          k.previous.messagesFailed
        ),
        isNegativeMetric: true,
        icon: AlertTriangle,
        tone: k.messagesFailed > 0 ? ("danger" as const) : ("default" as const),
      },
      {
        id: "delivery-rate",
        label: "Delivery Rate",
        value: `${k.deliveryRate}%`,
        helper: "Delivered / Sent",
        icon: Percent,
        tone: "success" as const,
      },
      {
        id: "read-rate",
        label: "Read Rate",
        value: `${k.readRate}%`,
        helper: "Read / Delivered",
        icon: Percent,
      },
      {
        id: "active-conversations",
        label: "Active Conversations",
        value: formatNumber(k.activeConversations),
        helper: `${formatNumber(data.conversations.totals.unassignedConversations)} unassigned`,
        icon: Inbox,
      },
      {
        id: "campaigns-completed",
        label: "Campaigns Completed",
        value: formatNumber(k.campaignsCompleted),
        helper: "Finished broadcasts",
        icon: Megaphone,
        tone: "success" as const,
      },
      {
        id: "active-campaigns",
        label: "Active Campaigns",
        value: formatNumber(k.activeCampaigns),
        helper: "Queued or processing",
        icon: Activity,
      },
      {
        id: "scheduled-messages",
        label: "Scheduled Messages",
        value: formatNumber(k.scheduledMessages),
        helper: "Pending future window",
        icon: CalendarClock,
      },
      {
        id: "active-automations",
        label: "Active Automations",
        value: formatNumber(k.activeAutomations),
        helper: `${data.automation.totals.successRate}% workflow success`,
        icon: Bot,
        tone: "success" as const,
      },
    ];
  }, [data]);

  const campaignComparisonData = useMemo(() => {
    if (!data) return [];
    return data.campaigns.campaigns.slice(0, 6).map((c) => ({
      name: c.name.length > 16 ? `${c.name.slice(0, 14)}…` : c.name,
      deliveryRate: c.deliveryRate,
      readRate: c.readRate,
      failed: c.failedCount,
    }));
  }, [data]);

  const templateColumns: DataTableColumn<TopTemplateMetricDTO>[] = [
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
      render: (t) => (
        <span className="text-muted-foreground">{t.category}</span>
      ),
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
      header: "Read Rate",
      align: "right",
      render: (t) => (
        <StatusBadge
          label={`${t.readRate}%`}
          tone={t.readRate >= 70 ? "success" : "info"}
        />
      ),
    },
  ];

  async function handleExport(format: "csv" | "excel") {
    setExporting(true);
    try {
      const res = await exportReport(reportType, format, {
        search: reportSearch,
      });
      if (res.success && res.data) {
        toast({
          title: `${format.toUpperCase()} export ready`,
          description: `Exported ${res.data.rowCount} row(s)${res.data.truncated ? " (capped at max limit)" : ""}.`,
          tone: "success",
        });
      } else {
        toast({
          title: "Export blocked",
          description: res.error ?? "Unable to export report.",
          tone: "danger",
        });
      }
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics & Reporting"
        description="Real-time PostgreSQL & Meta Cloud API telemetry across messaging, campaigns, contacts, inbox SLAs, and workflows."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {data ? `Timezone: ${data.bounds.timezone}` : "Live Telemetry"}
          </span>
        }
        actions={
          <>
            <AnalyticsRangePicker
              value={range}
              onChange={(next) => {
                setRange(next);
                setReportPage(1);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refresh();
                toast({ title: "Analytics refreshed", tone: "info" });
              }}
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

      {/* 12 Real KPI Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[10px] border border-border bg-card/60"
            />
          ))}
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {kpiCards.map((card) => (
            <Card key={card.id} className="hover:border-foreground/15">
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-medium text-muted-foreground">
                    {card.label}
                  </span>
                  {typeof card.changePercent === "number" ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums",
                        (card.isNegativeMetric
                          ? card.changePercent <= 0
                          : card.changePercent >= 0)
                          ? "bg-success-soft text-primary-light-foreground"
                          : "bg-danger-soft text-danger"
                      )}
                    >
                      {card.changePercent >= 0 ? (
                        <TrendingUp className="h-2.5 w-2.5" />
                      ) : (
                        <TrendingDown className="h-2.5 w-2.5" />
                      )}
                      {formatSignedPercent(card.changePercent)}
                    </span>
                  ) : (
                    <card.icon className="h-3.5 w-3.5 text-tertiary" />
                  )}
                </div>
                <div>
                  <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
                    {card.value}
                  </p>
                  <p className="mt-1.5 text-[11px] text-tertiary">
                    {card.helper}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Row 2: Daily Volume + Status Breakdown Donut */}
      {data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
          <ChartCard
            title="Daily Message Volume"
            description={`Distinct outbound Sent, Delivered, Read & Failed (${data.bounds.label}).`}
          >
            <div className="h-[250px] w-full">
              {mounted ? (
                data.messages.dailyVolume.every(
                  (p) => p.sent === 0 && p.failed === 0 && p.incoming === 0
                ) ? (
                  <EmptyState
                    icon={Send}
                    title="No messages in selected period"
                    description="Adjust the date filter or send WhatsApp messages to populate volume trends."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.messages.dailyVolume}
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
                        name="Sent (Provider Accepted)"
                        stroke="var(--chart-sent)"
                        strokeWidth={1.75}
                        fill="var(--chart-sent)"
                        fillOpacity={0.08}
                      />
                      <Area
                        type="monotone"
                        dataKey="delivered"
                        name="Delivered (Confirmed)"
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
                )
              ) : (
                <div className="h-full w-full animate-pulse rounded-md bg-muted/50" />
              )}
            </div>
          </ChartCard>

          <ChartCard
            title="Message Status Breakdown"
            description="Mutually exclusive lifecycle states (SENT never counted as DELIVERED)."
          >
            <div className="flex flex-col items-center gap-3">
              <div className="h-[165px] w-full max-w-[190px]">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.messages.statusDistribution}
                        dataKey="count"
                        nameKey="label"
                        innerRadius={48}
                        outerRadius={68}
                        paddingAngle={2}
                        strokeWidth={0}
                      >
                        {data.messages.statusDistribution.map((s) => (
                          <Cell key={s.status} fill={s.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
              <div className="w-full space-y-1.5 text-xs">
                {data.messages.statusDistribution.map((s) => (
                  <div
                    key={s.status}
                    className="flex items-center justify-between"
                  >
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
      ) : null}

      {/* Row 3: Incoming vs Outgoing + Hourly Activity + Contact Growth */}
      {data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard
            title="Incoming vs Outgoing"
            description="Daily two-way customer conversation traffic."
          >
            <div className="h-[230px] w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.messages.dailyVolume}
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
                      tick={{ fontSize: 10.5, fill: "var(--text-tertiary)" }}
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
            title="Hourly Activity"
            description={`Hourly volume in ${data.bounds.timezone}.`}
          >
            <div className="h-[230px] w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.messages.hourlyActivity}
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
                      dataKey="total"
                      name="Total Messages"
                      fill="var(--chart-read)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </ChartCard>

          <ChartCard
            title="Contact Growth"
            description={`${formatNumber(data.contacts.totals.optedInContacts)} opted-in · ${formatNumber(data.contacts.totals.optedOutContacts)} opted-out · ${formatNumber(data.contacts.totals.invalidPhoneNumbers)} invalid phones`}
          >
            <div className="h-[230px] w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.contacts.growthSeries}
                    margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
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
                      tick={{ fontSize: 10.5, fill: "var(--text-tertiary)" }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="cumulativeTotal"
                      name="Total Contacts"
                      stroke="var(--chart-sent)"
                      strokeWidth={1.75}
                      fill="var(--chart-sent)"
                      fillOpacity={0.09}
                    />
                    <Area
                      type="monotone"
                      dataKey="newContacts"
                      name="New Contacts"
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
      ) : null}

      {/* Row 4: Contact Breakdown + Conversation & Automation Health */}
      {data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard
            title="Contact Directory Breakdown"
            description="Lead status, groups & tags segmentation."
          >
            <div className="space-y-3 text-xs">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
                  By Lead Status
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.contacts.byLeadStatus.length === 0 ? (
                    <span className="text-muted-foreground">No contacts yet.</span>
                  ) : (
                    data.contacts.byLeadStatus.map((s) => (
                      <span
                        key={s.label}
                        className="rounded-md border border-border bg-background/60 px-2 py-1"
                      >
                        {s.label}: <strong>{formatNumber(s.count)}</strong>
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
                  Top Groups
                </p>
                <div className="space-y-1">
                  {data.contacts.byGroup.slice(0, 4).map((g) => (
                    <div key={g.label} className="flex justify-between">
                      <span className="truncate text-muted-foreground">
                        {g.label}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatNumber(g.count)}
                      </span>
                    </div>
                  ))}
                  {data.contacts.byGroup.length === 0 ? (
                    <span className="text-muted-foreground">No groups yet.</span>
                  ) : null}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-tertiary">
                  Top Tags
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.contacts.byTag.slice(0, 6).map((t) => (
                    <StatusBadge
                      key={t.label}
                      label={`${t.label} (${t.count})`}
                      tone="neutral"
                      withDot={false}
                    />
                  ))}
                  {data.contacts.byTag.length === 0 ? (
                    <span className="text-muted-foreground">No tags yet.</span>
                  ) : null}
                </div>
              </div>
            </div>
          </ChartCard>

          <ChartCard
            title="Conversation & SLA Health"
            description="Measured from persisted message & conversation timestamps."
          >
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <StatsCard
                label="Open / Closed"
                value={`${data.conversations.totals.openConversations} / ${data.conversations.totals.closedConversations}`}
                helperText={`${data.conversations.totals.unassignedConversations} unassigned`}
              />
              <StatsCard
                label="Avg First Response"
                value={
                  data.conversations.totals.avgResponseMinutes !== null
                    ? `${data.conversations.totals.avgResponseMinutes} min`
                    : "N/A"
                }
                helperText={
                  data.conversations.totals.measuredResponseSamples > 0
                    ? `${data.conversations.totals.measuredResponseSamples} reply pairs`
                    : "No reply data yet"
                }
              />
              <StatsCard
                label="Avg Resolution"
                value={
                  data.conversations.totals.avgResolutionMinutes !== null
                    ? `${data.conversations.totals.avgResolutionMinutes} min`
                    : "N/A"
                }
                helperText={`${data.conversations.totals.measuredResolutionSamples} closed`}
              />
              <StatsCard
                label="Total Threads"
                value={data.conversations.totals.totalConversations}
                helperText="All org conversations"
              />
            </div>
          </ChartCard>

          <ChartCard
            title="Automation Engine Performance"
            description="WorkflowExecution & WorkflowExecutionStep telemetry."
          >
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-border p-2.5">
                  <p className="text-tertiary">Total Executions</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">
                    {formatNumber(data.automation.totals.totalExecutions)}
                  </p>
                </div>
                <div className="rounded-md border border-border p-2.5">
                  <p className="text-tertiary">Success Rate</p>
                  <p className="mt-1 text-base font-semibold text-primary tabular-nums">
                    {data.automation.totals.successRate}%
                  </p>
                </div>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Succeeded: {data.automation.totals.successfulExecutions}</span>
                <span>Failed: {data.automation.totals.failedExecutions}</span>
                <span>Skipped: {data.automation.totals.skippedExecutions}</span>
              </div>
              <div className="space-y-1 border-t border-border pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-tertiary">
                  Most Used Workflows
                </p>
                {data.automation.mostUsedWorkflows.slice(0, 3).map((wf) => (
                  <div key={wf.workflowId} className="flex justify-between">
                    <span className="truncate font-medium text-foreground">
                      {wf.name}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {wf.executions} runs ({wf.successRate}%)
                    </span>
                  </div>
                ))}
                {data.automation.mostUsedWorkflows.length === 0 ? (
                  <span className="text-muted-foreground">No executions in period.</span>
                ) : null}
              </div>
            </div>
          </ChartCard>
        </div>
      ) : null}

      {/* Row 5: Top Templates + Campaign Comparison */}
      {data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <ChartCard
            title="Top Performing Templates"
            description="Ranked by read volume from actual Message records."
          >
            <div className="-mx-5 -mb-5">
              <DataTable
                rows={data.messages.topTemplates}
                columns={templateColumns}
                getRowId={(t) => t.id}
                ariaLabel="Top performing templates"
                emptyState={
                  <EmptyState
                    title="No template sends recorded"
                    description="Template metrics appear here once approved templates are dispatched."
                  />
                }
              />
            </div>
          </ChartCard>

          <ChartCard
            title="Campaign Delivery Comparison"
            description="Delivery vs read rate across recent campaigns."
          >
            <div className="h-[240px] w-full">
              {mounted ? (
                campaignComparisonData.length === 0 ? (
                  <EmptyState
                    icon={Megaphone}
                    title="No campaign telemetry"
                    description="Create and run a campaign to compare delivery and read rates."
                  />
                ) : (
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
                )
              ) : null}
            </div>
          </ChartCard>
        </div>
      ) : null}

      {/* Row 6: Paginated Report Explorer & Server-Side CSV / Excel Export */}
      <ChartCard
        title="Reports & Server Export Explorer"
        description="Search, sort, paginate, and export verified organization-scoped reports."
      >
        <div className="space-y-3">
          <DataTableToolbar
            left={
              <>
                <div
                  role="tablist"
                  aria-label="Report dataset tabs"
                  className="inline-flex flex-wrap rounded-md border border-border bg-background p-0.5"
                >
                  {REPORT_TABS.map((tab) => (
                    <button
                      key={tab.code}
                      type="button"
                      role="tab"
                      aria-selected={reportType === tab.code}
                      onClick={() => {
                        setReportType(tab.code);
                        setReportPage(1);
                        setReportSearch("");
                      }}
                      className={cn(
                        "cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors",
                        reportType === tab.code
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <SearchInput
                  value={reportSearch}
                  onChange={(v) => {
                    setReportSearch(v);
                    setReportPage(1);
                  }}
                  placeholder={`Search ${reportType.toLowerCase()}...`}
                  ariaLabel="Search report rows"
                  className="w-full sm:w-60"
                />
              </>
            }
            right={
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setReportSortOrder((o) => (o === "desc" ? "asc" : "desc"))
                  }
                  className="h-8 text-xs"
                >
                  Sort: {reportSortOrder === "desc" ? "Newest" : "Oldest"}
                </Button>
                <ExportButton
                  label="CSV"
                  disabled={exporting}
                  onExport={() => handleExport("csv")}
                />
                <ExportButton
                  label="Excel"
                  disabled={exporting}
                  onExport={() => handleExport("excel")}
                />
              </div>
            }
          />

          {reportError ? (
            <div className="rounded-md border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
              {reportError}
            </div>
          ) : reportData?.restricted ? (
            <div className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 p-4 text-xs text-foreground">
              <ShieldAlert className="h-4 w-4 text-warning" />
              <span>{reportData.restrictionNotice}</span>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-background/70 text-[11px] uppercase tracking-wider text-tertiary">
                  <tr>
                    {(reportData?.columns ?? []).map((col) => (
                      <th key={col.key} className="px-3 py-2 font-semibold">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reportLoading && !reportData ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        Loading report rows...
                      </td>
                    </tr>
                  ) : !reportData || reportData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={reportData ? Math.max(1, reportData.columns.length) : 4}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        No records match the current range and filter.
                      </td>
                    </tr>
                  ) : (
                    reportData.rows.map((row, idx) => (
                      <tr
                        key={String(row.id ?? idx)}
                        className="hover:bg-accent/40"
                      >
                        {reportData.columns.map((col) => (
                          <td
                            key={col.key}
                            className="max-w-[260px] truncate px-3 py-2 text-foreground"
                          >
                            {String(row[col.key] ?? "—")}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {reportData && reportData.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span>
                Page {reportData.page} of {reportData.totalPages} (
                {formatNumber(reportData.totalCount)} records)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reportPage <= 1}
                  onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                  className="h-7 text-xs"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reportPage >= reportData.totalPages}
                  onClick={() =>
                    setReportPage((p) =>
                      Math.min(reportData.totalPages, p + 1)
                    )
                  }
                  className="h-7 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </ChartCard>
    </div>
  );
}
