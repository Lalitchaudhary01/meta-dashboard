import { Suspense } from "react";
import type { Metadata } from "next";
import { CampaignsWorkspace } from "@/components/campaigns/campaigns-workspace";
import { Skeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "Campaigns",
  description:
    "Create, manage and analyze your WhatsApp messaging campaigns.",
};

export default function CampaignsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <CampaignsWorkspace />
    </Suspense>
  );
}
