"use client";

import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { DateRangePicker } from "@/components/shared/date-range-picker";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DateRangeSelection } from "@/types/dashboard";

interface OverviewHeaderProps {
  dateRange: DateRangeSelection;
  onDateRangeChange: (next: DateRangeSelection) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function OverviewHeader({
  dateRange,
  onDateRangeChange,
  onRefresh,
  isRefreshing,
}: OverviewHeaderProps) {
  const [exportNotice, setExportNotice] = useState(false);

  function handleExportPreview() {
    setExportNotice(true);
    window.setTimeout(() => setExportNotice(false), 2400);
  }

  return (
    <PageHeader
      title="Overview"
      description="Monitor your messaging activity and business communication performance."
      badge={
        <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          Demo Data
        </span>
      }
      actions={
        <>
          <DateRangePicker value={dateRange} onChange={onDateRangeChange} />

          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="h-8 gap-1.5 px-2.5 text-xs font-medium"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5 text-tertiary",
                isRefreshing && "animate-spin text-primary"
              )}
              strokeWidth={1.75}
            />
            <span>Refresh</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPreview}
            className="h-8 gap-1.5 px-2.5 text-xs font-medium"
            title="Report export will be enabled in a future phase"
          >
            <Download
              className="h-3.5 w-3.5 text-tertiary"
              strokeWidth={1.75}
            />
            <span>{exportNotice ? "Coming soon" : "Export"}</span>
          </Button>
        </>
      }
    />
  );
}
