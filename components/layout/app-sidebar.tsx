"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { NavGroup } from "@/components/layout/nav-group";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NAVIGATION_GROUPS } from "@/config/navigation";
import { APP_NAME, APP_SUBTITLE } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function AppSidebar({
  isCollapsed,
  onToggleCollapse,
}: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Primary sidebar navigation"
      className={cn(
        "hidden lg:flex lg:flex-col lg:shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out h-screen sticky top-0 z-30",
        isCollapsed ? "w-[68px]" : "w-[240px]"
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-sidebar-border",
          isCollapsed ? "justify-center px-2" : "justify-between px-3.5"
        )}
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <MessageSquare
              className="h-3.5 w-3.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </div>
          {!isCollapsed ? (
            <div className="flex flex-col leading-none">
              <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-foreground">
                {APP_NAME}
              </span>
              <span className="mt-0.5 text-[10.5px] font-normal text-tertiary">
                {APP_SUBTITLE}
              </span>
            </div>
          ) : null}
        </Link>

        {!isCollapsed ? (
          <Tooltip delayDuration={150}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                aria-expanded={!isCollapsed}
                className="h-7 w-7 text-tertiary hover:text-foreground"
              >
                <PanelLeftClose className="h-[15px] w-[15px]" strokeWidth={1.75} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Collapse sidebar</TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      {/* Scrollable navigation groups */}
      <nav
        aria-label="Workspace navigation"
        className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5"
      >
        {isCollapsed ? (
          <div className="mb-1.5 flex justify-center">
            <Tooltip delayDuration={100}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggleCollapse}
                  aria-label="Expand sidebar"
                  aria-expanded={!isCollapsed}
                  className="h-8 w-9 text-tertiary hover:text-foreground"
                >
                  <PanelLeftOpen className="h-[15px] w-[15px]" strokeWidth={1.75} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          </div>
        ) : null}

        {NAVIGATION_GROUPS.map((group, index) => (
          <NavGroup
            key={group.id}
            group={group}
            pathname={pathname}
            isCollapsed={isCollapsed}
            showDivider={index > 0}
          />
        ))}
      </nav>

      {/* Pinned bottom user profile */}
      <div className="shrink-0 border-t border-sidebar-border p-2">
        <UserMenu variant="sidebar" isCollapsed={isCollapsed} />
      </div>
    </aside>
  );
}
