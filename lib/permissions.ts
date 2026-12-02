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

export function hasPermission(
  grantedPermissions: readonly string[],
  requiredPermission: string
): boolean {
  return grantedPermissions.includes(requiredPermission);
}

export function isDisallowedRoleName(name: string): boolean {
  const normalized = name.trim().toLowerCase().replace(/\s+/g, " ");
  return normalized === "super admin" || normalized === "superadmin";
}

export function preventsSelfAdminLockout(
  targetRoleName: string,
  nextPermissions: readonly string[]
): boolean {
  if (targetRoleName.toLowerCase() !== "admin") return true;
  return CRITICAL_SELF_LOCK_PERMISSIONS.every((req) =>
    nextPermissions.includes(req)
  );
}

