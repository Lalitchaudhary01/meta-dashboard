export interface PermissionDefinition {
  id: string;
  label: string;
  description: string;
  sensitive?: boolean;
}

export interface PermissionCategoryGroup {
  id: string;
  label: string;
  permissions: readonly PermissionDefinition[];
}

export const PERMISSION_CATEGORIES: readonly PermissionCategoryGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    permissions: [
      {
        id: "dashboard.overview.view",
        label: "View Overview",
        description: "Access workspace overview metrics and summary cards.",
      },
      {
        id: "dashboard.analytics.view",
        label: "View Analytics",
        description: "Access dashboard analytics widgets.",
      },
    ],
  },
  {
    id: "inbox",
    label: "WhatsApp Inbox",
    permissions: [
      {
        id: "inbox.conversations.view",
        label: "View Conversations",
        description: "Read incoming and outgoing WhatsApp customer threads.",
      },
      {
        id: "inbox.messages.send",
        label: "Send Messages",
        description: "Reply to customer threads and send approved templates.",
      },
      {
        id: "inbox.conversations.assign",
        label: "Assign Conversations",
        description: "Route threads to workspace team members.",
      },
      {
        id: "inbox.conversations.close",
        label: "Close Conversations",
        description: "Close, reopen, or archive support threads.",
      },
      {
        id: "inbox.notes.manage",
        label: "Manage Conversation Notes",
        description: "Add and review internal team notes on conversations.",
      },
    ],
  },
  {
    id: "contacts",
    label: "Contacts",
    permissions: [
      {
        id: "contacts.view",
        label: "View Contacts",
        description: "Browse customer directory profiles and opt-in records.",
      },
      {
        id: "contacts.create",
        label: "Create Contacts",
        description: "Add individual contacts to the directory.",
      },
      {
        id: "contacts.edit",
        label: "Edit Contacts",
        description: "Update contact attributes, tags, and opt-in records.",
      },
      {
        id: "contacts.delete",
        label: "Delete Contacts",
        description: "Permanently remove contacts from the workspace.",
        sensitive: true,
      },
      {
        id: "contacts.import",
        label: "Import Contacts",
        description: "Run bulk CSV contact imports.",
      },
      {
        id: "contacts.export",
        label: "Export Contacts",
        description: "Download contact directory records as CSV.",
        sensitive: true,
      },
    ],
  },
  {
    id: "groups",
    label: "Contact Groups",
    permissions: [
      {
        id: "groups.view",
        label: "View Groups",
        description: "Inspect static groups and dynamic segments.",
      },
      {
        id: "groups.create",
        label: "Create Groups",
        description: "Create new static audiences and dynamic segments.",
      },
      {
        id: "groups.edit",
        label: "Edit Groups",
        description: "Modify group membership and segmentation rules.",
      },
      {
        id: "groups.delete",
        label: "Delete Groups",
        description: "Delete saved contact groups and segments.",
        sensitive: true,
      },
    ],
  },
  {
    id: "campaigns",
    label: "Campaigns",
    permissions: [
      {
        id: "campaigns.view",
        label: "View Campaigns",
        description: "View campaign status and delivery metrics.",
      },
      {
        id: "campaigns.create",
        label: "Create Campaigns",
        description: "Draft new WhatsApp broadcast campaigns.",
      },
      {
        id: "campaigns.edit",
        label: "Edit Campaigns",
        description: "Modify draft or scheduled campaign settings.",
      },
      {
        id: "campaigns.send",
        label: "Send Campaigns",
        description: "Launch or schedule WhatsApp broadcasts.",
        sensitive: true,
      },
      {
        id: "campaigns.pause",
        label: "Pause Campaigns",
        description: "Pause, resume, or cancel active campaigns.",
      },
      {
        id: "campaigns.delete",
        label: "Delete Campaigns",
        description: "Delete campaign drafts or records.",
        sensitive: true,
      },
    ],
  },
  {
    id: "templates",
    label: "Message Templates",
    permissions: [
      {
        id: "templates.view",
        label: "View Templates",
        description: "View WhatsApp message templates and previews.",
      },
      {
        id: "templates.create",
        label: "Create Templates",
        description: "Author new message templates.",
      },
      {
        id: "templates.edit",
        label: "Edit Templates",
        description: "Modify draft or rejected templates.",
      },
      {
        id: "templates.delete",
        label: "Delete Templates",
        description: "Delete templates from the workspace library.",
        sensitive: true,
      },
      {
        id: "templates.approval.manage",
        label: "Manage Template Approval",
        description: "Submit and sync template approval states.",
      },
    ],
  },
  {
    id: "automation",
    label: "Automation",
    permissions: [
      {
        id: "automation.view",
        label: "View Workflows",
        description: "View automation workflows and execution logs.",
      },
      {
        id: "automation.create",
        label: "Create Workflows",
        description: "Build new automated messaging workflows.",
      },
      {
        id: "automation.edit",
        label: "Edit Workflows",
        description: "Edit workflow triggers, conditions, and actions.",
      },
      {
        id: "automation.activate",
        label: "Activate Workflows",
        description: "Enable or pause automated execution.",
        sensitive: true,
      },
      {
        id: "automation.delete",
        label: "Delete Workflows",
        description: "Remove automation workflows.",
        sensitive: true,
      },
    ],
  },
  {
    id: "scheduled",
    label: "Scheduled Messages",
    permissions: [
      {
        id: "scheduled.view",
        label: "View Scheduled Messages",
        description: "View queued and past scheduled deliveries.",
      },
      {
        id: "scheduled.create",
        label: "Create Schedules",
        description: "Schedule future WhatsApp messages.",
      },
      {
        id: "scheduled.edit",
        label: "Edit Schedules",
        description: "Modify upcoming scheduled deliveries.",
      },
      {
        id: "scheduled.cancel",
        label: "Cancel Schedules",
        description: "Cancel upcoming scheduled deliveries.",
      },
    ],
  },
  {
    id: "team",
    label: "Team Management",
    permissions: [
      {
        id: "team.view",
        label: "View Team",
        description: "View workspace team members and departments.",
      },
      {
        id: "team.invite",
        label: "Invite Members",
        description: "Send workspace invitations to new users.",
        sensitive: true,
      },
      {
        id: "team.edit",
        label: "Edit Members",
        description: "Update member roles and departments.",
        sensitive: true,
      },
      {
        id: "team.suspend",
        label: "Suspend Members",
        description: "Suspend or reactivate user access.",
        sensitive: true,
      },
      {
        id: "team.roles.manage",
        label: "Manage Roles",
        description: "Create and edit role-based access policies.",
        sensitive: true,
      },
    ],
  },
  {
    id: "integrations",
    label: "Integrations",
    permissions: [
      {
        id: "integrations.view",
        label: "View Integrations",
        description: "Browse connected apps and integration statuses.",
      },
      {
        id: "integrations.whatsapp.manage",
        label: "Manage WhatsApp Accounts",
        description: "Configure Meta WABA portfolios and phone numbers.",
        sensitive: true,
      },
      {
        id: "integrations.api.view",
        label: "View API Credentials & Logs",
        description: "Inspect API keys, usage counts, and REST gateway request logs.",
      },
      {
        id: "integrations.api.manage",
        label: "Manage API Credentials",
        description: "Create, rotate, and revoke developer API keys.",
        sensitive: true,
      },
      {
        id: "integrations.webhooks.view",
        label: "View Webhooks & Deliveries",
        description: "Inspect webhook endpoints and delivery attempt logs.",
      },
      {
        id: "integrations.webhooks.manage",
        label: "Manage Webhooks",
        description: "Configure webhook endpoints, subscriptions, secrets, and replay deliveries.",
        sensitive: true,
      },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    permissions: [
      {
        id: "reports.analytics.view",
        label: "View Analytics",
        description: "Access campaign, message, and engagement analytics.",
      },
      {
        id: "reports.export",
        label: "Export Reports",
        description: "Download CSV analytics and audit reports.",
      },
      {
        id: "reports.team.view",
        label: "View Team Performance",
        description: "Access agent workload and SLA metrics.",
      },
    ],
  },
] as const;

export const ALL_PERMISSION_IDS: readonly string[] =
  PERMISSION_CATEGORIES.flatMap((c) => c.permissions.map((p) => p.id));

/**
 * Critical permissions that the currently logged-in Admin cannot revoke from
 * their own Admin role to prevent accidental workspace lockout.
 */
export const CRITICAL_SELF_LOCK_PERMISSIONS: readonly string[] = [
  "team.view",
  "team.roles.manage",
  "dashboard.overview.view",
];

