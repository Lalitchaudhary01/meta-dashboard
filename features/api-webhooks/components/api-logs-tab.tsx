"use client";

import { useMemo, useState } from "react";
import { RefreshCw, RotateCcw, ServerCrash } from "lucide-react";

import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { SearchInput } from "@/components/shared/search-input";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ApiRequestLogDTO } from "../types/developers.types";

interface ApiLogsTabProps {
  apiLogs: readonly ApiRequestLogDTO[];
  loading?: boolean;
  onRefresh: () => void;
}

export function ApiLogsTab({ apiLogs, loading, onRefresh }: ApiLogsTabProps) {
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeLogId, setActiveLogId] = useState<string | null>(null);

  const activeLog = useMemo(
    () => apiLogs.find((item) => item.id === activeLogId) ?? null,
    [apiLogs, activeLogId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apiLogs.filter((log) => {
      if (methodFilter !== "all" && log.method !== methodFilter) return false;
      if (
        statusFilter === "success" &&
        (log.statusCode < 200 || log.statusCode >= 400)
      ) {
        return false;
      }
      if (statusFilter === "error" && log.statusCode < 400) return false;
      if (!q) return true;
      return (
        log.requestId.toLowerCase().includes(q) ||
        log.endpoint.toLowerCase().includes(q) ||
        String(log.statusCode).includes(q)
      );
    });
  }, [apiLogs, search, methodFilter, statusFilter]);

  const hasFilters =
    Boolean(search.trim()) || methodFilter !== "all" || statusFilter !== "all";

  const columns: DataTableColumn<ApiRequestLogDTO>[] = [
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
        <Badge variant="outline" className="font-mono text-[10px]">
          {row.method}
        </Badge>
      ),
    },
    {
      id: "endpoint",
      header: "Endpoint",
      render: (row) => (
        <span className="font-mono text-xs text-foreground">{row.endpoint}</span>
      ),
    },
    {
      id: "statusCode",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={`HTTP ${row.statusCode}`}
          tone={
            row.statusCode >= 200 && row.statusCode < 300
              ? "success"
              : row.statusCode >= 500
                ? "danger"
                : "warning"
          }
          withDot
        />
      ),
    },
    {
      id: "durationMs",
      header: "Latency",
      align: "right",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => (
        <span className="tabular-nums text-xs">{row.durationMs}ms</span>
      ),
    },
    {
      id: "createdAt",
      header: "Timestamp",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell text-muted-foreground",
      render: (row) => (
        <span className="text-xs">
          {row.createdAt.replace("T", " ").slice(0, 19)}
        </span>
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
              placeholder="Search request ID, endpoint, HTTP status..."
              className="w-full sm:w-72"
            />
            <FilterDropdown
              label="Method"
              value={methodFilter}
              onChange={setMethodFilter}
              options={[
                { value: "all", label: "All methods" },
                { value: "GET", label: "GET" },
                { value: "POST", label: "POST" },
                { value: "PATCH", label: "PATCH" },
                { value: "DELETE", label: "DELETE" },
              ]}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All responses" },
                { value: "success", label: "2xx Success" },
                { value: "error", label: "4xx / 5xx Errors" },
              ]}
            />
          </>
        }
        right={
          <div className="flex items-center gap-2">
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setMethodFilter("all");
                  setStatusFilter("all");
                }}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={onRefresh}
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        }
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={ServerCrash}
          title={apiLogs.length === 0 ? "No API request logs yet" : "No matching logs"}
          description={
            apiLogs.length === 0
              ? "Call any /api/v1 endpoint using an active Bearer API key to inspect request traces here."
              : "Adjust method, status, or search filters to view recorded API gateway traffic."
          }
        />
      ) : (
        <DataTable<ApiRequestLogDTO>
          rows={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(r) => setActiveLogId(r.id)}
          ariaLabel="API request logs table"
        />
      )}

      <SideDrawer
        open={Boolean(activeLog)}
        onOpenChange={(open) => {
          if (!open) setActiveLogId(null);
        }}
        title={activeLog ? activeLog.requestId : "Request Log"}
        subtitle={activeLog ? `${activeLog.method} ${activeLog.endpoint}` : undefined}
      >
        {activeLog ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Status Code</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  HTTP {activeLog.statusCode}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Duration</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {activeLog.durationMs}ms
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] text-muted-foreground">Timestamp</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {activeLog.createdAt}
                </p>
              </div>
            </div>

            {activeLog.errorDetails ? (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                <p className="font-medium text-danger">Error Details</p>
                <p className="mt-1 font-mono text-[11px] text-foreground">
                  {activeLog.errorDetails}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-card p-3 text-muted-foreground">
                Request completed without gateway errors.
              </div>
            )}
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
