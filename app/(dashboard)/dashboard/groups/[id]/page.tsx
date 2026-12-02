import { Suspense } from "react";
import type { Metadata } from "next";
import { GroupDetailWorkspace } from "@/components/groups/group-detail-workspace";
import { Skeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "Group Details",
};

async function GroupDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GroupDetailWorkspace groupId={id} />;
}

export default function GroupDetailPage(props: PageProps<"/dashboard/groups/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <GroupDetailLoader params={props.params} />
    </Suspense>
  );
}

