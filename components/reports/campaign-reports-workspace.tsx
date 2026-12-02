"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCheck,
  Eye,
  Percent,
  Send,
} from "lucide-react";
import {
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
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { buildCampaignReportCsv } from "@/services/campaigns.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import { formatNumber } from "@/lib/utils";
import type { CampaignRecipient } from "@/types/crm";
import type { AnalyticsRangeSelection } from "@/types/modules";

export function CampaignReportsWorkspace() {
  const mounted = useHydrated();
  const { campaigns } = useCrmState();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    campaigns[0]?.id ?? "all"
  );

  const selectedCampaign = useMemo(
    () =>
      selectedCampaignId === "all"
        ? null
        : campaigns.find((c) => c.id === selectedCampaignId) ?? null,
    [campaigns, selectedCampaignId]
  );

  const aggregate = useMemo(() => {
    const scope = selectedCampaign ? [selectedCampaign] : campaigns;
    const sent = scope.reduce((s, c) => s + c.sent, 0);
    const delivered = scope.reduce((s, c) => s + c.delivered, 0);
    const read = scope.reduce((s, c) => s + c.read, 0);
    const failed = scope.reduce((s, c) => s + c.failed, 0);
    return {
      sent,
      delivered,
      read,
      failed,
      deliveryRate: sent > 0 ? Math.round((delivered / sent) * 100) : 0,
      readRate: delivered > 0 ? Math.round((read / delivered) * 100) : 0,
    };
  }, [campaigns, selectedCampaign]);

  const comparisonChart = useMemo(
    () =>
      campaigns.slice(0, 6).map((c) => ({
        name: c.name.length > 16 ? `${c.name.slice(0, 14)}…` : c.name,
        sent: c.sent,
        delivered: c.delivered,
        read: c.read,
      })),
    [campaigns]
  );

  const performanceChart = [
    { stage: "Sent", value: aggregate.sent },
    { stage: "Delivered", value: aggregate.delivered },
    { stage: "Read", value: aggregate.read },
    { stage: "Failed", value: aggregate.failed },
  ];

  const recipientRows = useMemo(() => {
    if (selectedCampaign) return selectedCampaign.recipients;
    return campaigns.flatMap((c) => c.recipients);
  }, [campaigns, selectedCampaign]);

  const recipientColumns: DataTableColumn<CampaignRecipient>[] = [
    {
      id: "name",
      header: "Recipient",
      render: (r) => <span className="font-medium text-foreground">{r.name}</span>,
    },
    {
      id: "phone",
      header: "Phone",
      render: (r) => (
        <span className="font-mono text-[11.5px] tabular-nums">{r.phone}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (r) => (
        <StatusBadge
          label={r.status}
          tone={
            r.status === "Read" || r.status === "Delivered"
              ? "success"
              : r.status === "Failed"
                ? "danger"
                : "info"
          }
        />
      ),
    },
    {
      id: "failureReason",
      header: "Notes / Error",
      render: (r) => (
        <span className="text-muted-foreground">{r.failureReason ?? "—"}</span>
      ),
    },
    {
      id: "updatedAt",
      header: "Timestamp",
      align: "right",
      render: (r) => (
        <span className="text-tertiary whitespace-nowrap">{r.updatedAt}</span>
      ),
    },
  ];

  function handleExport() {
    if (selectedCampaign) {
      triggerCsvDownload(
        `${selectedCampaign.name.toLowerCase().replace(/\s+/g, "-")}-report.csv`,
        buildCampaignReportCsv(selectedCampaign)
      );
    } else {
      const header = "Campaign,Status,Sent,Delivered,Read,Failed";
      const lines = campaigns.map(
        (c) =>
          `"${c.name}",${c.status},${c.sent},${c.delivered},${c.read},${c.failed}`
      );
      triggerCsvDownload(
        "connectflow-campaign-reports.csv",
        [header, ...lines].join("\n")
      );
    }
    toast({ title: "Campaign report CSV exported", tone: "success" });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Campaign Reports"
        description="Per-campaign delivery performance, read conversion, and recipient diagnostics."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Data
          </span>
        }
        actions={
          <>
            <Select
              aria-label="Select campaign"
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              className="h-8 w-52 text-xs"
            >
              <option value="all">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <AnalyticsRangePicker value={range} onChange={setRange} />
            <ExportButton label="Export CSV" onExport={handleExport} />
          </>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <StatsCard label="Sent Messages" value={aggregate.sent} icon={Send} />
        <StatsCard
          label="Delivered"
          value={aggregate.delivered}
          icon={CheckCheck}
          tone="success"
        />
        <StatsCard
          label="Read Messages"
          value={aggregate.read}
          icon={Eye}
          tone="success"
        />
        <StatsCard
          label="Failed"
          value={aggregate.failed}
          icon={AlertTriangle}
          tone={aggregate.failed > 0 ? "danger" : "default"}
        />
        <StatsCard
          label="Delivery Rate"
          value={`${aggregate.deliveryRate}%`}
          icon={Percent}
          tone="success"
        />
        <StatsCard
          label="Read Rate"
          value={`${aggregate.readRate}%`}
          icon={Percent}
          tone="success"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ChartCard
          title="Campaign Comparison"
          description="Sent, delivered and read volume across campaigns."
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={comparisonChart}
                  margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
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
                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="sent" name="Sent" fill="var(--chart-sent)" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="delivered"
                    name="Delivered"
                    fill="var(--chart-delivered)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="read" name="Read" fill="var(--chart-read)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>

        <ChartCard
          title="Selected Performance Breakdown"
          description={selectedCampaign?.name ?? "All campaigns combined"}
        >
          <div className="h-[240px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={performanceChart}
                  margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="stage"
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
                    dataKey="value"
                    name="Messages"
                    fill="var(--chart-sent)"
                    radius={[5, 5, 0, 0]}
                    barSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </div>
        </ChartCard>
      </div>

      {/* Recipient-level results */}
      <ChartCard
        title="Recipient-Level Results"
        description={`Showing ${formatNumber(recipientRows.length)} recipient telemetry record(s).`}
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            rows={recipientRows}
            columns={recipientColumns}
            getRowId={(r) => `${r.contactId}-${r.updatedAt}`}
            ariaLabel="Campaign recipient results"
            emptyState={
              <EmptyState
                title="No recipient telemetry"
                description="Select a completed or running campaign to inspect recipient statuses."
                badgeText="Empty"
              />
            }
          />
        </div>
      </ChartCard>
    </div>
  );
}

