import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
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
  if (!isDatabaseConfigured()) {
    return (
      <WorkspaceSessionProvider
        session={{
          isDatabaseBacked: false,
          user: null,
          organizationId: null,
          organizationName: null,
          permissions: [],
        }}
      >
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-[11px] text-amber-800 dark:text-amber-300">
          PostgreSQL <code className="font-mono">DATABASE_URL</code> is not
          configured yet — running local frontend preview. Configure{" "}
          <code className="font-mono">.env</code> and run Prisma migrations to
          enable persistence.
        </div>
        <AppShell>{children}</AppShell>
      </WorkspaceSessionProvider>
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
