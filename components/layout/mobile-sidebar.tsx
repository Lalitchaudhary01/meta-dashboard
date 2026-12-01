"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { MessageSquare, X } from "lucide-react";
import { NavGroup } from "@/components/layout/nav-group";
import { UserMenu } from "@/components/layout/user-menu";
import { NAVIGATION_GROUPS } from "@/config/navigation";
import { APP_NAME, APP_SUBTITLE } from "@/lib/constants";

interface MobileSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileSidebar({ open, onOpenChange }: MobileSidebarProps) {
  const pathname = usePathname();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] lg:hidden" />
        <DialogPrimitive.Content
          aria-label="Mobile navigation drawer"
          className="fixed inset-y-0 left-0 z-50 flex w-[264px] max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-lg focus:outline-none lg:hidden"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-3.5">
            <Link
              href="/dashboard"
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-2.5"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <MessageSquare
                  className="h-3.5 w-3.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
              <div className="flex flex-col leading-none">
                <DialogPrimitive.Title className="text-[13.5px] font-semibold tracking-[-0.015em] text-foreground">
                  {APP_NAME}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 text-[10.5px] font-normal text-tertiary">
                  {APP_SUBTITLE}
                </DialogPrimitive.Description>
              </div>
            </Link>

            <DialogPrimitive.Close
              aria-label="Close navigation menu"
              className="rounded-md p-1.5 text-tertiary transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <nav
            aria-label="Mobile workspace navigation"
            className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5"
          >
            {NAVIGATION_GROUPS.map((group, index) => (
              <NavGroup
                key={group.id}
                group={group}
                pathname={pathname}
                isCollapsed={false}
                showDivider={index > 0}
                onNavigate={() => onOpenChange(false)}
              />
            ))}
          </nav>

          <div className="shrink-0 border-t border-sidebar-border p-2">
            <UserMenu
              variant="sidebar"
              isCollapsed={false}
              onNavigate={() => onOpenChange(false)}
            />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
