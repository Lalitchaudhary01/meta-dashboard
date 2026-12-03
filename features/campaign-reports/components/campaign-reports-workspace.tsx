"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCheck,
  Eye,
  Megaphone,
  Percent,
  RefreshCw,
  Send,
  SkipForward,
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
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/hooks/use-hydrated";
import { useToast } from "@/providers/toast-provider";
import { cn, formatNumber } from "@/lib/utils";
import type { AnalyticsRangeSelection } from "@/types/modules";
import {
  exportReportAction,
  triggerAnalyticsDownload,
  useCampaignAnalyticsReport,
  type CampaignPerformanceRowDTO,
  type CampaignRecipientReportRowDTO,
} from "@/features/analytics";

export function CampaignReportsWorkspace() {
  const mounted = useHydrated();
  const { toast } = useToast();

  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("all");
  const [recipientPage, setRecipientPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const { data, loading, error, refresh } = useCampaignAnalyticsReport({
    range,
    campaignId:
      selectedCampaignId === "all" ? undefined : selectedCampaignId,
    recipientPage,
    recipientPageSize: 20,
  });

  async function handleExport(format: "csv" | "excel") {
    setExporting(true);
    try {
      const res = await exportReportAction({
        reportType: "CAMPAIGNS",
        format,
        preset: range.preset,
        custom: range.custom,
        campaignId:
          selectedCampaignId === "all" ? undefined : selectedCampaignId,
      });
      if (res.success && res.data) {
        triggerAnalyticsDownload(
          res.data.fileName,
          res.data.mimeType,
          res.data.content
        );
        toast({
          title: `Campaign report exported (${res.data.rowCount} rows)`,
          tone: "success",
        });
      } else {
        toast({
          title: "Export failed",
          description: res.error ?? "Unable to export campaign report.",
          tone: "danger",
        });
      }
    } finally {
      setExporting(false);
    }
  }

  const campaignColumns: DataTableColumn<CampaignPerformanceRowDTO>[] = [
    {
      id: "name",
      header: "Campaign",
      render: (c) => (
        <div>
          <p className="font-medium text-foreground">{c.name}</p>
          <p className="text-[11px] text-tertiary">
            {c.templateName ?? "No template"} ·{" "}
            {new Date(c.createdAt).toLocaleDateString()}
            {c.completedAt
              ? ` → ${new Date(c.completedAt).toLocaleDateString()}`
              : ""}
          </p>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (c) => (
        <StatusBadge
          label={c.status}
          tone={
            c.status === "COMPLETED"
              ? "success"
              : c.status === "FAILED" || c.status === "CANCELLED"
                ? "danger"
                : "info"
          }
        />
      ),
    },
    {
      id: "audience",
      header: "Audience",
      align: "right",
      render: (c) => formatNumber(c.audienceSize),
    },
    {
      id: "queued",
      header: "Queued",
      align: "right",
      render: (c) => formatNumber(c.queuedRecipients),
    },
    {
      id: "sent",
      header: "Sent",
      align: "right",
      render: (c) => formatNumber(c.sentCount),
    },
    {
      id: "delivered",
      header: "Delivered",
      align: "right",
      render: (c) => formatNumber(c.deliveredCount),
    },
    {
      id: "read",
      header: "Read",
      align: "right",
      render: (c) => formatNumber(c.readCount),
    },
    {
      id: "failed",
      header: "Failed",
      align: "right",
      render: (c) => formatNumber(c.failedCount),
    },
    {
      id: "skipped",
      header: "Skipped",
      align: "right",
      render: (c) => formatNumber(c.skippedCount),
    },
    {
      id: "rates",
      header: "Delivery / Read / Fail",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-xs">
          {c.deliveryRate}% / {c.readRate}% / {c.failureRate}%
        </span>
      ),
    },
  ];

  const recipientColumns: DataTableColumn<CampaignRecipientReportRowDTO>[] = [
    {
      id: "name",
      header: "Recipient",
      render: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.contactName}</p>
          <p className="text-[11px] text-tertiary">{r.campaignName}</p>
        </div>
      ),
    },
    {
      id: "phone",
      header: "Phone",
      render: (r) => (
        <span className="font-mono text-[11.5px] tabular-nums">
          {r.phoneNumber}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (r) => (
        <StatusBadge
          label={r.status}
          tone={
            r.status === "READ" || r.status === "DELIVERED"
              ? "success"
              : r.status === "FAILED"
                ? "danger"
                : r.status === "SKIPPED"
                  ? "warning"
                  : "info"
          }
        />
      ),
    },
    {
      id: "attempts",
      header: "Attempts",
      align: "right",
      render: (r) => r.attemptCount,
    },
    {
      id: "failureReason",
      header: "Error / Diagnostic",
      render: (r) => (
        <span className="text-muted-foreground">
          {r.errorCode
            ? `${r.errorCode}${r.errorMessage ? `: ${r.errorMessage}` : ""}`
            : r.errorMessage ?? "—"}
        </span>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      align: "right",
      render: (r) => (
        <span className="whitespace-nowrap text-tertiary">
          {new Date(r.updatedAt).toLocaleString()}
        </span>
      ),
    },
  ];

  const bestChart =
    data?.bestPerforming.map((c) => ({
      name: c.name.length > 16 ? `${c.name.slice(0, 14)}…` : c.name,
      sent: c.sentCount,
      delivered: c.deliveredCount,
      read: c.readCount,
      failed: c.failedCount,
    })) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Campaign Reports"
        description="Per-campaign delivery conversion, audience telemetry, and paginated recipient logs."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {data ? `Timezone: ${data.bounds.timezone}` : "Campaign Analytics"}
          </span>
        }
        actions={
          <>
            <Select
              aria-label="Select campaign"
              value={selectedCampaignId}
              onChange={(e) => {
                setSelectedCampaignId(e.target.value);
                setRecipientPage(1);
              }}
              className="h-8 w-52 text-xs"
            >
              <option value="all">All Campaigns</option>
              {(data?.campaigns ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <AnalyticsRangePicker
              value={range}
              onChange={(next) => {
                setRange(next);
                setRecipientPage(1);
              }}
            />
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[10px] border border-border bg-card/60"
            />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatsCard
              label="Audience Size"
              value={data.summary.audienceSize}
              helperText={`${formatNumber(data.summary.queuedRecipients)} queued`}
              icon={Users}
            />
            <StatsCard
              label="Messages Sent"
              value={data.summary.sentCount}
              helperText={`${data.summary.totalCampaigns} campaigns (${data.summary.completedCampaigns} completed)`}
              icon={Send}
            />
            <StatsCard
              label="Delivered"
              value={data.summary.deliveredCount}
              helperText={`${data.summary.deliveryRate}% delivery rate`}
              icon={CheckCheck}
              tone="success"
            />
            <StatsCard
              label="Read Receipts"
              value={data.summary.readCount}
              helperText={`${data.summary.readRate}% read rate`}
              icon={Eye}
              tone="success"
            />
            <StatsCard
              label="Failed"
              value={data.summary.failedCount}
              helperText={`${data.summary.failureRate}% failure rate`}
              icon={AlertTriangle}
              tone={data.summary.failedCount > 0 ? "danger" : "default"}
            />
            <StatsCard
              label="Skipped Recipients"
              value={data.summary.skippedCount}
              helperText="Opt-out / suppressed"
              icon={SkipForward}
            />
            <StatsCard
              label="Delivery Conversion"
              value={`${data.summary.deliveryRate}%`}
              helperText="Delivered / Sent"
              icon={Percent}
              tone="success"
            />
            <StatsCard
              label="Active Campaigns"
              value={data.summary.activeCampaigns}
              helperText="Processing or queued"
              icon={Megaphone}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Best Performing Campaigns"
              description="Comparison of sent, delivered, and read counts across top campaigns."
            >
              <div className="h-[240px] w-full">
                {mounted ? (
                  bestChart.length === 0 ? (
                    <EmptyState
                      icon={Megaphone}
                      title="No dispatched campaigns"
                      description="Campaign comparison bars populate once recipients are sent."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={bestChart}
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
                        <Bar
                          dataKey="sent"
                          name="Sent"
                          fill="var(--chart-sent)"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="delivered"
                          name="Delivered"
                          fill="var(--chart-delivered)"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="read"
                          name="Read"
                          fill="var(--chart-read)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )
                ) : null}
              </div>
            </ChartCard>

            <ChartCard
              title="Campaign Performance Over Time"
              description="Sent vs delivered vs read trajectory by campaign creation date."
            >
              <div className="h-[240px] w-full">
                {mounted ? (
                  data.performanceOverTime.length === 0 ? (
                    <EmptyState
                      icon={Megaphone}
                      title="No campaign timeline data"
                      description="Run campaigns across dates to track delivery progression."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.performanceOverTime}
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
                      </AreaChart>
                    </ResponsiveContainer>
                  )
                ) : null}
              </div>
            </ChartCard>
          </div>

          {/* All Campaigns Summary Table */}
          <ChartCard
            title="Campaign Performance Detail"
            description={`${formatNumber(data.campaigns.length)} campaign(s) in selected window.`}
          >
            <div className="-mx-5 -mb-5">
              <DataTable
                rows={data.campaigns}
                columns={campaignColumns}
                getRowId={(c) => c.id}
                onRowClick={(c) => {
                  setSelectedCampaignId(c.id);
                  setRecipientPage(1);
                }}
                ariaLabel="Campaign performance table"
                emptyState={
                  <EmptyState
                    title="No campaigns in date range"
                    description="Create a campaign or expand your date range to inspect results."
                  />
                }
              />
            </div>
          </ChartCard>

          {/* Recipient-level results */}
          <ChartCard
            title="Recipient-Level Report"
            description={`Showing page ${data.recipients.page} of ${data.recipients.totalPages} (${formatNumber(data.recipients.totalCount)} recipients).`}
          >
            <div className="-mx-5 -mb-5">
              <DataTable
                rows={data.recipients.items}
                columns={recipientColumns}
                getRowId={(r) => r.id}
                ariaLabel="Campaign recipient results"
                emptyState={
                  <EmptyState
                    title="No recipient telemetry"
                    description="Select a campaign or trigger dispatches to view recipient outcomes."
                    badgeText="Empty"
                  />
                }
              />
            </div>
            {data.recipients.totalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <span>
                  Page {data.recipients.page} of {data.recipients.totalPages} (
                  {formatNumber(data.recipients.totalCount)} recipients)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={recipientPage <= 1}
                    onClick={() => setRecipientPage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs"
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={recipientPage >= data.recipients.totalPages}
                    onClick={() =>
                      setRecipientPage((p) =>
                        Math.min(data.recipients.totalPages, p + 1)
                      )
                    }
                    className="h-7 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </ChartCard>
        </>
      ) : null}
    </div>
  );
}
