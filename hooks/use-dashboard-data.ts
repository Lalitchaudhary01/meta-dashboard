"use client";

import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { getDemoDashboardOverview } from "@/config/dashboard";
import type {
  DashboardOverviewData,
  DateRangeSelection,
} from "@/types/dashboard";

export const dashboardQueryKeys = {
  all: ["dashboard"] as const,
  overview: (selection: DateRangeSelection) =>
    [
      ...dashboardQueryKeys.all,
      "overview",
      selection.preset,
      selection.custom?.from ?? "",
      selection.custom?.to ?? "",
    ] as const,
};

async function fetchDemoOverview(
  selection: DateRangeSelection
): Promise<DashboardOverviewData> {
  return getDemoDashboardOverview(selection);
}

export function useDashboardOverview(
  selection: DateRangeSelection,
  initialData?: DashboardOverviewData
) {
  return useQuery({
    queryKey: dashboardQueryKeys.overview(selection),
    queryFn: () => fetchDemoOverview(selection),
    initialData:
      selection.preset === "last_30_days" ? initialData : undefined,
    placeholderData: keepPreviousData,
  });
}

