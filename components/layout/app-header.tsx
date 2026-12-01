"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronRight,
  HelpCircle,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { UserMenu } from "@/components/layout/user-menu";
import { WhatsAppConnectDialog } from "@/components/shared/whatsapp-connect-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ALL_NAV_ITEMS, getBreadcrumbsForPath } from "@/config/navigation";
import { useTheme, type ThemeMode } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

interface AppHeaderProps {
  onOpenMobileMenu: () => void;
}

const DEMO_NOTIFICATIONS = [
  {
    id: "n-1",
    title: "WhatsApp Cloud API pending setup",
    detail: "Connect your business phone number to enable live messaging.",
    time: "Action required",
  },
  {
    id: "n-2",
    title: "Template approved",
    detail: '"order_dispatch_update_v2" is ready for Phase 2 campaigns.',
    time: "Demo alert",
  },
] as const;

export function AppHeader({ onOpenMobileMenu }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { mounted, theme, resolvedTheme, setTheme } = useTheme();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);

  const breadcrumbs = useMemo(
    () => getBreadcrumbsForPath(pathname),
    [pathname]
  );

  const filteredNavItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ALL_NAV_ITEMS.slice(0, 8);
    return ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleSelectRoute(href: string) {
    setSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur-xs sm:px-6">
        {/* Left: Mobile menu button + refined Breadcrumbs */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="h-8 w-8 lg:hidden"
          >
            <Menu className="h-4 w-4" strokeWidth={1.75} />
          </Button>

          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5 text-[13px]"
          >
            {breadcrumbs.map((segment, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <Fragment key={segment.label}>
                  {index > 0 ? (
                    <ChevronRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-tertiary"
                    />
                  ) : null}
                  {segment.href && !isLast ? (
                    <Link
                      href={segment.href}
                      className="truncate text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {segment.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? "page" : undefined}
                      className={cn(
                        "truncate",
                        isLast
                          ? "font-medium text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {segment.label}
                    </span>
                  )}
                </Fragment>
              );
            })}
          </nav>
        </div>

        {/* Center: Compact global search trigger */}
        <div className="hidden md:flex md:flex-1 md:justify-center md:px-4">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search navigation and pages (Command K)"
            className="flex h-8 w-full max-w-[270px] items-center justify-between gap-2 rounded-md border border-border bg-background/70 px-2.5 text-xs text-muted-foreground transition-colors duration-150 hover:border-foreground/20 hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search
                className="h-3.5 w-3.5 shrink-0 text-tertiary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate">Search...</span>
            </span>
            <kbd className="inline-flex h-4.5 items-center rounded border border-border bg-card px-1.5 font-mono text-[10px] font-medium text-tertiary">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Refined status, notifications, theme, help, profile */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSearchOpen(true)}
            aria-label="Search workspace"
            className="h-8 w-8 md:hidden"
          >
            <Search className="h-[15px] w-[15px]" strokeWidth={1.75} />
          </Button>

          {/* Compact WhatsApp connection indicator + action */}
          <button
            type="button"
            onClick={() => setConnectDialogOpen(true)}
            className="hidden sm:inline-flex h-8 items-center gap-2 rounded-md border border-border bg-background/70 px-2.5 text-xs transition-colors duration-150 hover:border-foreground/20 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-warning"
            />
            <span className="text-muted-foreground">Not Connected</span>
            <span className="font-medium text-primary">Connect</span>
          </button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setConnectDialogOpen(true)}
            className="h-8 gap-1.5 px-2 text-xs sm:hidden"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-warning"
            />
            <span>Connect</span>
          </Button>

          {/* Notifications */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Notifications (2 unread)"
                className="relative h-8 w-8 text-muted-foreground hover:text-foreground"
              >
                <Bell className="h-[15px] w-[15px]" strokeWidth={1.75} />
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 flex h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-card"
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <p className="text-xs font-semibold text-foreground">
                  Notifications
                </p>
                <Badge variant="outline">2</Badge>
              </div>
              <div className="divide-y divide-border">
                {DEMO_NOTIFICATIONS.map((item) => (
                  <div key={item.id} className="space-y-1 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-foreground">
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-tertiary">
                        {item.time}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {/* Theme toggle (Light / Dark / System) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Switch color theme"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
              >
                {mounted && resolvedTheme === "dark" ? (
                  <Moon className="h-[15px] w-[15px]" strokeWidth={1.75} />
                ) : (
                  <Sun className="h-[15px] w-[15px]" strokeWidth={1.75} />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel className="text-[11px] font-medium text-tertiary">
                Appearance
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => setTheme(value as ThemeMode)}
              >
                <DropdownMenuRadioItem value="light" className="text-[13px]">
                  <Sun className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark" className="text-[13px]">
                  <Moon className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system" className="text-[13px]">
                  <Monitor className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  System
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Help */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Help and shortcuts"
                className="hidden h-8 w-8 text-muted-foreground hover:text-foreground sm:inline-flex"
              >
                <HelpCircle className="h-[15px] w-[15px]" strokeWidth={1.75} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-2.5">
              <p className="text-xs font-semibold text-foreground">
                ConnectFlow Help
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Phase 1 Foundation includes the workspace shell, navigation
                architecture, and Overview analytics powered by demonstration
                data.
              </p>
              <div className="flex items-center justify-between rounded-md border border-border bg-background px-2.5 py-1.5 text-xs">
                <span className="text-muted-foreground">Quick navigation</span>
                <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </div>
            </PopoverContent>
          </Popover>

          <div className="pl-0.5">
            <UserMenu variant="header" />
          </div>
        </div>
      </header>

      {/* Quick navigation search dialog */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="max-w-md overflow-hidden p-0">
          <DialogHeader className="border-b border-border px-4 py-3">
            <DialogTitle className="text-sm">Quick Navigation</DialogTitle>
            <DialogDescription className="text-xs">
              Jump to any ConnectFlow workspace section.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 p-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tertiary"
              />
              <Input
                autoFocus
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Type a page name (e.g. Overview, Campaigns, Settings)..."
                className="h-9 pl-8.5 text-[13px]"
              />
            </div>

            <div className="max-h-64 space-y-0.5 overflow-y-auto">
              {filteredNavItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No matching navigation routes found.
                </p>
              ) : (
                filteredNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoute(item.href)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-accent cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-[15px] w-[15px] shrink-0 text-tertiary"
                          strokeWidth={1.75}
                        />
                        <span className="truncate font-medium text-foreground">
                          {item.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-tertiary">
                        {item.implemented ? "Active" : "Planned"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Connect WhatsApp setup dialog */}
      <WhatsAppConnectDialog
        open={connectDialogOpen}
        onOpenChange={setConnectDialogOpen}
      />
    </>
  );
}
