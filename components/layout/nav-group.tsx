"use client";

import { NavItem } from "@/components/layout/nav-item";
import { Separator } from "@/components/ui/separator";
import type { NavGroupConfig } from "@/types/navigation";

interface NavGroupProps {
  group: NavGroupConfig;
  pathname: string;
  isCollapsed: boolean;
  showDivider?: boolean;
  onNavigate?: () => void;
}

export function NavGroup({
  group,
  pathname,
  isCollapsed,
  showDivider = false,
  onNavigate,
}: NavGroupProps) {
  return (
    <div className="space-y-0.5">
      {isCollapsed ? (
        showDivider ? (
          <div className="mx-auto w-6 py-2">
            <Separator className="bg-sidebar-border" />
          </div>
        ) : null
      ) : (
        <p className="px-2.5 pt-4 pb-1.5 text-[10px] font-medium tracking-[0.08em] text-tertiary uppercase select-none first:pt-1">
          {group.label}
        </p>
      )}
      <ul className="space-y-0.5" role="list">
        {group.items.map((item) => {
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.id}>
              <NavItem
                item={item}
                isActive={isActive}
                isCollapsed={isCollapsed}
                onNavigate={onNavigate}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
