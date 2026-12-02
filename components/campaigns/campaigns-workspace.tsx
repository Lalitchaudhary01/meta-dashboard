"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
  Megaphone,
  PlayCircle,
  Plus,
} from "lucide-react";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignWizardModal } from "@/components/campaigns/campaign-wizard-modal";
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
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { formatNumber } from "@/lib/utils";
import type { Campaign, CampaignCategory, CampaignStatus } from "@/types/crm";

const PAGE_SIZE = 8;

export function CampaignsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialGroupId = searchParams.get("groupId");
  const { contacts, groups, campaigns } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CampaignStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | CampaignCategory>(
    "all"
  );
  const [page, setPage] = useState(1);
  const [wizardOpen, setWizardOpen] = useState(Boolean(initialGroupId));

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (categoryFilter !== "all" && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.audienceLabel.toLowerCase().includes(q)
      );
    });
  }, [campaigns, search, statusFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCampaigns = filteredCampaigns.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const kpis = useMemo(
    () => ({
      total: campaigns.length,
      completed: campaigns.filter((c) => c.status === "Completed").length,
      running: campaigns.filter(
        (c) => c.status === "Running" || c.status === "Queued"
      ).length,
      scheduled: campaigns.filter((c) => c.status === "Scheduled").length,
    }),
    [campaigns]
  );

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
      header: "Recipients",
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
      render: (c) => (
        <div
          className="flex items-center justify-end"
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
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Campaigns"
        description="Create, manage and analyze your WhatsApp messaging campaigns."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Execution
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild className="h-8 gap-1.5 text-xs">
              <Link href="/dashboard/reports/campaigns">
                <BarChart3 className="h-3.5 w-3.5 text-tertiary" />
                <span>View Reports</span>
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={() => setWizardOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Campaign</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Campaigns"
          value={kpis.total}
          helperText="All workspace campaigns"
          icon={Megaphone}
        />
        <StatsCard
          label="Completed Campaigns"
          value={kpis.completed}
          helperText="Finished dispatches"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Running Campaigns"
          value={kpis.running}
          helperText="Active or queued batches"
          icon={PlayCircle}
        />
        <StatsCard
          label="Scheduled Campaigns"
          value={kpis.scheduled}
          helperText="Awaiting scheduled window"
          icon={CalendarClock}
          tone="warning"
        />
      </div>

      {/* Campaigns Table */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search campaign or audience..."
                ariaLabel="Search campaigns"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v as "all" | CampaignStatus);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "Draft", label: "Draft" },
                  { value: "Scheduled", label: "Scheduled" },
                  { value: "Queued", label: "Queued" },
                  { value: "Running", label: "Running" },
                  { value: "Completed", label: "Completed" },
                  { value: "Partially Failed", label: "Partially Failed" },
                  { value: "Failed", label: "Failed" },
                  { value: "Cancelled", label: "Cancelled" },
                ]}
              />
              <FilterDropdown
                label="Type"
                value={categoryFilter}
                onChange={(v) => {
                  setCategoryFilter(v as "all" | CampaignCategory);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Types" },
                  { value: "Promotional", label: "Promotional" },
                  { value: "Utility", label: "Utility" },
                  { value: "Onboarding", label: "Onboarding" },
                  { value: "Retention", label: "Retention" },
                ]}
              />
            </>
          }
        />

        <DataTable
          rows={pagedCampaigns}
          columns={columns}
          getRowId={(c) => c.id}
          onRowClick={(c) => router.push(`/dashboard/campaigns/${c.id}`)}
          ariaLabel="WhatsApp campaigns table"
          emptyState={
            <EmptyState
              icon={Megaphone}
              title="No campaigns found"
              description="Adjust your filters or launch a new WhatsApp campaign wizard."
              badgeText="Empty"
            />
          }
        />

        <Pagination
          page={safePage}
          pageSize={PAGE_SIZE}
          totalItems={filteredCampaigns.length}
          onPageChange={setPage}
        />
      </Card>

      {/* Campaign Creation Wizard */}
      <CampaignWizardModal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        contacts={contacts}
        groups={groups}
        initialGroupId={initialGroupId}
        onCreateCampaign={(payload) => {
          const created = crmActions.createCampaign(payload);
          toast({
            title:
              created.status === "Scheduled"
                ? "Demo campaign scheduled"
                : "Demo campaign created",
            description: `"${created.name}" (${created.eligibleCount} eligible recipients).`,
            tone: "success",
          });
        }}
      />
    </div>
  );
}

