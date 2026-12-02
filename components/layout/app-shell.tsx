"use client";

import { Suspense, type ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSidebar } from "@/hooks/use-sidebar";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const {
    isCollapsed,
    isMobileOpen,
    toggleCollapsed,
    openMobile,
    setMobileOpen,
  } = useSidebar();

  return (
    <TooltipProvider delayDuration={120}>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        <Suspense
          fallback={
            <div className="hidden lg:block lg:w-[240px] shrink-0 border-r border-sidebar-border bg-sidebar" />
          }
        >
          <AppSidebar
            isCollapsed={isCollapsed}
            onToggleCollapse={toggleCollapsed}
          />
        </Suspense>

        <Suspense fallback={null}>
          <MobileSidebar open={isMobileOpen} onOpenChange={setMobileOpen} />
        </Suspense>

        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense
            fallback={
              <div className="h-14 shrink-0 border-b border-border bg-card" />
            }
          >
            <AppHeader onOpenMobileMenu={openMobile} />
          </Suspense>
          <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7">
            <div className="mx-auto w-full max-w-[1380px]">{children}</div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
