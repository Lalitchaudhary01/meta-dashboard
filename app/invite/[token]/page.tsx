import { Suspense } from "react";
import { connection } from "next/server";

import { getSessionContext } from "@/lib/auth";
import { InviteLandingView } from "@/features/organizations";
import { getInvitationPreviewByToken } from "@/features/organizations/services/organization.service";

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

async function InviteLoader({ params }: InvitePageProps) {
  await connection();
  const { token } = await params;
  const decodedToken = decodeURIComponent(token);
  const [preview, session] = await Promise.all([
    getInvitationPreviewByToken(decodedToken),
    getSessionContext(),
  ]);

  return (
    <InviteLandingView
      token={decodedToken}
      preview={preview}
      signedInEmail={session?.userEmail ?? null}
    />
  );
}

export default function InvitePage({ params }: InvitePageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
          Loading invitation...
        </div>
      }
    >
      <InviteLoader params={params} />
    </Suspense>
  );
}

