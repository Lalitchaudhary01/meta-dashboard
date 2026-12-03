"use client";

import { useMemo, useState } from "react";
import { History, RotateCcw, Shield } from "lucide-react";

import { AnalyticsRangePicker } from "@/components/shared/analytics-range-picker";
import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { SearchInput } from "@/components/shared/search-input";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/providers/toast-provider";
import { triggerCsvDownload } from "@/lib/utils";
import { buildLoginHistoryCsv } from "../services/security.service";
import type { AnalyticsRangeSelection } from "@/types/modules";
import type {
  LoginHistoryRecord,
  LoginHistoryStatus,
  SecurityActivityItem,
} from "@/types/settings";

interface LoginHistoryProps {
  loginHistory: readonly LoginHistoryRecord[];
  securityActivity: readonly SecurityActivityItem[];
}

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

function loginStatusTone(
  status: LoginHistoryStatus
): "success" | "warning" | "danger" {
  switch (status) {
    case "Successful":
      return "success";
    case "Failed":
      return "warning";
    case "Blocked":
      return "danger";
  }
}

export function LoginHistory({
  loginHistory,
  securityActivity,
}: LoginHistoryProps) {
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [range, setRange] = useState<AnalyticsRangeSelection>({
    preset: "last_30_days",
  });

  const [activityCategory, setActivityCategory] = useState("all");

  const deviceOptions = useMemo(() => {
    const devices = Array.from(new Set(loginHistory.map((l) => l.device)));
    return [
      { label: "All devices", value: "all" },
      ...devices.map((d) => ({ label: d, value: d })),
    ];
  }, [loginHistory]);

  const filteredLogins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loginHistory.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (deviceFilter !== "all" && item.device !== deviceFilter) return false;
      if (!matchesDateRange(item.dateIso, range)) return false;
      if (!q) return true;
      return (
        item.device.toLowerCase().includes(q) ||
        item.ipAddress.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [loginHistory, search, statusFilter, deviceFilter, range]);

  const filteredActivity = useMemo(() => {
    if (activityCategory === "all") return securityActivity;
    return securityActivity.filter((a) => a.category === activityCategory);
  }, [securityActivity, activityCategory]);

  const hasLoginFilters =
    Boolean(search.trim()) ||
    statusFilter !== "all" ||
    deviceFilter !== "all" ||
    range.preset !== "last_30_days";

  const columns: DataTableColumn<LoginHistoryRecord>[] = [
    {
      id: "timestamp",
      header: "Date & Time",
      render: (row) => (
        <span className="font-mono text-[11px] tabular-nums text-foreground">
          {row.timestamp}
        </span>
      ),
    },
    {
      id: "device",
      header: "Device",
      render: (row) => (
        <span className="text-xs font-medium text-foreground">
          {row.device}
        </span>
      ),
    },
    {
      id: "ipAddress",
      header: "IP Address",
      render: (row) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.ipAddress}
        </span>
      ),
    },
    {
      id: "location",
      header: "Location",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.location}</span>,
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={loginStatusTone(row.status)}
          withDot
        />
      ),
    },
  ];

  const handleExport = () => {
    const csv = buildLoginHistoryCsv(filteredLogins);
    triggerCsvDownload("connectflow-login-history-demo.csv", csv);
    toast({
      title: "Login history exported",
      description: `Downloaded ${filteredLogins.length} sample login event(s).`,
      tone: "success",
    });
  };

  return (
    <div className="space-y-6">
      {/* D. Login History */}
      <SettingsSectionCard
        title="Login History (Demo)"
        description="Sign-in attempts across browsers and API clients in this workspace preview."
        headerRight={
          <ExportButton label="Export History" onExport={handleExport} />
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search device, IP, location..."
                ariaLabel="Search login history"
                className="w-full sm:w-56"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { label: "All statuses", value: "all" },
                  { label: "Successful", value: "Successful" },
                  { label: "Failed", value: "Failed" },
                  { label: "Blocked", value: "Blocked" },
                ]}
              />
              <FilterDropdown
                label="Device"
                value={deviceFilter}
                onChange={setDeviceFilter}
                options={deviceOptions}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AnalyticsRangePicker value={range} onChange={setRange} />
              {hasLoginFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                    setDeviceFilter("all");
                    setRange({ preset: "last_30_days" });
                  }}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset
                </Button>
              ) : null}
            </div>
          </div>

          <DataTable
            rows={filteredLogins}
            columns={columns}
            getRowId={(row) => row.id}
            ariaLabel="Login history table"
            emptyState={
              <EmptyState
                icon={History}
                title="No login events match filters"
                description="Try expanding the date range or clearing device/status filters."
              />
            }
          />
        </div>
      </SettingsSectionCard>

      {/* G. Security Activity */}
      <SettingsSectionCard
        title="Security Activity"
        description="Recent password changes, session revocations, permission edits, and alerts."
        headerRight={
          <FilterDropdown
            label="Category"
            value={activityCategory}
            onChange={setActivityCategory}
            options={[
              { label: "All categories", value: "all" },
              { label: "Password", value: "Password" },
              { label: "Login", value: "Login" },
              { label: "Session", value: "Session" },
              { label: "Permissions", value: "Permissions" },
              { label: "API Credential", value: "API Credential" },
              { label: "Security Alert", value: "Security Alert" },
            ]}
          />
        }
      >
        {filteredActivity.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="No security activity for this filter"
            description="Select another security event category above."
          />
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {filteredActivity.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {item.title}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {item.category}
                    </Badge>
                    <StatusBadge
                      label={item.status}
                      tone={
                        item.status === "Success"
                          ? "success"
                          : item.status === "Warning"
                            ? "warning"
                            : "info"
                      }
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.details}
                  </p>
                </div>
                <div className="shrink-0 text-right text-[11px] text-muted-foreground">
                  <p className="font-medium text-foreground">{item.actor}</p>
                  <p>{item.timestamp}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SettingsSectionCard>
    </div>
  );
}

