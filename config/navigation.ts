import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  FileText,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  PieChart,
  Plug,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  UserCog,
  Users,
  Webhook,
  Workflow,
} from "lucide-react";
import type { BreadcrumbSegment, NavGroupConfig, NavItemConfig } from "@/types/navigation";

export const NAVIGATION_GROUPS: readonly NavGroupConfig[] = [
  {
    id: "workspace",
    label: "WORKSPACE",
    items: [
      {
        id: "overview",
        label: "Overview",
        href: "/dashboard",
        icon: LayoutDashboard,
        description:
          "Monitor your messaging activity and business communication performance.",
        implemented: true,
      },
      {
        id: "inbox",
        label: "WhatsApp Inbox",
        href: "/dashboard/inbox",
        icon: Inbox,
        description:
          "Unified team inbox for real-time customer conversations and agent assignments.",
        implemented: true,
      },
      {
        id: "contacts",
        label: "Contacts",
        href: "/dashboard/contacts",
        icon: Users,
        description:
          "Customer directory with opt-in status, tags, attributes, and conversation history.",
        implemented: true,
      },
      {
        id: "groups",
        label: "Contact Groups",
        href: "/dashboard/groups",
        icon: FolderKanban,
        description:
          "Audience segments and dynamic contact lists for targeted WhatsApp broadcasts.",
        implemented: true,
      },
      {
        id: "campaigns",
        label: "Campaigns",
        href: "/dashboard/campaigns",
        icon: Megaphone,
        description:
          "Create, schedule, and monitor outbound WhatsApp broadcast campaigns.",
        implemented: true,
      },
      {
        id: "templates",
        label: "Message Templates",
        href: "/dashboard/templates",
        icon: FileText,
        description:
          "Manage Meta-approved utility, marketing, and authentication message templates.",
        implemented: true,
      },
      {
        id: "automation",
        label: "Automation",
        href: "/dashboard/automation",
        icon: Workflow,
        description:
          "Event-driven auto-replies, keyword routing, and customer journey workflows.",
        implemented: true,
      },
      {
        id: "scheduled",
        label: "Scheduled Messages",
        href: "/dashboard/scheduled",
        icon: CalendarClock,
        description:
          "Queued one-off and recurring dispatches awaiting delivery windows.",
        implemented: true,
      },
    ],
  },
  {
    id: "insights",
    label: "INSIGHTS",
    items: [
      {
        id: "analytics",
        label: "Analytics",
        href: "/dashboard/analytics",
        icon: BarChart3,
        description:
          "Deep-dive delivery funnels, read rates, and conversation volume trends.",
        implemented: true,
      },
      {
        id: "campaign-reports",
        label: "Campaign Reports",
        href: "/dashboard/reports/campaigns",
        icon: PieChart,
        description:
          "Per-campaign conversion, click-through, and cost breakdown reports.",
        implemented: true,
      },
      {
        id: "message-reports",
        label: "Message Reports",
        href: "/dashboard/reports/messages",
        icon: MessageSquareText,
        description:
          "Granular delivery receipts, failure diagnostics, and template throughput logs.",
        implemented: true,
      },
      {
        id: "team-performance",
        label: "Team Performance",
        href: "/dashboard/reports/team",
        icon: TrendingUp,
        description:
          "First-response time, resolution SLA, and agent workload metrics.",
        implemented: true,
      },
    ],
  },
  {
    id: "team",
    label: "TEAM",
    items: [
      {
        id: "team-members",
        label: "Team Members",
        href: "/dashboard/team",
        icon: UserCog,
        implemented: true,
        description:
          "Invite workspace agents, manage seat capacity, and assign inbox queues.",
      },
      {
        id: "roles",
        label: "Roles & Permissions",
        href: "/dashboard/roles",
        icon: ShieldCheck,
        implemented: true,
        description:
          "Role-based access control policies for campaigns, billing, and customer PII.",
      },
      {
        id: "activity",
        label: "Activity Logs",
        href: "/dashboard/activity",
        icon: Activity,
        implemented: true,
        description:
          "Auditable timeline of workspace configuration changes and user actions.",
      },
    ],
  },
  {
    id: "channels",
    label: "CHANNELS",
    items: [
      {
        id: "whatsapp-accounts",
        label: "WhatsApp Accounts",
        href: "/dashboard/channels/whatsapp",
        icon: Smartphone,
        implemented: true,
        description:
          "Connect and verify official Meta WhatsApp Business Cloud API numbers.",
      },
      {
        id: "integrations",
        label: "Integrations",
        href: "/dashboard/integrations",
        icon: Plug,
        implemented: true,
        description:
          "Sync contacts and order events with Shopify, HubSpot, Stripe, and Zapier.",
      },
      {
        id: "developers",
        label: "API & Webhooks",
        href: "/dashboard/developers",
        icon: Webhook,
        implemented: true,
        description:
          "Manage API keys, webhook endpoints, and delivery callback signatures.",
      },
    ],
  },
  {
    id: "configuration",
    label: "CONFIGURATION",
    items: [
      {
        id: "settings",
        label: "General Settings",
        href: "/dashboard/settings",
        icon: Settings,
        implemented: true,
        description:
          "Workspace identity, timezone, business hours, and default messaging preferences.",
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/dashboard/settings/notifications",
        icon: Bell,
        implemented: true,
        description:
          "Configure alert routing for failed dispatches, approvals, and SLA breaches.",
      },
      {
        id: "billing",
        label: "Billing & Usage",
        href: "/dashboard/billing",
        icon: CreditCard,
        implemented: true,
        description:
          "Subscription plan, Meta conversation tier usage, and payment invoices.",
      },
      {
        id: "security",
        label: "Security",
        href: "/dashboard/settings/security",
        icon: Shield,
        implemented: true,
        description:
          "Two-factor enforcement, SSO configuration, and active session controls.",
      },
    ],
  },
] as const;

export const ALL_NAV_ITEMS: readonly NavItemConfig[] = NAVIGATION_GROUPS.flatMap(
  (group) => group.items
);

export function findNavItemByPath(pathname: string): NavItemConfig | undefined {
  return ALL_NAV_ITEMS.find((item) => item.href === pathname);
}

export function getBreadcrumbsForPath(pathname: string): BreadcrumbSegment[] {
  if (pathname.startsWith("/dashboard/groups/")) {
    return [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Contact Groups", href: "/dashboard/groups" },
      { label: "Group Details" },
    ];
  }

  if (pathname.startsWith("/dashboard/campaigns/")) {
    return [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Campaigns", href: "/dashboard/campaigns" },
      { label: "Campaign Details" },
    ];
  }

  const item = findNavItemByPath(pathname);
  if (!item || item.href === "/dashboard") {
    return [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Overview" },
    ];
  }

  return [
    { label: "Dashboard", href: "/dashboard" },
    { label: item.label },
  ];
}

