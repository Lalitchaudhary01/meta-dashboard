"use client";

import { useMemo, useState } from "react";
import { FileBarChart2, RotateCcw } from "lucide-react";

import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import { triggerCsvDownload } from "@/lib/utils";
import { buildUsageHistoryCsv } from "../services/billing.service";
import type { AnalyticsRangeSelection } from "@/types/modules";
import type { BillingUsageHistoryEntry } from "@/types/settings";

interface UsageHistoryProps {
  rows: readonly BillingUsageHistoryEntry[];
}

const PAGE_SIZE = 5;
const REFERENCE_TODAY = "2026-12-02";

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

export function UsageHistory({ rows }: UsageHistoryProps) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (categoryFilter !== "all" && row.category !== categoryFilter) {
        return false;
      }
      if (!matchesDateRange(row.dateIso, range)) return false;
      if (!q) return true;
      return (
        row.date.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q)
      );
    });
  }, [rows, search, categoryFilter, range]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const hasFilters =
    Boolean(search.trim()) ||
    categoryFilter !== "all" ||
    range.preset !== "last_30_days";

  const columns: DataTableColumn<BillingUsageHistoryEntry>[] = [
    {
      id: "date",
      header: "Date",
      render: (row) => (
        <span className="font-medium text-foreground">{row.date}</span>
      ),
    },
    {
      id: "category",
      header: "Message Category",
      render: (row) => (
        <Badge variant="outline" className="text-[11px]">
          {row.category}
        </Badge>
      ),
    },
    {
      id: "messagesSent",
      header: "Messages Sent",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-foreground">
          {formatNumber(row.messagesSent)}
        </span>
      ),
    },
    {
      id: "delivered",
      header: "Delivered",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-muted-foreground">
          {formatNumber(row.delivered)}
        </span>
      ),
    },
    {
      id: "estimatedCostUsd",
      header: "Estimated Cost",
      align: "right",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          ${row.estimatedCostUsd.toFixed(2)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={
            row.status === "Near Alert Threshold"
              ? "warning"
              : row.status === "Demo Estimate"
                ? "info"
                : "neutral"
          }
          withDot
        />
      ),
    },
  ];

  const handleExport = () => {
    const csv = buildUsageHistoryCsv(filtered);
    triggerCsvDownload("connectflow-demo-usage-history.csv", csv);
    toast({
      title: "Usage history exported",
      description: `Downloaded ${filtered.length} demo estimate record(s).`,
      tone: "success",
    });
  };

  return (
    <SettingsSectionCard
      title="Usage History"
      description="Daily demo messaging consumption and illustrative cost estimates."
      headerRight={<ExportButton label="Export CSV" onExport={handleExport} />}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search date or category..."
              ariaLabel="Search usage history"
              className="w-full sm:w-56"
            />
            <FilterDropdown
              label="Category"
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              options={[
                { label: "All categories", value: "all" },
                { label: "Marketing", value: "Marketing" },
                { label: "Utility", value: "Utility" },
                { label: "Authentication", value: "Authentication" },
                { label: "Service", value: "Service" },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AnalyticsRangePicker
              value={range}
              onChange={(next) => {
                setRange(next);
                setPage(1);
              }}
            />
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                  setRange({ preset: "last_30_days" });
                  setPage(1);
                }}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        <DataTable
          rows={paginated}
          columns={columns}
          getRowId={(row) => row.id}
          ariaLabel="Demo usage history table"
          emptyState={
            <EmptyState
              icon={FileBarChart2}
              title="No usage records match filters"
              description="Adjust your category or date range selection."
            />
          }
        />

        <Pagination
          page={safePage}
          pageSize={PAGE_SIZE}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </div>
    </SettingsSectionCard>
  );
}

