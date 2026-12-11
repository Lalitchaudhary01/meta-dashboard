import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getSessionContext } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/prisma";
import { loadWorkspaceBootstrap } from "@/server/services/bootstrap.service";
import { ToastProvider } from "@/providers/toast-provider";
import { WorkspaceSessionProvider } from "@/providers/workspace-session-provider";

interface DashboardLayoutProps {
  children: ReactNode;
}

async function AuthenticatedDashboardGate({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  if (!isDatabaseConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border border-border bg-card p-6 shadow-sm space-y-4">
          <h1 className="text-base font-semibold text-foreground">
            Database Configuration Required
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground">
            PostgreSQL <code className="font-mono">DATABASE_URL</code> and{" "}
            <code className="font-mono">AUTH_SECRET</code> must be configured in{" "}
            <code className="font-mono">.env</code> to authenticate sessions and
            load organization data. See{" "}
            <code className="font-mono">docs/AUTHENTICATION.md</code>.
          </p>
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link href="/login">Go to Sign In</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }

  const bootstrap = await loadWorkspaceBootstrap(ctx);

  return (
    <WorkspaceSessionProvider
      session={{
        isDatabaseBacked: true,
        user: bootstrap.user,
        organizationId: bootstrap.organizationId,
        organizationName: bootstrap.organizationName,
        permissions: bootstrap.permissions,
        memberships: bootstrap.memberships,
      }}
      serverState={bootstrap.state}
    >
      <AppShell>{children}</AppShell>
    </WorkspaceSessionProvider>
  );
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <ToastProvider>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
            Loading workspace...
          </div>
        }
      >
        <AuthenticatedDashboardGate>{children}</AuthenticatedDashboardGate>
      </Suspense>
    </ToastProvider>
  );
}
