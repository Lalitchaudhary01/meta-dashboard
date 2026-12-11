import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getSessionContext } from "@/lib/auth";

async function GuestOnlyGate({ children }: { children: ReactNode }) {
  await connection();
  const ctx = await getSessionContext();
  if (ctx) {
    redirect("/dashboard");
  }
  return <>{children}</>;
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
          Loading...
        </div>
      }
    >
      <GuestOnlyGate>{children}</GuestOnlyGate>
    </Suspense>
  );
}

