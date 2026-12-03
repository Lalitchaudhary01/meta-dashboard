"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";

import { ActivityDetailsDrawer } from "./activity-details-drawer";
import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import { buildAuditLogsCsv } from "../services/activity.service";
import { triggerCsvDownload } from "@/lib/utils";
import type { ActivityCategory, AuditLogEntry } from "@/types/admin";
import type { AnalyticsRangeSelection } from "@/types/modules";

const PAGE_SIZE = 10;
const REFERENCE_TODAY = "2026-12-02";

const CATEGORIES: readonly ActivityCategory[] = [
  "Authentication",
  "Contacts",
  "Campaigns",
  "Templates",
  "Conversations",
  "Team Management",
  "Permissions",
  "Integrations",
  "API",
  "Settings",
];

function subtractDaysIso(baseIso: string, days: number): string {
  const date = new Date(`${baseIso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function matchesDateRange(
  dateIso: string,
  range: AnalyticsRangeSelection
): boolean {
  switch (range.preset) {
    case "today":
      return dateIso === REFERENCE_TODAY;
    case "yesterday":
      return dateIso === subtractDaysIso(REFERENCE_TODAY, 1);
    case "this_month":
      return dateIso >= `${REFERENCE_TODAY.slice(0, 7)}-01`;
    case "last_month":
      return dateIso >= subtractDaysIso(REFERENCE_TODAY, 60);
    case "last_7_days":
      return dateIso >= subtractDaysIso(REFERENCE_TODAY, 6);
    case "last_30_days":
      return dateIso >= subtractDaysIso(REFERENCE_TODAY, 29);
    case "last_90_days":
      return dateIso >= subtractDaysIso(REFERENCE_TODAY, 89);
    case "custom": {
      if (range.custom?.from && dateIso < range.custom.from) return false;
      if (range.custom?.to && dateIso > range.custom.to) return false;
      return true;
    }
  }
}

function getAuditTone(
  status: AuditLogEntry["status"]
): "success" | "warning" | "danger" {
  switch (status) {
    case "Success":
      return "success";
    case "Warning":
      return "warning";
    case "Failed":
      return "danger";
  }
}

export function ActivityWorkspace() {
  const { auditLogs } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [securityOnly, setSecurityOnly] = useState(false);
  const [dateRange, setDateRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [sortKey, setSortKey] = useState("timestamp");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);

  const activeEntry = useMemo(
    () => auditLogs.find((item) => item.id === activeEntryId) ?? null,
    [auditLogs, activeEntryId]
  );

  const kpis = useMemo(() => {
    const securityCount = auditLogs.filter((l) => l.isSecurityEvent).length;
    const todayCount = auditLogs.filter(
      (l) => l.dateIso === REFERENCE_TODAY
    ).length;
    const issuesCount = auditLogs.filter(
      (l) => l.status === "Warning" || l.status === "Failed"
    ).length;
    return {
      total: auditLogs.length,
      securityCount,
      todayCount,
      issuesCount,
    };
  }, [auditLogs]);

  const userOptions = useMemo(() => {
    const users = Array.from(new Set(auditLogs.map((l) => l.user))).sort();
    return [
      { label: "All users", value: "all" },
      ...users.map((u) => ({ label: u, value: u })),
    ];
  }, [auditLogs]);

  const moduleOptions = useMemo(() => {
    const modules = Array.from(new Set(auditLogs.map((l) => l.module))).sort();
    return [
      { label: "All modules", value: "all" },
      ...modules.map((m) => ({ label: m, value: m })),
    ];
  }, [auditLogs]);

  const categoryOptions = [
    { label: "All categories", value: "all" },
    ...CATEGORIES.map((c) => ({ label: c, value: c })),
  ];

  const actionOptions = [
    { label: "All actions", value: "all" },
    { label: "Created", value: "Created" },
    { label: "Updated", value: "Updated" },
    { label: "Deleted", value: "Deleted" },
    { label: "Sent", value: "Sent" },
    { label: "Logged In", value: "Logged In" },
    { label: "Failed", value: "Failed" },
  ];

  const statusOptions = [
    { label: "All statuses", value: "all" },
    { label: "Success", value: "Success" },
    { label: "Warning", value: "Warning" },
    { label: "Failed", value: "Failed" },
  ];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = auditLogs.filter((entry) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) {
        return false;
      }
      if (userFilter !== "all" && entry.user !== userFilter) return false;
      if (moduleFilter !== "all" && entry.module !== moduleFilter) return false;
      if (actionFilter !== "all" && entry.action !== actionFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (securityOnly && !entry.isSecurityEvent) return false;
      if (!matchesDateRange(entry.dateIso, dateRange)) return false;

      if (!q) return true;
      return (
        entry.activity.toLowerCase().includes(q) ||
        entry.user.toLowerCase().includes(q) ||
        entry.module.toLowerCase().includes(q) ||
        entry.affectedResource.toLowerCase().includes(q) ||
        entry.demoIpAddress.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const factor = sortDir === "asc" ? 1 : -1;
      switch (sortKey) {
        case "user":
          return a.user.localeCompare(b.user) * factor;
        case "module":
          return a.module.localeCompare(b.module) * factor;
        case "action":
          return a.action.localeCompare(b.action) * factor;
        case "status":
          return a.status.localeCompare(b.status) * factor;
        default:
          return a.timestamp.localeCompare(b.timestamp) * factor;
      }
    });
  }, [
    auditLogs,
    search,
    categoryFilter,
    userFilter,
    moduleFilter,
    actionFilter,
    statusFilter,
    securityOnly,
    dateRange,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const hasFilters =
    Boolean(search.trim()) ||
    categoryFilter !== "all" ||
    userFilter !== "all" ||
    moduleFilter !== "all" ||
    actionFilter !== "all" ||
    statusFilter !== "all" ||
    securityOnly ||
    dateRange.preset !== "last_30_days";

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setUserFilter("all");
    setModuleFilter("all");
    setActionFilter("all");
    setStatusFilter("all");
    setSecurityOnly(false);
    setDateRange({ preset: "last_30_days" });
    setPage(1);
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const handleExport = () => {
    const csv = buildAuditLogsCsv(filtered);
    triggerCsvDownload("connectflow-activity-logs.csv", csv);
    toast({
      title: "Audit logs exported",
      description: `Exported ${filtered.length} immutable audit log event(s).`,
      tone: "success",
    });
  };

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      id: "activity",
      header: "Activity",
      render: (row) => (
        <div className="max-w-md space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-foreground">
              {row.activity}
            </span>
            {row.isSecurityEvent ? (
              <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                Security
              </Badge>
            ) : null}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {row.category} • {row.affectedResource}
          </p>
        </div>
      ),
    },
    {
      id: "user",
      header: "User",
      sortable: true,
      render: (row) => (
        <span className="text-xs font-medium text-foreground">{row.user}</span>
      ),
    },
    {
      id: "module",
      header: "Module",
      sortable: true,
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell",
      render: (row) => (
        <span className="text-xs text-muted-foreground">{row.module}</span>
      ),
    },
    {
      id: "action",
      header: "Action",
      sortable: true,
      render: (row) => (
        <Badge variant="outline" className="text-[11px]">
          {row.action}
        </Badge>
      ),
    },
    {
      id: "timestamp",
      header: "Timestamp",
      sortable: true,
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {row.timestamp}
        </span>
      ),
    },
    {
      id: "demoIpAddress",
      header: "IP Address",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell",
      render: (row) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.demoIpAddress}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={getAuditTone(row.status)}
          withDot
        />
      ),
    },
    {
      id: "details",
      header: "Details",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={(e) => {
            e.stopPropagation();
            setActiveEntryId(row.id);
          }}
        >
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Logs"
        description="Track workspace activity, team actions and system events across all modules."
        actions={<ExportButton label="Export CSV" onExport={handleExport} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Total Events"
          value={kpis.total}
          helperText="Append-only workspace trail"
          icon={Activity}
        />
        <StatsCard
          label="Security Events"
          value={kpis.securityCount}
          helperText="RBAC, auth & API credential changes"
          icon={ShieldAlert}
          tone="warning"
        />
        <StatsCard
          label="Today's Events"
          value={kpis.todayCount}
          helperText={`Recorded on ${REFERENCE_TODAY}`}
          icon={CalendarClock}
          tone="success"
        />
        <StatsCard
          label="Warnings & Failures"
          value={kpis.issuesCount}
          helperText="Events requiring review"
          icon={AlertOctagon}
          tone="danger"
        />
      </div>

      <DataTableToolbar
        left={
          <>
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search activity, user, resource..."
              ariaLabel="Search activity logs"
              className="w-full sm:w-64"
            />
            <FilterDropdown
              label="Category"
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              options={categoryOptions}
            />
            <FilterDropdown
              label="User"
              value={userFilter}
              onChange={(val) => {
                setUserFilter(val);
                setPage(1);
              }}
              options={userOptions}
            />
            <FilterDropdown
              label="Module"
              value={moduleFilter}
              onChange={(val) => {
                setModuleFilter(val);
                setPage(1);
              }}
              options={moduleOptions}
            />
            <FilterDropdown
              label="Action"
              value={actionFilter}
              onChange={(val) => {
                setActionFilter(val);
                setPage(1);
              }}
              options={actionOptions}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={statusOptions}
            />
          </>
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={securityOnly ? "default" : "outline"}
              size="sm"
              className={cn(!securityOnly && "text-muted-foreground")}
              onClick={() => {
                setSecurityOnly((prev) => !prev);
                setPage(1);
              }}
            >
              <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
              Security Events
            </Button>
            <AnalyticsRangePicker
              value={dateRange}
              onChange={(next) => {
                setDateRange(next);
                setPage(1);
              }}
            />
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}
          </div>
        }
      />

      <DataTable
        rows={paginatedRows}
        columns={columns}
        getRowId={(row) => row.id}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(row) => setActiveEntryId(row.id)}
        ariaLabel="Workspace activity logs table"
        emptyState={
          <EmptyState
            icon={Activity}
            title="No audit events match your filters"
            description="Adjust the date range, category, user, or search keywords to view workspace events."
            action={
              hasFilters ? (
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        }
      />

      <Pagination
        page={safePage}
        pageSize={PAGE_SIZE}
        totalItems={filtered.length}
        onPageChange={setPage}
      />

      <ActivityDetailsDrawer
        entry={activeEntry}
        open={Boolean(activeEntry)}
        onOpenChange={(open) => {
          if (!open) setActiveEntryId(null);
        }}
      />
    </div>
  );
}
