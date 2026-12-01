import type { LucideIcon } from "lucide-react";

export type NavBadgeVariant = "default" | "accent" | "muted";

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  badge?: string;
  badgeVariant?: NavBadgeVariant;
  implemented?: boolean;
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: readonly NavItemConfig[];
}

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}

