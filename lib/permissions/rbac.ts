import {
  ALL_PERMISSION_IDS,
  CRITICAL_SELF_LOCK_PERMISSIONS,
  PERMISSION_CATEGORIES,
} from "@/config/permissions";

export const ADDITIONAL_MODULE_PERMISSIONS = [
  {
    key: "analytics.view",
    module: "Analytics",
    label: "View Analytics",
    description: "Access analytics dashboards and performance charts.",
    sensitive: false,
  },
  {
    key: "scheduled.view",
    module: "Scheduled Messages",
    label: "View Scheduled Messages",
    description: "View upcoming and historical scheduled dispatches.",
    sensitive: false,
  },
  {
    key: "scheduled.manage",
    module: "Scheduled Messages",
    label: "Manage Scheduled Messages",
    description: "Create, reschedule, duplicate, and cancel scheduled messages.",
    sensitive: false,
  },
  {
    key: "groups.manage",
    module: "Contact Groups",
    label: "Manage Contact Groups",
    description: "Create, update, populate, and delete contact groups.",
    sensitive: false,
  },
  {
    key: "automation.manage",
    module: "Automation",
    label: "Manage Automation Workflows",
    description: "Create, edit, publish, and toggle automation workflows.",
    sensitive: true,
  },
  {
    key: "activity.view",
    module: "Activity Logs",
    label: "View Activity Logs",
    description: "Inspect workspace audit trail events and diffs.",
    sensitive: false,
  },
  {
    key: "whatsapp.view",
    module: "WhatsApp Accounts",
    label: "View WhatsApp Accounts",
    description: "Inspect configured Meta WABAs and display numbers.",
    sensitive: false,
  },
  {
    key: "whatsapp.manage",
    module: "WhatsApp Accounts",
    label: "Manage WhatsApp Accounts",
    description: "Connect, configure, and disconnect WhatsApp Cloud API accounts.",
    sensitive: true,
  },
  {
    key: "integrations.manage",
    module: "Integrations",
    label: "Manage Integrations",
    description: "Configure and disconnect third-party workspace integrations.",
    sensitive: true,
  },
  {
    key: "settings.workspace.view",
    module: "Settings",
    label: "View Organization Settings",
    description: "View organization profile, workspace settings, and preferences.",
    sensitive: false,
  },
  {
    key: "settings.workspace.manage",
    module: "Settings",
    label: "Manage Organization Settings",
    description: "Edit organization profile, workspace preferences, and regional defaults.",
    sensitive: true,
  },
  {
    key: "org.manage",
    module: "Organization",
    label: "Manage Organization Lifecycle",
    description: "Manage organization profile, workspace settings, and members.",
    sensitive: true,
  },
  {
    key: "billing.view",
    module: "Billing",
    label: "View Billing & Usage",
    description: "Access messaging consumption estimates and sample invoices.",
    sensitive: false,
  },
  {
    key: "billing.manage",
    module: "Billing",
    label: "Manage Billing Profile & Alerts",
    description: "Update billing details and monthly usage threshold alerts.",
    sensitive: true,
  },
  {
    key: "security.view",
    module: "Security",
    label: "View Security & Sessions",
    description: "Inspect active sessions, 2FA status, and login history.",
    sensitive: false,
  },
  {
    key: "security.manage",
    module: "Security",
    label: "Manage Security & Sessions",
    description: "Update security preferences and revoke active sessions.",
    sensitive: true,
  },
] as const;

export const SERVER_PERMISSION_CATALOG = [
  ...PERMISSION_CATEGORIES.flatMap((cat) =>
    cat.permissions.map((perm) => ({
      key: perm.id,
      module: cat.label,
      label: perm.label,
      description: perm.description,
      sensitive: Boolean(perm.sensitive),
    }))
  ),
  ...ADDITIONAL_MODULE_PERMISSIONS,
] as const;

export const ALL_SERVER_PERMISSION_KEYS: readonly string[] = Array.from(
  new Set([
    ...ALL_PERMISSION_IDS,
    ...ADDITIONAL_MODULE_PERMISSIONS.map((p) => p.key),
  ])
);

export const SYSTEM_ROLE_NAMES = ["ADMIN", "MANAGER", "AGENT", "ANALYST"] as const;
export type SystemRoleName = (typeof SYSTEM_ROLE_NAMES)[number];

export interface DefaultRoleDefinition {
  name: SystemRoleName;
  description: string;
  permissions: readonly string[];
}

export const DEFAULT_ROLE_DEFINITIONS: readonly DefaultRoleDefinition[] = [
  {
    name: "ADMIN",
    description:
      "Full organization governance across messaging, members, RBAC, settings, channels, and developer tools.",
    permissions: ALL_SERVER_PERMISSION_KEYS,
  },
  {
    name: "MANAGER",
    description:
      "Team and operational management across campaigns, templates, automation workflows, inbox queues, and reports.",
    permissions: ALL_SERVER_PERMISSION_KEYS.filter(
      (k) =>
        k !== "team.roles.manage" &&
        k !== "team.suspend" &&
        k !== "org.manage" &&
        !k.startsWith("integrations.api") &&
        !k.startsWith("security.manage")
    ),
  },
  {
    name: "AGENT",
    description:
      "Handles assigned WhatsApp Inbox conversations, customer notes, and permitted contact operations.",
    permissions: [
      "dashboard.overview.view",
      "inbox.conversations.view",
      "inbox.messages.send",
      "inbox.conversations.assign",
      "inbox.conversations.close",
      "inbox.notes.manage",
      "contacts.view",
      "contacts.create",
      "contacts.edit",
      "groups.view",
      "templates.view",
      "scheduled.view",
    ],
  },
  {
    name: "ANALYST",
    description:
      "Read-only visibility into analytics dashboards, campaign funnels, and permitted reports.",
    permissions: [
      "dashboard.overview.view",
      "dashboard.analytics.view",
      "analytics.view",
      "reports.analytics.view",
      "reports.export",
      "reports.team.view",
      "campaigns.view",
      "contacts.view",
      "templates.view",
      "activity.view",
    ],
  },
];

export function hasPermission(
  grantedPermissions: readonly string[],
  requiredPermission: string
): boolean {
  return grantedPermissions.includes(requiredPermission);
}

export function isAdminRoleName(name: string): boolean {
  return name.trim().toLowerCase() === "admin";
}

export function isDisallowedRoleName(name: string): boolean {
  const compact = name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return compact === "superadmin";
}

export function preventsSelfAdminLockout(
  targetRoleName: string,
  nextPermissions: readonly string[]
): boolean {
  if (!isAdminRoleName(targetRoleName)) return true;
  return CRITICAL_SELF_LOCK_PERMISSIONS.every((req) =>
    nextPermissions.includes(req)
  );
}
