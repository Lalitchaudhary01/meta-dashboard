import { Suspense } from "react";
import type { Metadata } from "next";
import { CampaignDetailWorkspace } from "@/components/campaigns/campaign-detail-workspace";
import { Skeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "Campaign Details",
};

async function CampaignDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampaignDetailWorkspace campaignId={id} />;
}

export default function CampaignDetailPage(
  props: PageProps<"/dashboard/campaigns/[id]">
) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <CampaignDetailLoader params={props.params} />
    </Suspense>
  );
}

