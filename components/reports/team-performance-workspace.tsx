"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Inbox,
  Timer,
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
import { AnalyticsRangePicker } from "@/components/analytics/analytics-range-picker";
import { ChartCard } from "@/components/shared/chart-card";
import { ChartTooltip } from "@/components/shared/chart-tooltip";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { useHydrated } from "@/hooks/use-hydrated";
import { useToast } from "@/providers/toast-provider";
import { getAnalyticsSnapshot } from "@/services/analytics.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import type {
  AgentPerformanceMetric,
  AnalyticsRangeSelection,
} from "@/types/modules";

export function TeamPerformanceWorkspace() {
  const mounted = useHydrated();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });

  const snapshot = useMemo(() => getAnalyticsSnapshot(range), [range]);

  const totals = useMemo(() => {
    const assigned = snapshot.agents.reduce((s, a) => s + a.assigned, 0);
    const resolved = snapshot.agents.reduce((s, a) => s + a.resolved, 0);
    const open = snapshot.agents.reduce((s, a) => s + a.open, 0);
    const pending = snapshot.agents.reduce((s, a) => s + a.pending, 0);
    const avgResponse =
      snapshot.agents.reduce((s, a) => s + a.avgResponseMinutes, 0) /
      snapshot.agents.length;
    return {
      assigned,
      resolved,
      open,
      pending,
      avgResponse: avgResponse.toFixed(1),
    };
  }, [snapshot.agents]);

  const columns: DataTableColumn<AgentPerformanceMetric>[] = [
    {
      id: "name",
      header: "Team Member",
      render: (a) => (
        <div className="flex items-center gap-2.5">
          <ContactAvatar name={a.name} size="sm" />
          <div>
            <p className="font-medium text-foreground">{a.name}</p>
            <p className="text-[11px] text-tertiary">{a.role}</p>
          </div>
        </div>
      ),
    },
    {
      id: "assigned",
      header: "Assigned",
      align: "right",
      render: (a) => a.assigned,
    },
    {
      id: "resolved",
      header: "Resolved",
      align: "right",
      render: (a) => a.resolved,
    },
    {
      id: "open",
      header: "Open",
      align: "right",
      render: (a) => a.open,
    },
    {
      id: "pending",
      header: "Pending",
      align: "right",
      render: (a) => a.pending,
    },
    {
      id: "avgResponse",
      header: "Avg. Response",
      align: "right",
      render: (a) => `${a.avgResponseMinutes.toFixed(1)} min`,
    },
    {
      id: "rate",
      header: "Resolution Rate",
      align: "right",
      render: (a) => (
        <StatusBadge label={`${a.resolutionRate.toFixed(1)}%`} tone="success" />
      ),
    },
  ];

  function handleExport() {
    const header = "Agent,Role,Assigned,Resolved,Open,Pending,AvgResponseMin,ResolutionRate";
    const lines = snapshot.agents.map(
      (a) =>
        `"${a.name}","${a.role}",${a.assigned},${a.resolved},${a.open},${a.pending},${a.avgResponseMinutes},${a.resolutionRate}`
    );
    triggerCsvDownload(
      "connectflow-team-performance-demo.csv",
      [header, ...lines].join("\n")
    );
    toast({ title: "Team performance CSV exported", tone: "success" });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team Performance"
        description="First-response time, resolution SLA, and agent workload metrics (demonstration data)."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Information Only
          </span>
        }
        actions={
          <>
            <AnalyticsRangePicker value={range} onChange={setRange} />
            <ExportButton label="Export Report" onExport={handleExport} />
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          label="Assigned Conversations"
          value={totals.assigned}
          helperText="Across 4 demo agents"
          icon={Users}
        />
        <StatsCard
          label="Resolved"
          value={totals.resolved}
          helperText="Closed within SLA"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Avg. Response Time"
          value={`${totals.avgResponse}m`}
          helperText="First customer reply"
          icon={Timer}
          tone="success"
        />
        <StatsCard
          label="Open Conversations"
          value={totals.open}
          helperText="Active inbox queues"
          icon={Inbox}
        />
        <StatsCard
          label="Pending Follow-up"
          value={totals.pending}
          helperText="Awaiting customer reply"
          icon={Clock}
          tone="warning"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Conversation Assignment Distribution"
          description="Assigned vs resolved workload by team member (demo metrics)."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...snapshot.agents]}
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
                    dataKey="assigned"
                    name="Assigned"
                    fill="var(--chart-delivered)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="resolved"
                    name="Resolved"
                    fill="var(--chart-sent)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>

        <ChartCard
          title="Resolution Trends"
          description="Daily opened vs resolved customer conversations."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={[...snapshot.resolutionTrends]}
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
        title="Team Member Performance (Demo)"
        description="Demonstration metrics for workspace inbox capacity planning."
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            rows={snapshot.agents}
            columns={columns}
            getRowId={(a) => a.id}
            ariaLabel="Team member performance table"
          />
        </div>
      </ChartCard>
    </div>
  );
}

