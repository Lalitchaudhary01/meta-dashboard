"use client";

import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { getDemoDashboardOverview } from "@/config/dashboard";
import { useWorkspaceSession } from "@/providers/workspace-session-provider";
import type {
  DashboardOverviewData,
  DateRangeSelection,
} from "@/types/dashboard";

export const dashboardQueryKeys = {
  all: ["dashboard"] as const,
  overview: (selection: DateRangeSelection, isDbBacked: boolean) =>
    [
      ...dashboardQueryKeys.all,
      "overview",
      isDbBacked ? "db" : "preview",
      selection.preset,
      selection.custom?.from ?? "",
      selection.custom?.to ?? "",
    ] as const,
};

async function fetchOverview(
  selection: DateRangeSelection,
  isDbBacked: boolean
): Promise<DashboardOverviewData> {
  if (isDbBacked) {
    const params = new URLSearchParams({ preset: selection.preset });
    if (selection.custom?.from) params.set("from", selection.custom.from);
    if (selection.custom?.to) params.set("to", selection.custom.to);

    const res = await fetch(`/api/overview?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      return (await res.json()) as DashboardOverviewData;
    }
  }
  return getDemoDashboardOverview(selection);
}

export function useDashboardOverview(
  selection: DateRangeSelection,
  initialData?: DashboardOverviewData
) {
  const session = useWorkspaceSession();

  return useQuery({
    queryKey: dashboardQueryKeys.overview(selection, session.isDatabaseBacked),
    queryFn: () => fetchOverview(selection, session.isDatabaseBacked),
    initialData:
      selection.preset === "last_30_days" ? initialData : undefined,
    placeholderData: keepPreviousData,
  });
}
