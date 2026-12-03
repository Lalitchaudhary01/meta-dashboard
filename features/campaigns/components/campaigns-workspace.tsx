"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Megaphone,
  Pause,
  Play,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";
import type { Campaign } from "@/types/crm";
import { useCampaignsManager } from "../hooks/use-campaigns-manager";
import type {
  CampaignCategoryCode,
  CampaignDTO,
  CampaignStatusCode,
} from "../types/campaign.types";
import { CampaignStatusBadge } from "./campaign-status-badge";
import { CampaignWizardModal } from "./campaign-wizard-modal";

export function CampaignsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialGroupId = searchParams.get("groupId");

  const {
    items,
    dtoItems,
    totalCount,
    page,
    pageSize,
    setPage,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    sortBy,
    setSortBy,
    kpis,
    readiness,
    loading,
    saving,
    actionId,
    saveCampaign,
    duplicateCampaign,
    deleteCampaign,
    pauseCampaign,
    resumeCampaign,
    cancelCampaign,
  } = useCampaignsManager();

  const [wizardOpen, setWizardOpen] = useState(Boolean(initialGroupId));
  const [editingDto, setEditingDto] = useState<CampaignDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Campaign | null>(null);

  const columns: DataTableColumn<Campaign>[] = [
    {
      id: "name",
      header: "Campaign Name",
      render: (c) => (
        <div className="min-w-0">
          <p className="font-medium text-foreground">{c.name}</p>
          <p className="max-w-[220px] truncate text-[11px] text-tertiary">
            {c.description}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Campaign Type",
      render: (c) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {c.category}
        </span>
      ),
    },
    {
      id: "audience",
      header: "Audience",
      render: (c) => (
        <span className="max-w-[160px] truncate block text-foreground">
          {c.audienceLabel}
        </span>
      ),
    },
    {
      id: "recipients",
      header: "Targeted",
      align: "right",
      render: (c) => formatNumber(c.eligibleCount),
    },
    {
      id: "sent",
      header: "Sent",
      align: "right",
      render: (c) => formatNumber(c.sent),
    },
    {
      id: "delivered",
      header: "Delivered",
      align: "right",
      render: (c) => formatNumber(c.delivered),
    },
    {
      id: "read",
      header: "Read",
      align: "right",
      render: (c) => formatNumber(c.read),
    },
    {
      id: "failed",
      header: "Failed",
      align: "right",
      render: (c) => (
        <span className={c.failed > 0 ? "font-medium text-danger" : ""}>
          {formatNumber(c.failed)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (c) => <CampaignStatusBadge status={c.status} />,
    },
    {
      id: "createdAt",
      header: "Created Date",
      render: (c) => (
        <span className="text-tertiary tabular-nums whitespace-nowrap">
          {c.createdAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (c) => {
        const busy = actionId === c.id;
        const canEdit = c.status === "Draft" || c.status === "Scheduled";
        const canDelete = c.status === "Draft" || c.status === "Cancelled";
        const canPause =
          c.status === "Queued" ||
          c.status === "Processing" ||
          c.status === "Running" ||
          c.status === "Scheduled";
        const canResume = c.status === "Paused";
        const canCancel =
          canPause || canResume || c.status === "Draft";

        return (
          <div
            className="flex items-center justify-end gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <Button variant="ghost" size="icon" asChild className="h-7 w-7">
              <Link
                href={`/dashboard/campaigns/${c.id}`}
                aria-label={`View ${c.name}`}
              >
                <Eye className="h-3.5 w-3.5" />
              </Link>
            </Button>
            {canEdit ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => {
                  const matched = dtoItems.find((d) => d.id === c.id) ?? null;
                  setEditingDto(matched);
                  setWizardOpen(true);
                }}
                aria-label={`Edit ${c.name}`}
                className="h-7 w-7"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {canPause ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => void pauseCampaign(c.id)}
                aria-label={`Pause ${c.name}`}
                className="h-7 w-7"
              >
                <Pause className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {canResume ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy || !readiness.canDispatch}
                onClick={() => void resumeCampaign(c.id)}
                aria-label={`Resume ${c.name}`}
                className="h-7 w-7 text-primary"
              >
                <Play className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              disabled={busy}
              onClick={() => void duplicateCampaign(c.id)}
              aria-label={`Duplicate ${c.name}`}
              className="h-7 w-7"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            {canCancel && !canDelete ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => setCancelTarget(c)}
                aria-label={`Cancel ${c.name}`}
                className="h-7 w-7 text-danger hover:text-danger"
              >
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={() => setDeleteTarget(c)}
                aria-label={`Delete ${c.name}`}
                className="h-7 w-7 text-danger hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Campaigns"
        description="Create, schedule, execute, and track asynchronous WhatsApp broadcast campaigns."
        badge={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  readiness.canDispatch ? "bg-success" : "bg-warning"
                )}
              />
              {readiness.canDispatch
                ? "BullMQ & Meta API Ready"
                : !readiness.metaConfigured
                  ? "Meta API Not Configured"
                  : "Redis Queue Required"}
            </span>
            {!readiness.metaConfigured ? (
              <Link
                href="/dashboard/channels/whatsapp"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Configure Meta API
              </Link>
            ) : null}
          </div>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-8 gap-1.5 text-xs"
            >
              <Link href="/dashboard/reports/campaigns">
                <BarChart3 className="h-3.5 w-3.5 text-tertiary" />
                <span>View Reports</span>
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingDto(null);
                setWizardOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Campaign</span>
            </Button>
          </>
        }
      />

      {/* 5 Overview KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          label="Total Campaigns"
          value={kpis.total}
          helperText="All workspace campaigns"
          icon={Megaphone}
        />
        <StatsCard
          label="Active Campaigns"
          value={kpis.active}
          helperText="Queued, processing, or paused"
          icon={Play}
        />
        <StatsCard
          label="Scheduled Campaigns"
          value={kpis.scheduled}
          helperText="Awaiting scheduled window"
          icon={CalendarClock}
          tone="warning"
        />
        <StatsCard
          label="Completed Campaigns"
          value={kpis.completed}
          helperText="Finished dispatches"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Failed Campaigns"
          value={kpis.failed}
          helperText="Blocked or errored runs"
          icon={AlertTriangle}
          tone={kpis.failed > 0 ? "danger" : "default"}
        />
      </div>

      {/* Campaigns Table */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search campaign or audience..."
                ariaLabel="Search campaigns"
                className="w-full sm:w-60"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={(v) =>
                  setStatusFilter(v as "ALL" | CampaignStatusCode)
                }
                options={[
                  { value: "ALL", label: "All Statuses" },
                  { value: "DRAFT", label: "Draft" },
                  { value: "SCHEDULED", label: "Scheduled" },
                  { value: "QUEUED", label: "Queued" },
                  { value: "PROCESSING", label: "Processing" },
                  { value: "PAUSED", label: "Paused" },
                  { value: "COMPLETED", label: "Completed" },
                  { value: "FAILED", label: "Failed" },
                  { value: "CANCELLED", label: "Cancelled" },
                ]}
              />
              <FilterDropdown
                label="Type"
                value={categoryFilter}
                onChange={(v) =>
                  setCategoryFilter(v as "ALL" | CampaignCategoryCode)
                }
                options={[
                  { value: "ALL", label: "All Types" },
                  { value: "PROMOTIONAL", label: "Promotional" },
                  { value: "UTILITY", label: "Utility" },
                  { value: "ONBOARDING", label: "Onboarding" },
                  { value: "RETENTION", label: "Retention" },
                ]}
              />
              <FilterDropdown
                label="Sort"
                value={sortBy}
                onChange={(v) =>
                  setSortBy(
                    v as "createdAt" | "name" | "scheduledAt" | "status"
                  )
                }
                options={[
                  { value: "createdAt", label: "Newest Created" },
                  { value: "name", label: "Campaign Name" },
                  { value: "scheduledAt", label: "Scheduled Date" },
                  { value: "status", label: "Status" },
                ]}
              />
            </>
          }
        />

        <DataTable
          rows={items}
          columns={columns}
          getRowId={(c) => c.id}
          onRowClick={(c) => router.push(`/dashboard/campaigns/${c.id}`)}
          ariaLabel="WhatsApp campaigns table"
          emptyState={
            <EmptyState
              icon={Megaphone}
              title={loading ? "Loading campaigns..." : "No campaigns found"}
              description={
                loading
                  ? "Fetching workspace campaigns..."
                  : "Adjust your filters or launch the WhatsApp campaign wizard."
              }
              badgeText={loading ? "Loading" : "Empty"}
            />
          }
        />

        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={totalCount}
          onPageChange={setPage}
        />
      </Card>

      {/* Campaign Creation / Edit Draft Wizard */}
      <CampaignWizardModal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        editingCampaign={editingDto}
        initialGroupId={initialGroupId}
        readiness={readiness}
        saving={saving}
        onSaveCampaign={saveCampaign}
      />

      {/* Delete Draft Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? "campaign"}"?`}
        description="Permanently deletes this draft campaign and its variable mappings."
        confirmLabel="Delete Draft"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          void deleteCampaign(id);
        }}
      />

      {/* Cancel Active Confirmation */}
      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        title={`Cancel "${cancelTarget?.name ?? "campaign"}"?`}
        description="Stops remaining queued dispatches and marks unsent recipients as Skipped."
        confirmLabel="Cancel Campaign"
        destructive
        onConfirm={() => {
          if (!cancelTarget) return;
          const id = cancelTarget.id;
          setCancelTarget(null);
          void cancelCampaign(id);
        }}
      />
    </div>
  );
}
