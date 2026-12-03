"use client";

import { useMemo, useState } from "react";
import { RotateCcw, ServerCrash } from "lucide-react";

import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { SearchInput } from "@/components/shared/search-input";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ApiRequestLog } from "@/types/admin";
import type { AnalyticsRangeSelection } from "@/types/modules";

interface ApiLogsTabProps {
  apiLogs: readonly ApiRequestLog[];
}

const REFERENCE_TODAY = "2026-12-02";

function subtractDaysIso(baseIso: string, days: number): string {
  const date = new Date(`${baseIso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function matchesRange(dateIso: string, range: AnalyticsRangeSelection): boolean {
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

export function ApiLogsTab({ apiLogs }: ApiLogsTabProps) {
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [activeLogId, setActiveLogId] = useState<string | null>(null);

  const activeLog = useMemo(
    () => apiLogs.find((item) => item.id === activeLogId) ?? null,
    [apiLogs, activeLogId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apiLogs.filter((log) => {
      if (methodFilter !== "all" && log.method !== methodFilter) return false;
      if (statusFilter === "success" && (log.status < 200 || log.status >= 300)) {
        return false;
      }
      if (statusFilter === "error" && log.status < 400) return false;
      if (!matchesRange(log.dateIso, range)) return false;
      if (!q) return true;
      return (
        log.requestId.toLowerCase().includes(q) ||
        log.endpoint.toLowerCase().includes(q) ||
        String(log.status).includes(q)
      );
    });
  }, [apiLogs, search, methodFilter, statusFilter, range]);

  const hasFilters =
    Boolean(search.trim()) ||
    methodFilter !== "all" ||
    statusFilter !== "all" ||
    range.preset !== "last_30_days";

  const columns: DataTableColumn<ApiRequestLog>[] = [
    {
      id: "requestId",
      header: "Request ID",
      render: (row) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {row.requestId}
        </span>
      ),
    },
    {
      id: "method",
      header: "Method",
      render: (row) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.method}
        </Badge>
      ),
    },
    {
      id: "endpoint",
      header: "Endpoint",
      render: (row) => (
        <span className="font-mono text-xs text-foreground">
          {row.endpoint}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={`HTTP ${row.status}`}
          tone={row.status >= 200 && row.status < 300 ? "success" : "danger"}
          withDot
        />
      ),
    },
    {
      id: "durationMs",
      header: "Duration",
      align: "right",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell",
      render: (row) => (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {row.durationMs} ms
        </span>
      ),
    },
    {
      id: "timestamp",
      header: "Timestamp",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {row.timestamp}
        </span>
      ),
    },
    {
      id: "inspect",
      header: "Error / Details",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={(e) => {
            e.stopPropagation();
            setActiveLogId(row.id);
          }}
        >
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DataTableToolbar
        left={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search request ID or endpoint..."
              ariaLabel="Search API logs"
              className="w-full sm:w-64"
            />
            <FilterDropdown
              label="Method"
              value={methodFilter}
              onChange={setMethodFilter}
              options={[
                { label: "All methods", value: "all" },
                { label: "GET", value: "GET" },
                { label: "POST", value: "POST" },
                { label: "PATCH", value: "PATCH" },
                { label: "DELETE", value: "DELETE" },
              ]}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: "All statuses", value: "all" },
                { label: "2xx Success", value: "success" },
                { label: "4xx / 5xx Error", value: "error" },
              ]}
            />
          </>
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            <AnalyticsRangePicker value={range} onChange={setRange} />
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setMethodFilter("all");
                  setStatusFilter("all");
                  setRange({ preset: "last_30_days" });
                }}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}
          </div>
        }
      />

      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={(row) => setActiveLogId(row.id)}
        ariaLabel="API request logs table"
        emptyState={
          <EmptyState
            icon={ServerCrash}
            title="No API request logs match filters"
            description="Try adjusting the method, HTTP status, or date range."
          />
        }
      />

      <SideDrawer
        open={Boolean(activeLog)}
        onOpenChange={(open) => {
          if (!open) setActiveLogId(null);
        }}
        title={activeLog?.requestId ?? "API Request Trace"}
        subtitle={
          activeLog ? `${activeLog.method} ${activeLog.endpoint}` : undefined
        }
        widthClass="w-full max-w-md"
      >
        {activeLog ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <StatusBadge
                label={`HTTP ${activeLog.status}`}
                tone={
                  activeLog.status >= 200 && activeLog.status < 300
                    ? "success"
                    : "danger"
                }
                withDot
              />
              <Badge variant="outline" className="font-mono text-[11px]">
                {activeLog.durationMs} ms
              </Badge>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Method</span>
                <span className="font-mono font-medium text-foreground">
                  {activeLog.method}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Endpoint</span>
                <span className="font-mono font-medium text-foreground">
                  {activeLog.endpoint}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Timestamp</span>
                <span className="font-mono text-foreground">
                  {activeLog.timestamp}
                </span>
              </div>
            </div>

            {activeLog.errorDetails ? (
              <div className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                <p className="font-semibold">Simulated Error Details</p>
                <p className="mt-1 font-mono text-[11px]">
                  {activeLog.errorDetails}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-muted/30 p-3 font-mono text-[11px] text-muted-foreground">
                {`{\n  "ok": true,\n  "requestId": "${activeLog.requestId}",\n  "mode": "demo_simulation"\n}`}
              </div>
            )}
          </div>
        ) : (
          <div />
        )}
      </SideDrawer>
    </div>
  );
}
