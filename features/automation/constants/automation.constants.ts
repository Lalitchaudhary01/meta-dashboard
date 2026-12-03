import type { CanonicalTriggerType } from "@/server/queue/workflow-execution.service";

export const WORKFLOW_TRIGGERS: ReadonlyArray<{
  code: CanonicalTriggerType;
  label: string;
  description: string;
}> = [
  {
    code: "INBOUND_MESSAGE_RECEIVED",
    label: "Incoming WhatsApp Message",
    description: "Fires when a Meta Cloud API webhook delivers an inbound contact message.",
  },
  {
    code: "CONTACT_CREATED",
    label: "New Contact Created",
    description: "Fires when a new contact is saved in the organization directory.",
  },
  {
    code: "CONTACT_UPDATED",
    label: "Contact Updated",
    description: "Fires when contact attributes or consent status change.",
  },
  {
    code: "CONTACT_TAG_ADDED",
    label: "Contact Tag Added",
    description: "Fires when a CRM tag is attached to a contact.",
  },
  {
    code: "CONTACT_GROUP_ADDED",
    label: "Contact Added to Group",
    description: "Fires when a contact is added to a static contact group.",
  },
  {
    code: "CONVERSATION_ASSIGNED",
    label: "Conversation Assigned",
    description: "Fires when an inbox thread is routed to an employee.",
  },
  {
    code: "CONVERSATION_STATUS_CHANGED",
    label: "Conversation Status Changed",
    description: "Fires when a thread transitions OPEN, CLOSED, or ARCHIVED.",
  },
  {
    code: "CAMPAIGN_COMPLETED",
    label: "Campaign Completed",
    description: "Fires after asynchronous campaign delivery completes.",
  },
  {
    code: "SCHEDULED_TIME_TRIGGER",
    label: "Scheduled Time",
    description: "Executes workflow sequence for scheduled time triggers.",
  },
];

export const WORKFLOW_CONDITIONS: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  { code: "CONTACT_TAG", label: "Contact Tag" },
  { code: "CONTACT_GROUP", label: "Contact Group" },
  { code: "LEAD_STATUS", label: "Customer / Lead Status" },
  { code: "CUSTOM_FIELD", label: "Custom Contact Field" },
  { code: "CONVERSATION_STATUS", label: "Conversation Status" },
  { code: "MESSAGE_CONTENT", label: "Message Contains Keyword" },
  { code: "TIME_WINDOW", label: "Business Hours" },
  { code: "OPT_IN_STATUS", label: "Opt-in Status" },
];

export const WORKFLOW_ACTIONS: ReadonlyArray<{
  code: string;
  label: string;
  kind: "action" | "delay";
}> = [
  { code: "SEND_WHATSAPP_TEMPLATE", label: "Send WhatsApp Template", kind: "action" },
  { code: "SEND_TEXT_MESSAGE", label: "Send Text Message (24h Window)", kind: "action" },
  { code: "ADD_CONTACT_TAG", label: "Add Contact Tag", kind: "action" },
  { code: "REMOVE_CONTACT_TAG", label: "Remove Contact Tag", kind: "action" },
  { code: "ADD_CONTACT_TO_GROUP", label: "Add Contact to Group", kind: "action" },
  { code: "ASSIGN_CONVERSATION", label: "Assign Conversation", kind: "action" },
  { code: "UPDATE_CONVERSATION_STATUS", label: "Update Conversation Status", kind: "action" },
  { code: "WAIT", label: "Wait / Delay", kind: "delay" },
  { code: "INTERNAL_NOTIFICATION", label: "Internal Notification", kind: "action" },
];
