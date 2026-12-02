"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronsUpDown,
  CreditCard,
  LogOut,
  Plus,
  Settings,
  Shield,
  User,
} from "lucide-react";

import { logoutAction } from "@/features/auth";
import {
  CreateOrganizationModal,
  switchOrganizationAction,
} from "@/features/organizations";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import { useWorkspaceSession } from "@/providers/workspace-session-provider";

interface UserMenuProps {
  variant?: "sidebar" | "header";
  isCollapsed?: boolean;
  onNavigate?: () => void;
}

export function UserMenu({
  variant = "sidebar",
  isCollapsed = false,
  onNavigate,
}: UserMenuProps) {
  const router = useRouter();
  const { toast } = useToast();
  const session = useWorkspaceSession();
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);

  if (!session.user) {
    return null;
  }

  const displayUser = {
    name: session.user.name,
    email: session.user.email,
    role: session.user.roleName,
    initials: session.user.initials,
  };

  const handleSwitchOrganization = async (organizationId: string) => {
    if (organizationId === session.organizationId || switchingOrgId) return;
    setSwitchingOrgId(organizationId);
    try {
      const result = await switchOrganizationAction({ organizationId });
      if (!result.success) {
        toast({
          title: "Switch failed",
          description: result.error ?? "Could not switch organization.",
          tone: "danger",
        });
        return;
      }
      onNavigate?.();
      router.refresh();
    } finally {
      setSwitchingOrgId(null);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {variant === "header" ? (
            <button
              type="button"
              aria-label="Open user menu"
              className="flex items-center rounded-full p-0.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <Avatar
                initials={displayUser.initials}
                className="h-7 w-7 text-[11px]"
              />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Open workspace account menu"
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-150 hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                isCollapsed && "justify-center px-1"
              )}
            >
              <Avatar
                initials={displayUser.initials}
                className="h-7 w-7 shrink-0 text-[11px]"
              />
              {!isCollapsed ? (
                <>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-[12.5px] font-medium text-foreground">
                      {displayUser.name}
                    </p>
                    <p className="truncate text-[11px] text-tertiary">
                      {session.organizationName ?? displayUser.role}
                    </p>
                  </div>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-tertiary" />
                </>
              ) : null}
            </button>
          )}
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align={variant === "header" ? "end" : "start"}
          side={variant === "sidebar" && isCollapsed ? "right" : "bottom"}
          className="w-60"
        >
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-semibold text-foreground">
                {displayUser.name}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {displayUser.email}
              </p>
              <p className="text-[11px] font-medium text-primary">
                {displayUser.role}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          <DropdownMenuLabel className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Organizations
          </DropdownMenuLabel>
          <DropdownMenuGroup>
            {session.memberships.map((org) => {
              const isCurrent = org.organizationId === session.organizationId;
              return (
                <DropdownMenuItem
                  key={org.organizationId}
                  className="justify-between text-[13px]"
                  disabled={switchingOrgId === org.organizationId}
                  onClick={() => handleSwitchOrganization(org.organizationId)}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{org.organizationName}</span>
                  </div>
                  {isCurrent ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : null}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuItem
              className="text-[13px]"
              onClick={() => setCreateOrgOpen(true)}
            >
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Create Organization...</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem asChild className="text-[13px]">
              <Link href="/dashboard/settings" onClick={onNavigate}>
                <User className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Profile &amp; Workspace</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px]">
              <Link href="/dashboard/billing" onClick={onNavigate}>
                <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Billing &amp; Usage</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px]">
              <Link href="/dashboard/settings/security" onClick={onNavigate}>
                <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Security</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px]">
              <Link href="/dashboard/settings" onClick={onNavigate}>
                <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                <span>General Settings</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-[13px] text-danger focus:text-danger"
            onClick={() => void logoutAction()}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateOrganizationModal
        open={createOrgOpen}
        onOpenChange={setCreateOrgOpen}
      />
    </>
  );
}
