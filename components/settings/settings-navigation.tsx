"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CreditCard, Settings, Shield } from "lucide-react";

import { cn } from "@/lib/utils";

const SETTINGS_NAV_ITEMS = [
  {
    href: "/dashboard/settings",
    label: "General",
    description: "Workspace profile & defaults",
    icon: Settings,
  },
  {
    href: "/dashboard/settings/notifications",
    label: "Notifications",
    description: "Alerts, quiet hours & history",
    icon: Bell,
  },
  {
    href: "/dashboard/billing",
    label: "Billing & Usage",
    description: "Demo usage estimates & invoices",
    icon: CreditCard,
  },
  {
    href: "/dashboard/settings/security",
    label: "Security",
    description: "2FA preview, sessions & login log",
    icon: Shield,
  },
] as const;

export function SettingsNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings sections">
      {/* Mobile / Tablet horizontal nav */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 lg:hidden">
        {SETTINGS_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Desktop vertical nav */}
      <div className="hidden space-y-1 lg:block">
        {SETTINGS_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
                active
                  ? "border-primary/30 bg-primary/[0.06] text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/60 hover:bg-card hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              />
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-xs font-medium",
                    active ? "text-primary" : "text-foreground"
                  )}
                >
                  {item.label}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

