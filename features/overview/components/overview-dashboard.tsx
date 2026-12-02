"use client";

import { useState } from "react";
import { CampaignPerformance } from "./campaign-performance";
import { MessagingActivityChart } from "./messaging-activity-chart";
import { OverviewHeader } from "./overview-header";
import { RecentActivity } from "./recent-activity";
import { RecentCampaigns } from "./recent-campaigns";
import { StatsGrid } from "./stats-grid";
import { WhatsAppConnectionCard } from "./whatsapp-connection-card";
import { DashboardOverviewSkeleton } from "@/components/shared/loading-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { useDashboardOverview } from "../hooks/use-dashboard-data";
import type {
  DashboardOverviewData,
  DateRangeSelection,
} from "@/types/dashboard";

interface OverviewDashboardProps {
  initialData: DashboardOverviewData;
}

export function OverviewDashboard({ initialData }: OverviewDashboardProps) {
  const [dateRange, setDateRange] = useState<DateRangeSelection>({
    preset: "last_30_days",
  });

  const { data, isPending, isFetching, isError, refetch } =
    useDashboardOverview(dateRange, initialData);

  if (isPending && !data) {
    return <DashboardOverviewSkeleton />;
  }

  if (isError || !data) {
    return (
      <EmptyState
        title="Unable to load overview data"
        description="Something went wrong while loading the demonstration dashboard metrics."
        badgeText="Error"
        action={
          <Button size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <OverviewHeader
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
      />

      {/* Row 1: Six compact KPI metric cards */}
      <StatsGrid metrics={data.kpis} />

      {/* Row 2: Messaging Activity chart (~65%) + Campaign Performance (~35%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <MessagingActivityChart
          data={data.activitySeries}
          rangeLabel={data.rangeLabel}
        />
        <CampaignPerformance summary={data.campaignPerformance} />
      </div>

      {/* Row 3: Recent Campaigns table (~65%) + Recent Activity panel (~35%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <RecentCampaigns campaigns={data.recentCampaigns} />
        <RecentActivity items={data.recentActivity} />
      </div>

      {/* Row 4: Honest WhatsApp Business Account onboarding card */}
      <WhatsAppConnectionCard connection={data.whatsappConnection} />
    </div>
  );
}
