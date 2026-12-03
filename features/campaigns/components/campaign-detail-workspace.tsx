"use client";

import { useState } from "react";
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
  RefreshCw,
  Send,
  Trash2,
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
import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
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
import { cn, formatNumber, triggerCsvDownload } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import { useCampaignDetail } from "../hooks/use-campaign-detail";
import { buildCampaignReportCsv } from "../services/campaign.client.service";
import type {
  CampaignRecipientDTO,
  CampaignRecipientStatusCode,
} from "../types/campaign.types";
import { CampaignStatusBadge } from "./campaign-status-badge";

interface CampaignDetailWorkspaceProps {
  campaignId: string;
}

export function CampaignDetailWorkspace({
  campaignId,
}: CampaignDetailWorkspaceProps) {
  const router = useRouter();
  const mounted = useHydrated();
  const { toast } = useToast();

  const {
    campaignDto,
    campaignUi,
    analytics,
    readiness,
    recipients,
    recipientsTotal,
    recipientPage,
    recipientPageSize,
    setRecipientPage,
    recipientStatus,
    setRecipientStatus,
    recipientSearch,
    setRecipientSearch,
    loading,
    mutating,
    refresh,
    start,
    pause,
    resume,
    cancel,
    duplicate,
    deleteDraft,
  } = useCampaignDetail(campaignId);

  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  if (!campaignUi && !loading) {
    return (
      <EmptyState
        title="Campaign not found"
        description="This campaign record may have been removed or belongs to another organization."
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

  const campaign = campaignUi;
  if (!campaign) return null;

  const targeted = analytics?.totalTargeted ?? campaign.eligibleCount;
  const sent = analytics?.sentCount ?? campaign.sent;
  const delivered = analytics?.deliveredCount ?? campaign.delivered;
  const read = analytics?.readCount ?? campaign.read;
  const failed = analytics?.failedCount ?? campaign.failed;
  const skipped = analytics?.skippedCount ?? 0;
  const deliveryRate = analytics?.deliveryRate ?? 0;
  const readRate = analytics?.readRate ?? 0;

  const canStart =
    campaign.status === "Draft" || campaign.status === "Scheduled";
  const canPause =
    campaign.status === "Running" ||
    campaign.status === "Queued" ||
    campaign.status === "Processing" ||
    campaign.status === "Scheduled";
  const canResume = campaign.status === "Paused";
  const canCancel =
    canPause || canResume || campaign.status === "Draft";
  const canDelete =
    campaign.status === "Draft" || campaign.status === "Cancelled";

  const chartData = [
    { stage: "Targeted", count: targeted },
    { stage: "Sent", count: sent },
    { stage: "Delivered", count: delivered },
    { stage: "Read", count: read },
    { stage: "Failed", count: failed },
  ];

  const failedList = recipients.filter((r) => r.status === "FAILED");

  const recipientColumns: DataTableColumn<CampaignRecipientDTO>[] = [
    {
      id: "name",
      header: "Recipient",
      render: (r) => (
        <span className="font-medium text-foreground">{r.name}</span>
      ),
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
            r.status === "READ" || r.status === "DELIVERED"
              ? "success"
              : r.status === "FAILED"
                ? "danger"
                : r.status === "SENT"
                  ? "info"
                  : r.status === "SKIPPED"
                    ? "neutral"
                    : "warning"
          }
        />
      ),
    },
    {
      id: "attempts",
      header: "Attempts",
      align: "right",
      render: (r) => (
        <span className="tabular-nums text-muted-foreground">
          {r.attemptCount}
        </span>
      ),
    },
    {
      id: "reason",
      header: "Diagnostic / Meta ID",
      render: (r) => (
        <span className="max-w-[240px] truncate block text-xs text-muted-foreground">
          {r.errorMessage
            ? r.errorMessage
            : r.metaMessageId
              ? r.metaMessageId
              : "—"}
        </span>
      ),
    },
    {
      id: "updatedAt",
      header: "Updated",
      align: "right",
      render: (r) => (
        <span className="text-tertiary text-xs tabular-nums whitespace-nowrap">
          {new Date(r.updatedAt).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
          <Link href="/dashboard/campaigns">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Campaigns
          </Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void refresh()}
          className="h-7 gap-1.5 px-2.5 text-xs"
        >
          <RefreshCw
            className={cn("h-3 w-3", loading && "animate-spin text-primary")}
          />
          <span>Refresh</span>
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
              disabled={mutating}
              onClick={async () => {
                const newId = await duplicate();
                if (newId) router.push(`/dashboard/campaigns/${newId}`);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>

            {canStart ? (
              <Button
                size="sm"
                disabled={mutating || !readiness.canDispatch}
                onClick={() => void start()}
                title={readiness.reason ?? "Launch asynchronous dispatch"}
                className="h-8 gap-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                {readiness.canDispatch ? "Start Campaign" : "Meta/Redis Required"}
              </Button>
            ) : null}

            {canPause ? (
              <Button
                variant="outline"
                size="sm"
                disabled={mutating}
                onClick={() => void pause()}
                className="h-8 gap-1.5 text-xs"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            ) : null}

            {canResume ? (
              <Button
                size="sm"
                disabled={mutating || !readiness.canDispatch}
                onClick={() => void resume()}
                className="h-8 gap-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
            ) : null}

            {canCancel && !canDelete ? (
              <Button
                variant="outline"
                size="sm"
                disabled={mutating}
                onClick={() => setCancelConfirmOpen(true)}
                className="h-8 gap-1.5 text-xs text-danger hover:text-danger"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </Button>
            ) : null}

            {canDelete ? (
              <Button
                variant="outline"
                size="sm"
                disabled={mutating}
                onClick={() => setDeleteConfirmOpen(true)}
                className="h-8 gap-1.5 text-xs text-danger hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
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
              Export CSV
            </Button>
          </>
        }
      />

      {/* Distinct KPI Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          label="Targeted Snapshot"
          value={targeted}
          helperText={skipped > 0 ? `${skipped} skipped` : campaign.audienceLabel}
          icon={Users}
        />
        <StatsCard
          label="Sent"
          value={sent}
          helperText="Accepted by Meta Cloud API"
          icon={Send}
        />
        <StatsCard
          label="Delivered"
          value={delivered}
          helperText={`${deliveryRate}% confirmed delivery`}
          icon={CheckCheck}
          tone="success"
        />
        <StatsCard
          label="Read"
          value={read}
          helperText={`${readRate}% read rate`}
          icon={Eye}
          tone="success"
        />
        <StatsCard
          label="Failed"
          value={failed}
          helperText="Rejected or errored"
          icon={AlertTriangle}
          tone={failed > 0 ? "danger" : "default"}
        />
      </div>

      {/* Funnel Chart + Activity Timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Campaign Funnel Performance</CardTitle>
            <CardDescription>
              Distinct progression tracked via Meta Cloud API webhooks (Sent vs
              Delivered vs Read vs Failed).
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
                        "Recipients",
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
            <CardTitle>Campaign Configuration & Timeline</CardTitle>
            <CardDescription>
              Template, sender account, and execution log.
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
              {campaignDto?.templateName ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Template</span>
                  <span className="truncate font-mono text-[11px] text-foreground">
                    {campaignDto.templateName}
                  </span>
                </div>
              ) : null}
              {campaignDto?.whatsappAccountLabel ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Sender</span>
                  <span className="truncate text-foreground">
                    {campaignDto.whatsappAccountLabel}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Timezone</span>
                <span className="text-foreground">{campaign.timezone}</span>
              </div>
              {campaign.scheduledAt ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Scheduled for</span>
                  <span className="font-medium text-foreground">
                    {new Date(campaign.scheduledAt).toLocaleString()}
                  </span>
                </div>
              ) : null}
            </div>
            <ActivityTimeline items={campaign.activities} />
          </CardContent>
        </Card>
      </div>

      {/* Recipient-Level Paginated Report */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recipient Tracking ({recipientsTotal})</CardTitle>
            <CardDescription>
              Per-recipient phone snapshots, delivery status, attempt counts, and
              Meta diagnostics.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={recipientSearch}
              onChange={setRecipientSearch}
              placeholder="Search name or phone..."
              ariaLabel="Search campaign recipients"
              className="w-full sm:w-52"
            />
            <FilterDropdown
              label="Status"
              value={recipientStatus}
              onChange={(v) =>
                setRecipientStatus(v as "ALL" | CampaignRecipientStatusCode)
              }
              options={[
                { value: "ALL", label: "All Recipients" },
                { value: "PENDING", label: "Pending" },
                { value: "QUEUED", label: "Queued" },
                { value: "PROCESSING", label: "Processing" },
                { value: "SENT", label: "Sent" },
                { value: "DELIVERED", label: "Delivered" },
                { value: "READ", label: "Read" },
                { value: "FAILED", label: "Failed" },
                { value: "SKIPPED", label: "Skipped" },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          <DataTable
            rows={recipients}
            columns={recipientColumns}
            getRowId={(r) => r.id}
            ariaLabel="Campaign recipient tracking table"
            emptyState={
              <EmptyState
                title={
                  loading
                    ? "Loading recipients..."
                    : "No recipients recorded yet"
                }
                description="Eligible opted-in recipients are snapshotted when the campaign is scheduled or launched."
                badgeText={loading ? "Loading" : "Empty"}
              />
            }
          />
          <Pagination
            page={recipientPage}
            pageSize={recipientPageSize}
            totalItems={recipientsTotal}
            onPageChange={setRecipientPage}
          />
        </CardContent>
      </Card>

      {failedList.length > 0 ? (
        <Card className="border-red-200/70 dark:border-red-900/50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="h-4 w-4" />
              Failed Recipients on Current Page ({failedList.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {failedList.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2"
              >
                <span className="font-medium text-foreground">
                  {r.name} ({r.phone})
                </span>
                <span className="text-danger">{r.errorMessage}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <ConfirmationDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title={`Cancel "${campaign.name}"?`}
        description="Cancelling stops remaining queued dispatches and marks unsent recipients as Skipped."
        confirmLabel="Cancel Campaign"
        destructive
        onConfirm={() => {
          setCancelConfirmOpen(false);
          void cancel();
        }}
      />

      <ConfirmationDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={`Delete "${campaign.name}"?`}
        description="Permanently deletes this campaign record from your workspace."
        confirmLabel="Delete Campaign"
        destructive
        onConfirm={async () => {
          setDeleteConfirmOpen(false);
          const ok = await deleteDraft();
          if (ok) router.push("/dashboard/campaigns");
        }}
      />
    </div>
  );
}
