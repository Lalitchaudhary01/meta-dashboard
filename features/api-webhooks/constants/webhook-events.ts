import { z } from "zod";

export const CONNECTFLOW_WEBHOOK_EVENT_CATALOG = [
  {
    id: "contact.created",
    category: "Contacts",
    description: "Fired when a new contact is added or imported into the workspace.",
  },
  {
    id: "contact.updated",
    category: "Contacts",
    description: "Fired when contact attributes, tags, or opt-in consent change.",
  },
  {
    id: "contact.deleted",
    category: "Contacts",
    description: "Fired when a contact is soft-deleted from the workspace.",
  },
  {
    id: "message.received",
    category: "Messaging",
    description: "Fired when an inbound WhatsApp message arrives from a customer.",
  },
  {
    id: "message.sent",
    category: "Messaging",
    description: "Fired when Meta Cloud API accepts an outbound WhatsApp message.",
  },
  {
    id: "message.delivered",
    category: "Messaging",
    description: "Fired when Meta delivers an outbound message to the recipient device.",
  },
  {
    id: "message.read",
    category: "Messaging",
    description: "Fired when the recipient opens and reads an outbound message.",
  },
  {
    id: "message.failed",
    category: "Messaging",
    description: "Fired when outbound message dispatch or Meta delivery fails.",
  },
  {
    id: "conversation.created",
    category: "Inbox",
    description: "Fired when a new customer conversation thread is opened.",
  },
  {
    id: "conversation.updated",
    category: "Inbox",
    description: "Fired when conversation status or agent assignment changes.",
  },
  {
    id: "campaign.started",
    category: "Campaigns",
    description: "Fired when a campaign begins processing and dispatching recipients.",
  },
  {
    id: "campaign.completed",
    category: "Campaigns",
    description: "Fired when all queued campaign recipients finish processing.",
  },
  {
    id: "campaign.failed",
    category: "Campaigns",
    description: "Fired when a campaign execution transitions to FAILED.",
  },
  {
    id: "template.status_updated",
    category: "Templates",
    description: "Fired when a WhatsApp message template changes approval status.",
  },
  {
    id: "subscription.updated",
    category: "Billing",
    description: "Fired when workspace subscription plan or billing state updates.",
  },
  {
    id: "payment.succeeded",
    category: "Billing",
    description: "Fired when a subscription checkout or renewal payment succeeds.",
  },
  {
    id: "payment.failed",
    category: "Billing",
    description: "Fired when an invoice charge or renewal payment fails.",
  },
] as const;

export type ConnectFlowWebhookEventId =
  | (typeof CONNECTFLOW_WEBHOOK_EVENT_CATALOG)[number]["id"]
  | "webhook.test";

export const ALL_WEBHOOK_EVENT_IDS: readonly ConnectFlowWebhookEventId[] = [
  ...CONNECTFLOW_WEBHOOK_EVENT_CATALOG.map((e) => e.id),
  "webhook.test",
];

export const CONNECTFLOW_API_SCOPES = [
  {
    id: "contacts.read",
    label: "contacts.read",
    description: "List and retrieve CRM contacts and contact groups.",
  },
  {
    id: "contacts.write",
    label: "contacts.write",
    description: "Create, update, and delete workspace contacts.",
  },
  {
    id: "templates.read",
    label: "templates.read",
    description: "List and retrieve Meta-approved WhatsApp message templates.",
  },
  {
    id: "conversations.read",
    label: "conversations.read",
    description: "List and retrieve customer conversation threads.",
  },
  {
    id: "messages.send",
    label: "messages.send",
    description: "Send WhatsApp text, media, and template messages via Cloud API.",
  },
  {
    id: "campaigns.read",
    label: "campaigns.read",
    description: "List and inspect broadcast campaign metadata and metrics.",
  },
  {
    id: "reports.read",
    label: "reports.read",
    description: "Inspect API usage metrics and analytical summaries.",
  },
  {
    id: "webhooks.manage",
    label: "webhooks.manage",
    description: "Read webhook endpoints and trigger authorized delivery APIs.",
  },
] as const;

export type ConnectFlowApiScope = (typeof CONNECTFLOW_API_SCOPES)[number]["id"];

export const ALL_CONNECTFLOW_API_SCOPES: readonly string[] =
  CONNECTFLOW_API_SCOPES.map((s) => s.id);

export const webhookEventDataSchema = z.record(z.string(), z.unknown());

export const CONNECTFLOW_API_VERSION = "v1";
export const API_KEY_PREFIX = "cf_live";
export const WEBHOOK_SECRET_PREFIX = "whsec";
export const WEBHOOK_TIMEOUT_MS = 10_000;
export const WEBHOOK_MAX_ATTEMPTS = 5;
export const WEBHOOK_MAX_RESPONSE_SNIPPET_CHARS = 1024;
export const WEBHOOK_AUTO_DISABLE_THRESHOLD = 10;
