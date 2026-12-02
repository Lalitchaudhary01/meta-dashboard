"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  Copy,
  Download,
  Eye,
  Pause,
  Play,
  Send,
  Users,
  XCircle,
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
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useHydrated } from "@/hooks/use-hydrated";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { buildCampaignReportCsv } from "@/services/campaigns.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import { formatNumber } from "@/lib/utils";
import type { CampaignRecipient, CampaignRecipientStatus } from "@/types/crm";

interface CampaignDetailWorkspaceProps {
  campaignId: string;
}

export function CampaignDetailWorkspace({
  campaignId,
}: CampaignDetailWorkspaceProps) {
  const router = useRouter();
  const mounted = useHydrated();
  const { campaigns } = useCrmState();
  const { toast } = useToast();

  const campaign = useMemo(
    () => campaigns.find((c) => c.id === campaignId) ?? null,
    [campaigns, campaignId]
  );

  const [recipientFilter, setRecipientFilter] = useState<
    "all" | CampaignRecipientStatus
  >("all");
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  if (!campaign) {
    return (
      <EmptyState
        title="Campaign not found"
        description="This campaign record may have been removed."
        badgeText="Not Found"
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/campaigns">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Campaigns
            </Link>
          </Button>
        }
      />
    );
  }

  const deliveryRate =
    campaign.sent > 0
      ? Math.round((campaign.delivered / campaign.sent) * 100)
      : 0;
  const readRate =
    campaign.delivered > 0
      ? Math.round((campaign.read / campaign.delivered) * 100)
      : 0;

  const canPause = campaign.status === "Running" || campaign.status === "Queued";
  const canResume = campaign.status === "Draft" || campaign.status === "Scheduled";
  const canCancel =
    campaign.status === "Running" ||
    campaign.status === "Queued" ||
    campaign.status === "Scheduled";

  const chartData = [
    { stage: "Recipients", count: campaign.eligibleCount },
    { stage: "Sent", count: campaign.sent },
    { stage: "Delivered", count: campaign.delivered },
    { stage: "Read", count: campaign.read },
    { stage: "Failed", count: campaign.failed },
  ];

  const filteredRecipients = campaign.recipients.filter((r) =>
    recipientFilter === "all" ? true : r.status === recipientFilter
  );

  const failedRecipients = campaign.recipients.filter(
    (r) => r.status === "Failed"
  );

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
      header: "Delivery Status",
      render: (r) => (
        <StatusBadge
          label={r.status}
          tone={
            r.status === "Read" || r.status === "Delivered"
              ? "success"
              : r.status === "Failed"
                ? "danger"
                : r.status === "Sent"
                  ? "info"
                  : "warning"
          }
        />
      ),
    },
    {
      id: "reason",
      header: "Diagnostic",
      render: (r) => (
        <span className="text-muted-foreground">
          {r.failureReason || "—"}
        </span>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      align: "right",
      render: (r) => (
        <span className="text-tertiary whitespace-nowrap">{r.updatedAt}</span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
          <Link href="/dashboard/campaigns">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Campaigns
          </Link>
        </Button>
      </div>

      <PageHeader
        title={campaign.name}
        description={campaign.description}
        badge={<CampaignStatusBadge status={campaign.status} />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const copy = crmActions.duplicateCampaign(campaign.id);
                if (copy) {
                  toast({
                    title: "Campaign duplicated",
                    description: `Created draft "${copy.name}".`,
                    tone: "success",
                  });
                  router.push(`/dashboard/campaigns/${copy.id}`);
                }
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>

            {canPause ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  crmActions.updateCampaignStatus(campaign.id, "Scheduled");
                  toast({ title: "Campaign paused (Demo)", tone: "info" });
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            ) : null}

            {canResume ? (
              <Button
                size="sm"
                onClick={() => {
                  crmActions.updateCampaignStatus(campaign.id, "Running");
                  toast({ title: "Campaign resumed (Demo)", tone: "success" });
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            ) : null}

            {canCancel ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCancelConfirmOpen(true)}
                className="h-8 gap-1.5 text-xs text-danger hover:text-danger"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </Button>
            ) : null}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                triggerCsvDownload(
                  `${campaign.name.toLowerCase().replace(/\s+/g, "-")}-report.csv`,
                  buildCampaignReportCsv(campaign)
                );
                toast({
                  title: "Campaign report exported",
                  tone: "success",
                });
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Export Report
            </Button>
          </>
        }
      />

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          label="Total Recipients"
          value={campaign.eligibleCount}
          helperText={`${campaign.excludedOptOutCount} opted-out excluded`}
          icon={Users}
        />
        <StatsCard
          label="Messages Sent"
          value={campaign.sent}
          helperText={`Audience: ${campaign.audienceLabel}`}
          icon={Send}
        />
        <StatsCard
          label="Delivered"
          value={campaign.delivered}
          helperText={`${deliveryRate}% delivery rate`}
          icon={CheckCheck}
          tone="success"
        />
        <StatsCard
          label="Read"
          value={campaign.read}
          helperText={`${readRate}% read rate`}
          icon={Eye}
          tone="success"
        />
        <StatsCard
          label="Failed"
          value={campaign.failed}
          helperText="Bounced or throttled"
          icon={AlertTriangle}
          tone={campaign.failed > 0 ? "danger" : "default"}
        />
      </div>

      {/* Funnel Chart + Overview / Timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Campaign Funnel Performance</CardTitle>
            <CardDescription>
              Delivery progression across eligible opted-in recipients (demo figures).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[240px] w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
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
                    <Tooltip
                      formatter={(val) => [
                        formatNumber(Number(val ?? 0)),
                        "Messages",
                      ]}
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "0.5rem",
                        fontSize: "12px",
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      fill="var(--chart-sent)"
                      radius={[6, 6, 0, 0]}
                      barSize={38}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded-md bg-muted/50" />
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Campaign Activity</CardTitle>
            <CardDescription>
              Execution timeline and Meta compliance checks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 rounded-lg border border-border bg-background/60 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Category</span>
                <span className="font-medium text-foreground">
                  {campaign.category}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Timezone</span>
                <span className="text-foreground">{campaign.timezone}</span>
              </div>
              {campaign.scheduledAt ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Scheduled for</span>
                  <span className="font-medium text-foreground">
                    {campaign.scheduledAt}
                  </span>
                </div>
              ) : null}
            </div>
            <ActivityTimeline items={campaign.activities} />
          </CardContent>
        </Card>
      </div>

      {/* Recipient Report + Failed Recipients */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recipient-Level Report</CardTitle>
            <CardDescription>
              Individual recipient statuses and error diagnostics.
            </CardDescription>
          </div>
          <FilterDropdown
            label="Status"
            value={recipientFilter}
            onChange={(v) =>
              setRecipientFilter(v as "all" | CampaignRecipientStatus)
            }
            options={[
              { value: "all", label: "All Recipients" },
              { value: "Read", label: "Read" },
              { value: "Delivered", label: "Delivered" },
              { value: "Sent", label: "Sent" },
              { value: "Queued", label: "Queued" },
              { value: "Failed", label: "Failed" },
            ]}
          />
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <DataTable
            rows={filteredRecipients}
            columns={recipientColumns}
            getRowId={(r) => r.contactId}
            ariaLabel="Campaign recipient report table"
            emptyState={
              <EmptyState
                title="No recipient telemetry recorded"
                description="Recipient statuses populate when a demo campaign runs or is queued."
                badgeText="No Records"
              />
            }
          />
        </CardContent>
      </Card>

      {failedRecipients.length > 0 ? (
        <Card className="border-red-200/70 dark:border-red-900/50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="h-4 w-4" />
              Failed Recipients ({failedRecipients.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {failedRecipients.map((r) => (
              <div
                key={r.contactId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2"
              >
                <span className="font-medium text-foreground">
                  {r.name} ({r.phone})
                </span>
                <span className="text-danger">{r.failureReason}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <ConfirmationDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={`Cancel "${campaign.name}"?`}
        description="Cancelling stops remaining queued dispatches in this demo campaign."
        confirmLabel="Cancel Campaign"
        destructive
        onConfirm={() => {
          crmActions.updateCampaignStatus(campaign.id, "Cancelled");
          toast({ title: "Campaign cancelled", tone: "info" });
        }}
      />
    </div>
  );
}

