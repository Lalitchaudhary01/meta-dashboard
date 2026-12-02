import { Suspense } from "react";
import type { Metadata } from "next";
import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { Skeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "WhatsApp Inbox",
  description:
    "Unified team inbox for WhatsApp customer conversations, notes, and template replies.",
};

export default function InboxPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-[600px] w-full" />
        </div>
      }
    >
      <InboxWorkspace />
    </Suspense>
  );
}
