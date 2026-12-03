"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Inbox,
  RefreshCw,
  Timer,
  UserX,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { ChartCard } from "@/components/shared/chart-card";
import { ChartTooltip } from "@/components/shared/chart-tooltip";
import { ContactAvatar } from "@/components/shared/contact-avatar";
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
  useTeamPerformanceAnalytics,
  type AgentPerformanceRowDTO,
} from "@/features/analytics";

export function TeamPerformanceWorkspace() {
  const mounted = useHydrated();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, refresh } = useTeamPerformanceAnalytics(range);

  async function handleExport(format: "csv" | "excel") {
    setExporting(true);
    try {
      const res = await exportReportAction({
        reportType: "TEAM",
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
          title: `Team report exported (${res.data.rowCount} agents)`,
          tone: "success",
        });
      } else {
        toast({
          title: "Export failed",
          description: res.error ?? "Unable to export team performance report.",
          tone: "danger",
        });
      }
    } finally {
      setExporting(false);
    }
  }

  const columns: DataTableColumn<AgentPerformanceRowDTO>[] = [
    {
      id: "name",
      header: "Team Member",
      render: (a) => (
        <div className="flex items-center gap-2.5">
          <ContactAvatar name={a.name} size="sm" />
          <div>
            <p className="font-medium text-foreground">{a.name}</p>
            <p className="text-[11px] text-tertiary">{a.roleName}</p>
          </div>
        </div>
      ),
    },
    {
      id: "assigned",
      header: "Assigned",
      align: "right",
      render: (a) => formatNumber(a.assignedConversations),
    },
    {
      id: "resolved",
      header: "Resolved",
      align: "right",
      render: (a) => formatNumber(a.resolvedConversations),
    },
    {
      id: "open",
      header: "Open",
      align: "right",
      render: (a) => formatNumber(a.openConversations),
    },
    {
      id: "messages",
      header: "Outbound Messages",
      align: "right",
      render: (a) => formatNumber(a.outboundMessagesSent),
    },
    {
      id: "avgResponse",
      header: "Avg. Response",
      align: "right",
      render: (a) =>
        a.avgResponseMinutes !== null ? `${a.avgResponseMinutes} min` : "N/A",
    },
    {
      id: "rate",
      header: "Resolution Rate",
      align: "right",
      render: (a) => (
        <StatusBadge
          label={`${a.resolutionRate.toFixed(1)}%`}
          tone={a.resolutionRate >= 70 ? "success" : "info"}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Conversation & Team Performance"
        description="First-response latency, resolution SLAs, unassigned queue load, and per-agent workload."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {data ? `Timezone: ${data.bounds.timezone}` : "Team SLA Analytics"}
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

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[10px] border border-border bg-card/60"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="rounded-lg border border-border bg-card/70 px-4 py-2.5 text-[11.5px] text-muted-foreground">
            <strong className="text-foreground">Calculation Method:</strong>{" "}
            {data.responseTimeMethod}
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <StatsCard
              label="Total Conversations"
              value={data.conversationSummary.totalConversations}
              helperText={`${data.agents.length} active members`}
              icon={Users}
            />
            <StatsCard
              label="Open Conversations"
              value={data.conversationSummary.openConversations}
              helperText="Active queues"
              icon={Inbox}
            />
            <StatsCard
              label="Closed / Resolved"
              value={
                data.conversationSummary.closedConversations +
                data.conversationSummary.archivedConversations
              }
              helperText="Closed or archived"
              icon={CheckCircle2}
              tone="success"
            />
            <StatsCard
              label="Unassigned Queue"
              value={data.conversationSummary.unassignedConversations}
              helperText="Awaiting agent claim"
              icon={UserX}
              tone={
                data.conversationSummary.unassignedConversations > 0
                  ? "warning"
                  : "default"
              }
            />
            <StatsCard
              label="Avg. Response Time"
              value={
                data.conversationSummary.avgResponseMinutes !== null
                  ? `${data.conversationSummary.avgResponseMinutes}m`
                  : "N/A"
              }
              helperText={
                data.conversationSummary.measuredResponseSamples > 0
                  ? `${data.conversationSummary.measuredResponseSamples} measured pairs`
                  : "Insufficient timestamp pairs"
              }
              icon={Timer}
              tone="success"
            />
            <StatsCard
              label="Avg. Resolution Time"
              value={
                data.conversationSummary.avgResolutionMinutes !== null
                  ? `${data.conversationSummary.avgResolutionMinutes}m`
                  : "N/A"
              }
              helperText={
                data.conversationSummary.measuredResolutionSamples > 0
                  ? `${data.conversationSummary.measuredResolutionSamples} closed threads`
                  : "No closed threads in range"
              }
              icon={Clock}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Conversations by Assigned Agent"
              description="Assigned vs resolved workload by active workspace member."
            >
              <div className="h-[240px] w-full">
                {mounted ? (
                  data.agents.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="No active team members"
                      description="Invite agents or assign inbox threads to view workload breakdown."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.agents}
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
                          tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                        />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar
                          dataKey="assignedConversations"
                          name="Assigned"
                          fill="var(--chart-delivered)"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="resolvedConversations"
                          name="Resolved"
                          fill="var(--chart-sent)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )
                ) : null}
              </div>
            </ChartCard>

            <ChartCard
              title="Conversation Opened vs Resolved Trend"
              description={`Daily inbox intake and closures (${data.bounds.label}).`}
            >
              <div className="h-[240px] w-full">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.resolutionTrend}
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
                      <Area
                        type="monotone"
                        dataKey="resolved"
                        name="Resolved"
                        stroke="var(--chart-sent)"
                        strokeWidth={1.75}
                        fill="var(--chart-sent)"
                        fillOpacity={0.09}
                      />
                      <Area
                        type="monotone"
                        dataKey="opened"
                        name="Opened"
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

          {/* Agent Table */}
          <ChartCard
            title="Agent Performance Table"
            description="Conversation volume, outbound replies, first-response SLA, and resolution rate."
          >
            <div className="-mx-5 -mb-5">
              <DataTable
                rows={data.agents}
                columns={columns}
                getRowId={(a) => a.agentId}
                ariaLabel="Team member performance table"
                emptyState={
                  <EmptyState
                    title="No agent metrics available"
                    description="Assign conversations and respond to inbound messages to populate SLA data."
                  />
                }
              />
            </div>
          </ChartCard>
        </>
      ) : null}
    </div>
  );
}
