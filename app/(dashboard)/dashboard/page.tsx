import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";

import { OverviewDashboard } from "@/features/overview";
import { DashboardOverviewSkeleton } from "@/components/shared/loading-skeleton";
import { getDemoDashboardOverview } from "@/config/dashboard";
import { getSessionContext } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/prisma";
import { loadDashboardOverviewFromDb } from "@/server/services/bootstrap.service";

export const metadata: Metadata = {
  title: "Overview",
  description:
    "Monitor your messaging activity and business communication performance.",
};

async function OverviewLoader() {
  await connection();
  if (isDatabaseConfigured()) {
    const ctx = await getSessionContext();
    if (ctx) {
      const dbOverview = await loadDashboardOverviewFromDb(
        ctx.organizationId,
        { preset: "last_30_days" }
      );
      return <OverviewDashboard initialData={dbOverview} />;
    }
  }

  const fallbackOverview = getDemoDashboardOverview({
    preset: "last_30_days",
  });
  return <OverviewDashboard initialData={fallbackOverview} />;
}

export default function DashboardOverviewPage() {
  return (
    <Suspense fallback={<DashboardOverviewSkeleton />}>
      <OverviewLoader />
    </Suspense>
  );
}
