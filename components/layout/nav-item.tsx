"use client";

import Link from "next/link";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { NavItemConfig } from "@/types/navigation";

interface NavItemProps {
  item: NavItemConfig;
  isActive: boolean;
  isCollapsed: boolean;
  onNavigate?: () => void;
}

export function NavItem({
  item,
  isActive,
  isCollapsed,
  onNavigate,
}: NavItemProps) {
  const Icon = item.icon;

  const linkElement = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCollapsed && "mx-auto w-9 justify-center px-0",
        isActive
          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
          : "font-normal text-sidebar-muted hover:bg-accent/80 hover:text-foreground"
      )}
    >
      {isActive && !isCollapsed ? (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-primary transition-opacity duration-150"
        />
      ) : null}
      <Icon
        aria-hidden="true"
        strokeWidth={isActive ? 2 : 1.75}
        className={cn(
          "h-[15px] w-[15px] shrink-0 transition-colors duration-150",
          isActive
            ? "text-primary"
            : "text-tertiary group-hover:text-foreground"
        )}
      />
      {!isCollapsed ? (
        <span className="truncate leading-none">{item.label}</span>
      ) : (
        <span className="sr-only">{item.label}</span>
      )}
    </Link>
  );

  if (isCollapsed) {
    return (
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>{linkElement}</TooltipTrigger>
        <TooltipContent side="right" className="flex items-center gap-2">
          <span>{item.label}</span>
          {!item.implemented ? (
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
              Soon
            </span>
          ) : null}
        </TooltipContent>
      </Tooltip>
    );
  }

  return linkElement;
}
