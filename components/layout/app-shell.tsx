"use client";

import type { ReactNode } from "react";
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
        <AppSidebar
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapsed}
        />

        <MobileSidebar open={isMobileOpen} onOpenChange={setMobileOpen} />

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader onOpenMobileMenu={openMobile} />
          <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7">
            <div className="mx-auto w-full max-w-[1380px]">{children}</div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
