"use client";

import { useSyncExternalStore } from "react";
import { addContactsToGroupAction } from "@/features/contact-groups/actions/add-contacts-to-group.action";
import { createContactGroupAction } from "@/features/contact-groups/actions/create-group.action";
import { deleteContactGroupAction } from "@/features/contact-groups/actions/delete-group.action";
import { removeContactFromGroupAction } from "@/features/contact-groups/actions/remove-contacts-from-group.action";
import { bulkDeleteContactsAction } from "@/features/contacts/actions/bulk-delete-contacts.action";
import { createContactAction } from "@/features/contacts/actions/create-contact.action";
import { importContactsAction } from "@/features/contacts/actions/import-contacts.action";
import {
  addContactNoteAction,
  bulkAssignTagAction,
  updateContactAction,
} from "@/features/contacts/actions/update-contact.action";
import { cancelCampaignAction } from "@/features/campaigns/actions/cancel-campaign.action";
import { createCampaignAction } from "@/features/campaigns/actions/create-campaign.action";
import { duplicateCampaignAction } from "@/features/campaigns/actions/duplicate-campaign.action";
import { pauseCampaignAction } from "@/features/campaigns/actions/pause-campaign.action";
import { resumeCampaignAction } from "@/features/campaigns/actions/resume-campaign.action";
import { startCampaignAction } from "@/features/campaigns/actions/start-campaign.action";
import { assignConversationAction } from "@/features/conversations/actions/assign-conversation.action";
import { markConversationReadAction } from "@/features/conversations/actions/mark-conversation-read.action";
import { openOrCreateConversationAction } from "@/features/inbox/actions/inbox.action";
import { updateConversationStatusAction } from "@/features/conversations/actions/update-conversation-status.action";
import { updateIntegrationAction } from "@/features/integrations/actions/integration.action";
import { sendMessageAction } from "@/features/inbox/actions/message.action";
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  updateNotificationPreferencesAction,
} from "@/features/notifications/actions/notification.action";
import { createRoleAction, updateRolePermissionsAction } from "@/features/roles-permissions/actions/role.action";
import { cancelScheduledMessageAction } from "@/features/scheduled-messages/actions/cancel-scheduled-message.action";
import { createScheduledMessageAction } from "@/features/scheduled-messages/actions/create-scheduled-message.action";
import {
  disableTwoFactorAction,
  enableTwoFactorAction,
  revokeOtherUserSessionsAction,
  revokeUserSessionAction,
  toggleLoginVerificationAction,
  updateSecurityEmailAction,
} from "@/features/security/actions/security.action";
import {
  updateBusinessInformationSettingsAction,
  updateMessagingSettingsAction,
  updateRegionalSettingsAction,
  updateWorkspacePrefsAction,
  updateWorkspaceProfileSettingsAction,
} from "@/features/general-settings/actions/settings.action";
import {
  bulkUpdateMemberRoleAction,
  inviteMemberAction,
  removeMemberAction,
  updateMemberAction,
} from "@/features/team-members/actions/team.action";
import { createTemplateAction } from "@/features/templates/actions/create-template.action";
import { deleteTemplateAction } from "@/features/templates/actions/delete-template.action";
import { duplicateTemplateAction } from "@/features/templates/actions/duplicate-template.action";
import { updateTemplateAction } from "@/features/templates/actions/update-template.action";
import { activateWorkflowAction } from "@/features/automation/actions/activate-workflow.action";
import { createWorkflowAction } from "@/features/automation/actions/create-workflow.action";
import { deactivateWorkflowAction } from "@/features/automation/actions/deactivate-workflow.action";
import { deleteWorkflowAction } from "@/features/automation/actions/delete-workflow.action";
import { updateWorkflowAction } from "@/features/automation/actions/update-workflow.action";
import { createApiKeyAction, revokeApiKeyAction } from "@/features/api-webhooks/actions/api-key.action";
import { updateBillingProfileAction } from "@/features/billing/actions/update-billing-profile.action";
import { updateUsageAlertsAction } from "@/features/billing/actions/update-usage-alerts.action";
import {
  deleteWebhookAction,
  upsertWebhookAction,
} from "@/features/api-webhooks/actions/webhook.action";
import { createWhatsAppAccountAction } from "@/features/whatsapp-accounts/actions/create-whatsapp-account.action";
import { updateWhatsAppAccountAction } from "@/features/whatsapp-accounts/actions/update-whatsapp-account.action";
import type { ActionResult } from "@/types/api";
import {
  CURRENT_AGENT,
  INITIAL_CAMPAIGNS,
  INITIAL_CONTACTS,
  INITIAL_GROUPS,
  INITIAL_CONVERSATIONS,
} from "@/config/crm-demo-data";
import {
  INITIAL_EXECUTION_LOGS,
  INITIAL_SCHEDULED_MESSAGES,
  INITIAL_TEMPLATES,
  INITIAL_WORKFLOWS,
} from "@/config/modules-demo-data";
import {
  INITIAL_API_KEYS,
  INITIAL_API_LOGS,
  INITIAL_AUDIT_LOGS,
  INITIAL_INTEGRATIONS,
  INITIAL_ROLES,
  INITIAL_TEAM_MEMBERS,
  INITIAL_WEBHOOKS,
  INITIAL_WHATSAPP_ACCOUNTS,
} from "@/config/admin-demo-data";
import {
  INITIAL_BILLING_INFO,
  INITIAL_NOTIFICATION_HISTORY,
  INITIAL_NOTIFICATION_PREFS,
  INITIAL_SAMPLE_INVOICES,
  INITIAL_SECURITY_STATE,
  INITIAL_USAGE_ALERTS,
  INITIAL_USAGE_HISTORY,
  INITIAL_WORKSPACE_SETTINGS,
} from "@/config/settings-demo-data";
import type {
  Campaign,
  CampaignStatus,
  Contact,
  ContactGroup,
  Conversation,
  ConversationStatus,
  InboxMessage,
  MessageAttachment,
} from "@/types/crm";
import type {
  AutomationWorkflow,
  ManagedTemplate,
  ScheduledMessage,
  ScheduledMessageStatus,
  WorkflowExecutionLog,
  WorkflowStatus,
} from "@/types/modules";
import type {
  ApiRequestLog,
  AuditLogEntry,
  DeveloperApiKey,
  DeveloperWebhook,
  TeamMember,
  WhatsAppBusinessAccount,
  WorkspaceIntegration,
  WorkspaceRole,
} from "@/types/admin";
import type {
  BillingInfoSettings,
  BillingSampleInvoice,
  BillingUsageHistoryEntry,
  NotificationHistoryItem,
  NotificationPreferencesState,
  SecurityState,
  UsageAlertsConfig,
  WorkspaceSettingsState,
} from "@/types/settings";

export interface CrmStoreState {
  contacts: Contact[];
  groups: ContactGroup[];
  conversations: Conversation[];
  campaigns: Campaign[];
  templates: ManagedTemplate[];
  workflows: AutomationWorkflow[];
  executionLogs: WorkflowExecutionLog[];
  scheduledMessages: ScheduledMessage[];
  teamMembers: TeamMember[];
  roles: WorkspaceRole[];
  auditLogs: AuditLogEntry[];
  whatsappAccounts: WhatsAppBusinessAccount[];
  integrations: WorkspaceIntegration[];
  apiKeys: DeveloperApiKey[];
  webhooks: DeveloperWebhook[];
  apiLogs: ApiRequestLog[];
  workspaceSettings: WorkspaceSettingsState;
  notificationPrefs: NotificationPreferencesState;
  notificationHistory: NotificationHistoryItem[];
  usageHistory: BillingUsageHistoryEntry[];
  billingInfo: BillingInfoSettings;
  sampleInvoices: BillingSampleInvoice[];
  usageAlerts: UsageAlertsConfig;
  security: SecurityState;
}

const STORAGE_KEY = "connectflow.crm.demo-store.v1";
const STORE_EVENT = "connectflow:crm-store-change";

const INITIAL_STATE: CrmStoreState = {
  contacts: [...INITIAL_CONTACTS],
  groups: [...INITIAL_GROUPS],
  conversations: [...INITIAL_CONVERSATIONS],
  campaigns: [...INITIAL_CAMPAIGNS],
  templates: [...INITIAL_TEMPLATES],
  workflows: [...INITIAL_WORKFLOWS],
  executionLogs: [...INITIAL_EXECUTION_LOGS],
  scheduledMessages: [...INITIAL_SCHEDULED_MESSAGES],
  teamMembers: [...INITIAL_TEAM_MEMBERS],
  roles: [...INITIAL_ROLES],
  auditLogs: [...INITIAL_AUDIT_LOGS],
  whatsappAccounts: [...INITIAL_WHATSAPP_ACCOUNTS],
  integrations: [...INITIAL_INTEGRATIONS],
  apiKeys: [...INITIAL_API_KEYS],
  webhooks: [...INITIAL_WEBHOOKS],
  apiLogs: [...INITIAL_API_LOGS],
  workspaceSettings: INITIAL_WORKSPACE_SETTINGS,
  notificationPrefs: INITIAL_NOTIFICATION_PREFS,
  notificationHistory: [...INITIAL_NOTIFICATION_HISTORY],
  usageHistory: [...INITIAL_USAGE_HISTORY],
  billingInfo: INITIAL_BILLING_INFO,
  sampleInvoices: [...INITIAL_SAMPLE_INVOICES],
  usageAlerts: INITIAL_USAGE_ALERTS,
  security: INITIAL_SECURITY_STATE,
};

let clientCache: CrmStoreState | null = null;
let databaseBackedMode = false;

export function isCrmDatabaseBacked(): boolean {
  return databaseBackedMode;
}

export function hydrateCrmStoreFromServer(
  serverState: CrmStoreState | null,
  isDbBacked: boolean
): void {
  databaseBackedMode = isDbBacked;
  if (isDbBacked && serverState) {
    clientCache = serverState;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(STORE_EVENT));
    }
  }
}

function dispatchToServer<T>(
  runner: () => Promise<ActionResult<T>>
): void {
  if (!databaseBackedMode) return;
  void runner().catch((err) => {
    console.error("Server mutation error:", err);
  });
}

function loadClientState(): CrmStoreState {
  if (clientCache) return clientCache;
  if (typeof window === "undefined" || databaseBackedMode) return INITIAL_STATE;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CrmStoreState>;
      if (
        Array.isArray(parsed.contacts) &&
        Array.isArray(parsed.groups) &&
        Array.isArray(parsed.conversations) &&
        Array.isArray(parsed.campaigns)
      ) {
        clientCache = {
          contacts: parsed.contacts,
          groups: parsed.groups,
          conversations: parsed.conversations,
          campaigns: parsed.campaigns,
          templates: Array.isArray(parsed.templates)
            ? parsed.templates
            : [...INITIAL_TEMPLATES],
          workflows: Array.isArray(parsed.workflows)
            ? parsed.workflows
            : [...INITIAL_WORKFLOWS],
          executionLogs: Array.isArray(parsed.executionLogs)
            ? parsed.executionLogs
            : [...INITIAL_EXECUTION_LOGS],
          scheduledMessages: Array.isArray(parsed.scheduledMessages)
            ? parsed.scheduledMessages
            : [...INITIAL_SCHEDULED_MESSAGES],
          teamMembers: Array.isArray(parsed.teamMembers)
            ? parsed.teamMembers
            : [...INITIAL_TEAM_MEMBERS],
          roles: Array.isArray(parsed.roles) ? parsed.roles : [...INITIAL_ROLES],
          auditLogs: Array.isArray(parsed.auditLogs)
            ? parsed.auditLogs
            : [...INITIAL_AUDIT_LOGS],
          whatsappAccounts: Array.isArray(parsed.whatsappAccounts)
            ? parsed.whatsappAccounts
            : [...INITIAL_WHATSAPP_ACCOUNTS],
          integrations: Array.isArray(parsed.integrations)
            ? parsed.integrations
            : [...INITIAL_INTEGRATIONS],
          apiKeys: Array.isArray(parsed.apiKeys)
            ? parsed.apiKeys
            : [...INITIAL_API_KEYS],
          webhooks: Array.isArray(parsed.webhooks)
            ? parsed.webhooks
            : [...INITIAL_WEBHOOKS],
          apiLogs: Array.isArray(parsed.apiLogs)
            ? parsed.apiLogs
            : [...INITIAL_API_LOGS],
          workspaceSettings: parsed.workspaceSettings
            ? {
                profile: {
                  ...INITIAL_WORKSPACE_SETTINGS.profile,
                  ...parsed.workspaceSettings.profile,
                },
                business: {
                  ...INITIAL_WORKSPACE_SETTINGS.business,
                  ...parsed.workspaceSettings.business,
                },
                regional: {
                  ...INITIAL_WORKSPACE_SETTINGS.regional,
                  ...parsed.workspaceSettings.regional,
                },
                messaging: {
                  ...INITIAL_WORKSPACE_SETTINGS.messaging,
                  ...parsed.workspaceSettings.messaging,
                },
                workspacePrefs: {
                  ...INITIAL_WORKSPACE_SETTINGS.workspacePrefs,
                  ...parsed.workspaceSettings.workspacePrefs,
                },
              }
            : INITIAL_WORKSPACE_SETTINGS,
          notificationPrefs: parsed.notificationPrefs
            ? {
                email: {
                  ...INITIAL_NOTIFICATION_PREFS.email,
                  ...parsed.notificationPrefs.email,
                },
                inApp: {
                  ...INITIAL_NOTIFICATION_PREFS.inApp,
                  ...parsed.notificationPrefs.inApp,
                },
                whatsapp: {
                  ...INITIAL_NOTIFICATION_PREFS.whatsapp,
                  ...parsed.notificationPrefs.whatsapp,
                },
                controls: {
                  ...INITIAL_NOTIFICATION_PREFS.controls,
                  ...parsed.notificationPrefs.controls,
                },
              }
            : INITIAL_NOTIFICATION_PREFS,
          notificationHistory: Array.isArray(parsed.notificationHistory)
            ? parsed.notificationHistory
            : [...INITIAL_NOTIFICATION_HISTORY],
          usageHistory: Array.isArray(parsed.usageHistory)
            ? parsed.usageHistory
            : [...INITIAL_USAGE_HISTORY],
          billingInfo: parsed.billingInfo
            ? { ...INITIAL_BILLING_INFO, ...parsed.billingInfo }
            : INITIAL_BILLING_INFO,
          sampleInvoices: Array.isArray(parsed.sampleInvoices)
            ? parsed.sampleInvoices
            : [...INITIAL_SAMPLE_INVOICES],
          usageAlerts: parsed.usageAlerts
            ? { ...INITIAL_USAGE_ALERTS, ...parsed.usageAlerts }
            : INITIAL_USAGE_ALERTS,
          security: parsed.security
            ? {
                ...INITIAL_SECURITY_STATE,
                ...parsed.security,
                sessions: Array.isArray(parsed.security.sessions)
                  ? parsed.security.sessions
                  : INITIAL_SECURITY_STATE.sessions,
                loginHistory: Array.isArray(parsed.security.loginHistory)
                  ? parsed.security.loginHistory
                  : INITIAL_SECURITY_STATE.loginHistory,
                securityActivity: Array.isArray(
                  parsed.security.securityActivity
                )
                  ? parsed.security.securityActivity
                  : INITIAL_SECURITY_STATE.securityActivity,
              }
            : INITIAL_SECURITY_STATE,
        };
        return clientCache;
      }
    }
  } catch {
    // Fall back to initial seeded demo dataset.
  }

  clientCache = INITIAL_STATE;
  return clientCache;
}

function commitState(updater: (prev: CrmStoreState) => CrmStoreState): void {
  const next = updater(loadClientState());
  clientCache = next;
  if (typeof window !== "undefined") {
    if (!databaseBackedMode) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors in restricted browsing contexts.
      }
    }
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

function subscribe(callback: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      clientCache = null;
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(STORE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(STORE_EVENT, callback);
  };
}

function getServerSnapshot(): CrmStoreState {
  return INITIAL_STATE;
}

export function useCrmState(): CrmStoreState {
  return useSyncExternalStore(subscribe, loadClientState, getServerSnapshot);
}

function todayIsoDate(): string {
  return "2026-12-02";
}

function currentTimeLabel(): string {
  const now = new Date();
  return now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const crmActions = {
  // --- Contacts ---
  addContact(
    input: Omit<
      Contact,
      "id" | "createdAt" | "lastInteractionAt" | "optInUpdatedAt" | "notes" | "activities"
    > & { initialNote?: string }
  ): Contact {
    const id = `cnt-${Date.now()}`;
    const today = todayIsoDate();
    const { initialNote, ...rest } = input;
    const newContact: Contact = {
      ...rest,
      id,
      createdAt: today,
      lastInteractionAt: today,
      optInUpdatedAt: today,
      notes: initialNote
        ? [
            {
              id: `note-${Date.now()}`,
              author: CURRENT_AGENT,
              content: initialNote,
              createdAt: `${today} ${currentTimeLabel()}`,
            },
          ]
        : [],
      activities: [
        {
          id: `act-${Date.now()}`,
          title: "Contact created",
          description: `Added to directory (${rest.optInSource}).`,
          timestamp: "Just now",
          type: "opt_in",
        },
      ],
    };

    commitState((prev) => ({
      ...prev,
      contacts: [newContact, ...prev.contacts],
      groups: prev.groups.map((grp) =>
        rest.groupIds.includes(grp.id) && grp.type === "static"
          ? {
              ...grp,
              memberIds: Array.from(new Set([...grp.memberIds, id])),
              updatedAt: today,
            }
          : grp
      ),
    }));

    dispatchToServer(() =>
      createContactAction({
        name: rest.name,
        countryCode: rest.countryCode,
        phone: rest.phone,
        email: rest.email,
        company: rest.company,
        city: rest.city,
        country: rest.country,
        tagsText: rest.tags.join(", "),
        groupIds: rest.groupIds,
        optInStatus: rest.optInStatus,
        optInSource: rest.optInSource,
        notes: initialNote ?? "",
        leadStatus: rest.leadStatus,
      })
    );

    return newContact;
  },

  importContactsBatch(contactsToImport: Omit<Contact, "id">[]): number {
    if (contactsToImport.length === 0) return 0;
    const created: Contact[] = contactsToImport.map((item, idx) => ({
      ...item,
      id: `cnt-imp-${Date.now()}-${idx}`,
    }));

    commitState((prev) => ({
      ...prev,
      contacts: [...created, ...prev.contacts],
    }));

    dispatchToServer(() =>
      importContactsAction({
        fileName: "csv-import.csv",
        optInDefault: "pending",
        rows: contactsToImport.map((c) => ({
          name: c.name,
          countryCode: c.countryCode,
          phone: c.phone,
          email: c.email,
          company: c.company,
          city: c.city,
          country: c.country,
        })),
      })
    );

    return created.length;
  },

  updateContact(id: string, patch: Partial<Contact>): void {
    commitState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));

    dispatchToServer(() =>
      updateContactAction({
        id,
        name: patch.name,
        countryCode: patch.countryCode,
        phone: patch.phone,
        email: patch.email,
        company: patch.company,
        city: patch.city,
        country: patch.country,
        optInStatus: patch.optInStatus,
        optInSource: patch.optInSource,
        leadStatus: patch.leadStatus,
      })
    );
  },

  deleteContacts(ids: readonly string[]): void {
    const idSet = new Set(ids);
    commitState((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => !idSet.has(c.id)),
      groups: prev.groups.map((g) => ({
        ...g,
        memberIds: g.memberIds.filter((m) => !idSet.has(m)),
      })),
    }));

    dispatchToServer(() => bulkDeleteContactsAction({ contactIds: [...ids] }));
  },

  bulkAssignTag(contactIds: readonly string[], tag: string): void {
    const clean = tag.trim();
    if (!clean) return;
    const idSet = new Set(contactIds);
    commitState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        idSet.has(c.id) && !c.tags.includes(clean)
          ? { ...c, tags: [...c.tags, clean] }
          : c
      ),
    }));

    dispatchToServer(() =>
      bulkAssignTagAction({ contactIds: [...contactIds], tagName: clean })
    );
  },

  bulkAddToGroup(contactIds: readonly string[], groupId: string): void {
    const idSet = new Set(contactIds);
    const today = todayIsoDate();
    commitState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        idSet.has(c.id) && !c.groupIds.includes(groupId)
          ? { ...c, groupIds: [...c.groupIds, groupId] }
          : c
      ),
      groups: prev.groups.map((g) =>
        g.id === groupId && g.type === "static"
          ? {
              ...g,
              memberIds: Array.from(new Set([...g.memberIds, ...contactIds])),
              updatedAt: today,
            }
          : g
      ),
    }));

    dispatchToServer(() =>
      addContactsToGroupAction({ groupId, contactIds: [...contactIds] })
    );
  },

  addContactNote(contactId: string, content: string): void {
    const clean = content.trim();
    if (!clean) return;
    const noteId = `note-${Date.now()}`;
    const stamp = `${todayIsoDate()} ${currentTimeLabel()}`;
    commitState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        c.id === contactId
          ? {
              ...c,
              notes: [
                {
                  id: noteId,
                  author: CURRENT_AGENT,
                  content: clean,
                  createdAt: stamp,
                },
                ...c.notes,
              ],
              activities: [
                {
                  id: `act-${Date.now()}`,
                  title: "Internal note added",
                  description: clean,
                  timestamp: "Just now",
                  type: "note",
                },
                ...c.activities,
              ],
            }
          : c
      ),
    }));

    dispatchToServer(() => addContactNoteAction({ contactId, content: clean }));
  },

  // --- Groups ---
  createGroup(
    input: Omit<
      ContactGroup,
      "id" | "createdBy" | "createdAt" | "updatedAt" | "growthPercent" | "activities"
    >
  ): ContactGroup {
    const id = `grp-${Date.now()}`;
    const today = todayIsoDate();
    const newGroup: ContactGroup = {
      ...input,
      id,
      createdBy: CURRENT_AGENT,
      createdAt: today,
      updatedAt: today,
      growthPercent: 0,
      activities: [
        {
          id: `ga-${Date.now()}`,
          title:
            input.type === "dynamic" ? "Dynamic segment created" : "Group created",
          description: `Created by ${CURRENT_AGENT}.`,
          timestamp: "Just now",
        },
      ],
    };

    const memberSet = new Set(input.memberIds);
    commitState((prev) => ({
      ...prev,
      groups: [newGroup, ...prev.groups],
      contacts:
        input.type === "static"
          ? prev.contacts.map((c) =>
              memberSet.has(c.id) && !c.groupIds.includes(id)
                ? { ...c, groupIds: [...c.groupIds, id] }
                : c
            )
          : prev.contacts,
    }));

    dispatchToServer(() =>
      createContactGroupAction({
        name: input.name,
        description: input.description,
        color: input.color,
        type: input.type,
        memberIds: input.memberIds,
        tagsText: input.tags.join(", "),
        segment: input.segment,
      })
    );

    return newGroup;
  },

  updateGroup(id: string, patch: Partial<ContactGroup>): void {
    const today = todayIsoDate();
    commitState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === id ? { ...g, ...patch, updatedAt: today } : g
      ),
    }));
  },

  deleteGroup(id: string): void {
    commitState((prev) => ({
      ...prev,
      groups: prev.groups.filter((g) => g.id !== id),
      contacts: prev.contacts.map((c) => ({
        ...c,
        groupIds: c.groupIds.filter((gid) => gid !== id),
      })),
    }));
    dispatchToServer(() => deleteContactGroupAction({ groupId: id }));
  },

  addMembersToGroup(groupId: string, contactIds: readonly string[]): void {
    const today = todayIsoDate();
    const idSet = new Set(contactIds);
    commitState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              memberIds: Array.from(new Set([...g.memberIds, ...contactIds])),
              updatedAt: today,
              activities: [
                {
                  id: `ga-${Date.now()}`,
                  title: `${contactIds.length} member(s) added`,
                  description: `Updated by ${CURRENT_AGENT}.`,
                  timestamp: "Just now",
                },
                ...g.activities,
              ],
            }
          : g
      ),
      contacts: prev.contacts.map((c) =>
        idSet.has(c.id) && !c.groupIds.includes(groupId)
          ? { ...c, groupIds: [...c.groupIds, groupId] }
          : c
      ),
    }));
    dispatchToServer(() =>
      addContactsToGroupAction({ groupId, contactIds: [...contactIds] })
    );
  },

  removeMemberFromGroup(groupId: string, contactId: string): void {
    const today = todayIsoDate();
    commitState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              memberIds: g.memberIds.filter((id) => id !== contactId),
              updatedAt: today,
            }
          : g
      ),
      contacts: prev.contacts.map((c) =>
        c.id === contactId
          ? { ...c, groupIds: c.groupIds.filter((gid) => gid !== groupId) }
          : c
      ),
    }));
    dispatchToServer(() =>
      removeContactFromGroupAction({ groupId, contactId })
    );
  },

  // --- Inbox ---
  upsertServerConversation(contactId: string, conversationId: string): string {
    const current = loadClientState();
    const existingById = current.conversations.find((c) => c.id === conversationId);
    if (existingById) {
      if (existingById.status === "archived") {
        commitState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === conversationId ? { ...c, status: "open" } : c
          ),
        }));
      }
      return existingById.id;
    }

    const newConv: Conversation = {
      id: conversationId,
      contactId,
      status: "open",
      priority: "normal",
      assignedTo: CURRENT_AGENT,
      unreadCount: 0,
      isOnline: false,
      lastSeenLabel: "Synced",
      lastCustomerMessageAt: new Date().toISOString(),
      lastMessagePreview: "Conversation opened",
      lastMessageTimeLabel: "Just now",
      messages: [],
    };
    commitState((prev) => ({
      ...prev,
      conversations: [newConv, ...prev.conversations],
    }));
    return conversationId;
  },

  async openOrCreateServerConversationForContact(
    contactId: string,
    actionRunner: (input: {
      contactId: string;
    }) => Promise<ActionResult<{ id: string }>> = openOrCreateConversationAction
  ): Promise<string> {
    if (!databaseBackedMode) {
      return crmActions.openOrCreateConversationForContact(contactId);
    }

    const res = await actionRunner({ contactId });
    if (!res.success || !res.data?.id) {
      throw new Error(res.error || "Failed to open WhatsApp conversation.");
    }

    return crmActions.upsertServerConversation(contactId, res.data.id);
  },

  openOrCreateConversationForContact(contactId: string): string {
    const current = loadClientState();
    const existing = current.conversations.find((c) => c.contactId === contactId);
    if (existing) {
      if (existing.status === "archived") {
        commitState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === existing.id ? { ...c, status: "open" } : c
          ),
        }));
      }
      return existing.id;
    }

    if (databaseBackedMode) {
      throw new Error(
        "Database-backed workspaces must await openOrCreateServerConversationForContact."
      );
    }

    const newId = `conv-${Date.now()}`;
    const newConv: Conversation = {
      id: newId,
      contactId,
      status: "open",
      priority: "normal",
      assignedTo: CURRENT_AGENT,
      unreadCount: 0,
      isOnline: false,
      lastSeenLabel: "Not connected (Demo)",
      lastCustomerMessageAt: "2026-11-28T09:00:00.000Z",
      lastMessagePreview: "No messages yet — select a template to start.",
      lastMessageTimeLabel: "Just now",
      messages: [],
    };
    commitState((prev) => ({
      ...prev,
      conversations: [newConv, ...prev.conversations],
    }));
    return newId;
  },

  markConversationRead(conversationId: string): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      ),
    }));
    dispatchToServer(() =>
      markConversationReadAction({ conversationId, unreadCount: 0 })
    );
  },

  markConversationUnread(conversationId: string): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, unreadCount: Math.max(1, c.unreadCount) }
          : c
      ),
    }));
    dispatchToServer(() =>
      markConversationReadAction({ conversationId, unreadCount: 1 })
    );
  },

  setConversationStatus(
    conversationId: string,
    status: ConversationStatus
  ): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, status } : c
      ),
    }));
    dispatchToServer(() =>
      updateConversationStatusAction({
        conversationId,
        status: status.toUpperCase() as "OPEN" | "CLOSED" | "ARCHIVED",
      })
    );
  },

  assignConversation(
    conversationId: string,
    agent: string | null,
    assignedToUserId?: string | null
  ): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, assignedTo: agent, assignedToId: assignedToUserId ?? null }
          : c
      ),
    }));
    dispatchToServer(() =>
      assignConversationAction({
        conversationId,
        assignedToUserId: assignedToUserId ?? null,
      })
    );
  },

  appendConversationMessage(conversationId: string, msg: InboxMessage): void {
    const preview =
      msg.text.trim() ||
      (msg.attachment ? `[${msg.attachment.type}] ${msg.attachment.fileName}` : "");
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              unreadCount: 0,
              lastMessagePreview: preview,
              lastMessageTimeLabel: msg.timestamp,
              messages: [...c.messages, msg],
            }
          : c
      ),
    }));
  },

  updateConversationMessage(
    conversationId: string,
    localOrServerId: string,
    patch: Partial<InboxMessage>
  ): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === localOrServerId ? { ...m, ...patch } : m
              ),
            }
          : c
      ),
    }));
  },

  appendConversationInternalNote(
    conversationId: string,
    note: {
      id: string;
      authorId?: string | null;
      authorName: string;
      content: string;
      createdAt: string;
    }
  ): void {
    commitState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              internalNotes: [note, ...(c.internalNotes ?? [])],
            }
          : c
      ),
    }));
  },

  sendDemoMessage(params: {
    conversationId: string;
    text: string;
    attachment?: MessageAttachment;
    templateName?: string;
    replyTo?: InboxMessage["replyTo"];
  }): void {
    const time = currentTimeLabel();
    const msg: InboxMessage = {
      id: `msg-${Date.now()}`,
      conversationId: params.conversationId,
      direction: "outbound",
      senderName: CURRENT_AGENT,
      text: params.text,
      timestamp: time,
      dateLabel: "Today",
      status: "queued",
      attachment: params.attachment,
      templateName: params.templateName,
      replyTo: params.replyTo,
    };

    this.appendConversationMessage(params.conversationId, msg);

    const current = loadClientState();
    const matchedTemplate = params.templateName
      ? current.templates.find((t) => t.name === params.templateName)
      : undefined;

    dispatchToServer(() =>
      sendMessageAction({
        conversationId: params.conversationId,
        type: params.templateName
          ? "TEMPLATE"
          : params.attachment
            ? (params.attachment.type.toUpperCase() as
                | "IMAGE"
                | "VIDEO"
                | "DOCUMENT"
                | "AUDIO")
            : "TEXT",
        text: params.text,
        templateId: matchedTemplate?.id,
      })
    );
  },

  // --- Campaigns ---
  replaceCampaigns(campaigns: Campaign[]): void {
    commitState((prev) => ({
      ...prev,
      campaigns,
    }));
  },

  createCampaign(campaign: Omit<Campaign, "id" | "createdAt">): Campaign {
    const newCampaign: Campaign = {
      ...campaign,
      id: `cmp-${Date.now()}`,
      createdAt: todayIsoDate(),
    };
    commitState((prev) => ({
      ...prev,
      campaigns: [newCampaign, ...prev.campaigns],
    }));

    dispatchToServer(() =>
      createCampaignAction({
        name: campaign.name,
        description: campaign.description,
        category: campaign.category.toUpperCase(),
        internalNotes: campaign.internalNotes,
        whatsappAccountId: campaign.whatsappAccountId ?? null,
        templateId: campaign.templateId,
        selectedContactIds: campaign.selectedContactIds,
        selectedGroupIds: campaign.selectedGroupIds,
        variableMappings: campaign.variableMappings,
        variableFallbacks: campaign.variableFallbacks ?? {},
        mode:
          campaign.status === "Scheduled"
            ? "later"
            : campaign.status === "Queued" ||
                campaign.status === "Processing" ||
                campaign.status === "Running"
              ? "now"
              : "draft",
        scheduledAt: campaign.scheduledAt,
        timezone: campaign.timezone,
      })
    );
    return newCampaign;
  },

  updateCampaignStatus(id: string, status: CampaignStatus): void {
    commitState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((cmp) =>
        cmp.id === id
          ? {
              ...cmp,
              status,
              activities: [
                {
                  id: `ca-${Date.now()}`,
                  title: `Status changed to ${status}`,
                  description: `Updated by ${CURRENT_AGENT}.`,
                  timestamp: "Just now",
                },
                ...cmp.activities,
              ],
            }
          : cmp
      ),
    }));

    if (status === "Cancelled") {
      dispatchToServer(() => cancelCampaignAction({ campaignId: id }));
    } else if (status === "Paused") {
      dispatchToServer(() => pauseCampaignAction({ campaignId: id }));
    } else if (status === "Queued" || status === "Running" || status === "Processing") {
      dispatchToServer(() => startCampaignAction({ campaignId: id }));
    } else if (status === "Scheduled") {
      dispatchToServer(() => resumeCampaignAction({ campaignId: id }));
    }
  },

  duplicateCampaign(id: string): Campaign | null {
    const current = loadClientState();
    const source = current.campaigns.find((c) => c.id === id);
    if (!source) return null;

    const copy: Campaign = {
      ...source,
      id: `cmp-${Date.now()}`,
      name: `${source.name} (Copy)`,
      status: "Draft",
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      createdAt: todayIsoDate(),
      recipients: [],
      activities: [
        {
          id: `ca-${Date.now()}`,
          title: "Campaign duplicated",
          description: `Duplicated from "${source.name}" as Draft.`,
          timestamp: "Just now",
        },
      ],
    };

    commitState((prev) => ({
      ...prev,
      campaigns: [copy, ...prev.campaigns],
    }));
    dispatchToServer(() => duplicateCampaignAction({ campaignId: id }));
    return copy;
  },

  // --- Message Templates ---
  replaceTemplates(templates: ManagedTemplate[]): void {
    commitState((prev) => ({
      ...prev,
      templates,
    }));
  },

  createTemplate(
    template: Omit<
      ManagedTemplate,
      "id" | "createdAt" | "updatedAt" | "sentCount" | "deliveredCount" | "readCount"
    >
  ): ManagedTemplate {
    const today = todayIsoDate();
    const created: ManagedTemplate = {
      ...template,
      id: `tpl-${Date.now()}`,
      createdAt: today,
      updatedAt: today,
      sentCount: 0,
      deliveredCount: 0,
      readCount: 0,
    };
    commitState((prev) => ({
      ...prev,
      templates: [created, ...prev.templates],
    }));
    dispatchToServer(() =>
      createTemplateAction({
        name: template.name,
        category: template.category,
        language: template.language,
        headerType: template.headerType,
        headerText: template.headerText ?? "",
        body: template.body,
        footer: template.footer ?? "",
        buttons: template.buttons,
        sampleValues: template.sampleValues,
        submitAfterCreate: false,
      })
    );
    return created;
  },

  updateTemplate(id: string, patch: Partial<ManagedTemplate>): void {
    const today = todayIsoDate();
    commitState((prev) => ({
      ...prev,
      templates: prev.templates.map((tpl) =>
        tpl.id === id ? { ...tpl, ...patch, updatedAt: today } : tpl
      ),
    }));
    dispatchToServer(() =>
      updateTemplateAction({
        id,
        name: patch.name,
        category: patch.category,
        language: patch.language,
        headerType: patch.headerType,
        headerText: patch.headerText,
        body: patch.body,
        footer: patch.footer,
        buttons: patch.buttons,
        sampleValues: patch.sampleValues,
      })
    );
  },

  duplicateTemplate(id: string): ManagedTemplate | null {
    const current = loadClientState();
    const source = current.templates.find((t) => t.id === id);
    if (!source) return null;
    const today = todayIsoDate();
    const copy: ManagedTemplate = {
      ...source,
      id: `tpl-${Date.now()}`,
      name: `${source.name}_copy`,
      status: "Draft",
      createdAt: today,
      updatedAt: today,
      approvalNote: "Duplicated draft — ready for editing.",
      sentCount: 0,
      deliveredCount: 0,
      readCount: 0,
    };
    commitState((prev) => ({
      ...prev,
      templates: [copy, ...prev.templates],
    }));
    dispatchToServer(() => duplicateTemplateAction({ id }));
    return copy;
  },

  deleteTemplate(id: string): void {
    commitState((prev) => ({
      ...prev,
      templates: prev.templates.filter((t) => t.id !== id),
    }));
    dispatchToServer(() => deleteTemplateAction({ id }));
  },

  // --- Automation Workflows ---
  createWorkflow(
    input: Omit<
      AutomationWorkflow,
      "id" | "executions" | "successCount" | "failureCount" | "successRate" | "updatedAt"
    >
  ): AutomationWorkflow {
    const created: AutomationWorkflow = {
      ...input,
      id: `wf-${Date.now()}`,
      executions: 0,
      successCount: 0,
      failureCount: 0,
      successRate: 0,
      updatedAt: todayIsoDate(),
    };
    commitState((prev) => ({
      ...prev,
      workflows: [created, ...prev.workflows],
    }));
    dispatchToServer(() =>
      createWorkflowAction({
        name: input.name,
        description: input.description,
        triggerType: input.triggerLabel,
        nodes: input.nodes,
      })
    );
    return created;
  },

  updateWorkflow(id: string, patch: Partial<AutomationWorkflow>): void {
    commitState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((wf) =>
        wf.id === id ? { ...wf, ...patch, updatedAt: todayIsoDate() } : wf
      ),
    }));
    if (patch.nodes || patch.name || patch.description) {
      dispatchToServer(() =>
        updateWorkflowAction({
          workflowId: id,
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          ...(patch.nodes ? { nodes: patch.nodes } : {}),
        })
      );
    }
  },

  toggleWorkflowStatus(id: string): WorkflowStatus | null {
    let nextStatus: WorkflowStatus | null = null;
    commitState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((wf) => {
        if (wf.id !== id) return wf;
        nextStatus = wf.status === "Active" ? "Paused" : "Active";
        return { ...wf, status: nextStatus, updatedAt: todayIsoDate() };
      }),
    }));
    if (nextStatus === "Active") {
      dispatchToServer(() => activateWorkflowAction({ workflowId: id }));
    } else if (nextStatus === "Paused") {
      dispatchToServer(() => deactivateWorkflowAction({ workflowId: id }));
    }
    return nextStatus;
  },

  simulateWorkflowRun(id: string): void {
    const current = loadClientState();
    const wf = current.workflows.find((w) => w.id === id);
    if (!wf) return;
    const contact = current.contacts.find((c) => c.optInStatus === "opted_in");
    const log: WorkflowExecutionLog = {
      id: `log-${Date.now()}`,
      workflowId: wf.id,
      workflowName: wf.name,
      contactName: contact?.name ?? "Demo Contact",
      status: "Success",
      detail: `Simulated ${wf.nodes.length} node(s) locally in Demo Mode.`,
      timestamp: `Today, ${currentTimeLabel()}`,
    };
    commitState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((item) =>
        item.id === id
          ? {
              ...item,
              executions: item.executions + 1,
              successCount: item.successCount + 1,
              successRate: Math.round(
                ((item.successCount + 1) / (item.executions + 1)) * 1000
              ) / 10,
              updatedAt: todayIsoDate(),
            }
          : item
      ),
      executionLogs: [log, ...prev.executionLogs],
    }));
  },

  deleteWorkflow(id: string): void {
    commitState((prev) => ({
      ...prev,
      workflows: prev.workflows.filter((w) => w.id !== id),
    }));
    dispatchToServer(() => deleteWorkflowAction({ workflowId: id }));
  },

  // --- Scheduled Messages ---
  createScheduledMessage(
    input: Omit<ScheduledMessage, "id" | "createdBy" | "activities">
  ): ScheduledMessage {
    const created: ScheduledMessage = {
      ...input,
      id: `sch-${Date.now()}`,
      createdBy: CURRENT_AGENT,
      activities: [
        {
          id: `sa-${Date.now()}`,
          title:
            input.status === "Sent"
              ? "Dispatched immediately (Demo)"
              : `Scheduled for ${input.scheduledDate} ${input.scheduledTime}`,
          description: `Created by ${CURRENT_AGENT}.`,
          timestamp: "Just now",
        },
      ],
    };
    commitState((prev) => ({
      ...prev,
      scheduledMessages: [created, ...prev.scheduledMessages],
    }));
    if (input.contactId) {
      dispatchToServer(() =>
        createScheduledMessageAction({
          whatsappAccountId: input.whatsappAccountId ?? null,
          contactId: input.contactId,
          messageType:
            input.messageType === "Template" ? "TEMPLATE" : "SESSION_REPLY",
          templateId: input.templateId ?? null,
          content: input.messagePreview,
          variableMappings: input.variableMappings,
          scheduledDate: input.scheduledDate,
          scheduledTime: input.scheduledTime,
          timezone: input.timezone,
          internalNotes: input.internalNotes,
        })
      );
    }
    return created;
  },

  updateScheduledMessage(id: string, patch: Partial<ScheduledMessage>): void {
    commitState((prev) => ({
      ...prev,
      scheduledMessages: prev.scheduledMessages.map((m) =>
        m.id === id ? { ...m, ...patch } : m
      ),
    }));
  },

  setScheduledMessageStatus(
    id: string,
    status: ScheduledMessageStatus
  ): void {
    commitState((prev) => ({
      ...prev,
      scheduledMessages: prev.scheduledMessages.map((m) =>
        m.id === id
          ? {
              ...m,
              status,
              activities: [
                {
                  id: `sa-${Date.now()}`,
                  title: `Status updated to ${status}`,
                  description: `Updated by ${CURRENT_AGENT}.`,
                  timestamp: "Just now",
                },
                ...m.activities,
              ],
            }
          : m
      ),
    }));
    if (status === "Cancelled") {
      dispatchToServer(() => cancelScheduledMessageAction({ id }));
    }
  },

  duplicateScheduledMessage(id: string): ScheduledMessage | null {
    const current = loadClientState();
    const source = current.scheduledMessages.find((m) => m.id === id);
    if (!source) return null;
    const copy: ScheduledMessage = {
      ...source,
      id: `sch-${Date.now()}`,
      status: "Upcoming",
      createdBy: CURRENT_AGENT,
      activities: [
        {
          id: `sa-${Date.now()}`,
          title: "Schedule duplicated",
          description: `Cloned from schedule for ${source.recipientName}.`,
          timestamp: "Just now",
        },
      ],
    };
    commitState((prev) => ({
      ...prev,
      scheduledMessages: [copy, ...prev.scheduledMessages],
    }));
    return copy;
  },

  // --- Team & Roles ---
  inviteMember(
    input: Omit<
      TeamMember,
      "id" | "assignedConversations" | "status" | "lastActive" | "joinedDate" | "activities"
    >
  ): TeamMember {
    const created: TeamMember = {
      ...input,
      id: `tm-${Date.now()}`,
      assignedConversations: 0,
      status: "Invited",
      lastActive: "Never",
      joinedDate: todayIsoDate(),
      activities: [
        {
          id: `tma-${Date.now()}`,
          title: "Invitation sent",
          description: `Invited as ${input.roleName} by ${CURRENT_AGENT}.`,
          timestamp: "Just now",
        },
      ],
    };
    commitState((prev) => ({
      ...prev,
      teamMembers: [created, ...prev.teamMembers],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          activity: `Invited workspace member ${input.email}`,
          user: CURRENT_AGENT,
          category: "Team Management",
          module: "Team Members",
          action: "Created",
          timestamp: `${todayIsoDate()} ${currentTimeLabel()}`,
          dateIso: todayIsoDate(),
          demoIpAddress: "192.0.2.14 (Demo IP)",
          status: "Success",
          affectedResource: input.email,
          isSecurityEvent: true,
          metadata: { role: input.roleName, department: input.department },
        },
        ...prev.auditLogs,
      ],
    }));
    dispatchToServer(() =>
      inviteMemberAction({
        name: input.name,
        email: input.email,
        roleId: input.roleId,
        department: input.department,
        invitationMessage: input.invitationMessage ?? "",
      })
    );
    return created;
  },

  updateMember(id: string, patch: Partial<TeamMember>): void {
    commitState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        m.id === id ? { ...m, ...patch } : m
      ),
    }));
    dispatchToServer(() =>
      updateMemberAction({
        memberId: id,
        name: patch.name,
        department: patch.department,
        roleId: patch.roleId,
        status: patch.status
          ? (patch.status.toUpperCase() as
              | "ACTIVE"
              | "INVITED"
              | "PENDING"
              | "SUSPENDED"
              | "INACTIVE")
          : undefined,
      })
    );
  },

  bulkUpdateMemberRole(
    memberIds: readonly string[],
    roleId: string,
    roleName: string
  ): void {
    const idSet = new Set(memberIds);
    commitState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        idSet.has(m.id) && !m.isCurrentUser ? { ...m, roleId, roleName } : m
      ),
    }));
    dispatchToServer(() =>
      bulkUpdateMemberRoleAction({ memberIds: [...memberIds], roleId })
    );
  },

  removeMember(id: string): void {
    commitState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.filter((m) => m.id !== id),
    }));
    dispatchToServer(() => removeMemberAction({ id }));
  },

  createRole(input: {
    name: string;
    description: string;
    permissions: string[];
  }): WorkspaceRole {
    const created: WorkspaceRole = {
      id: `role-${Date.now()}`,
      name: input.name,
      description: input.description,
      isSystem: false,
      permissions: input.permissions,
      updatedAt: todayIsoDate(),
    };
    commitState((prev) => ({
      ...prev,
      roles: [...prev.roles, created],
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          activity: `Created custom role "${input.name}"`,
          user: CURRENT_AGENT,
          category: "Permissions",
          module: "Roles & Permissions",
          action: "Created",
          timestamp: `${todayIsoDate()} ${currentTimeLabel()}`,
          dateIso: todayIsoDate(),
          demoIpAddress: "192.0.2.14 (Demo IP)",
          status: "Success",
          affectedResource: `Role: ${input.name}`,
          isSecurityEvent: true,
          metadata: { permissionCount: String(input.permissions.length) },
        },
        ...prev.auditLogs,
      ],
    }));
    dispatchToServer(() =>
      createRoleAction({
        name: input.name,
        description: input.description,
        permissions: input.permissions,
      })
    );
    return created;
  },

  updateRolePermissions(roleId: string, permissions: string[]): void {
    commitState((prev) => ({
      ...prev,
      roles: prev.roles.map((r) =>
        r.id === roleId ? { ...r, permissions, updatedAt: todayIsoDate() } : r
      ),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          activity: "Updated role permission matrix",
          user: CURRENT_AGENT,
          category: "Permissions",
          module: "Roles & Permissions",
          action: "Updated",
          timestamp: `${todayIsoDate()} ${currentTimeLabel()}`,
          dateIso: todayIsoDate(),
          demoIpAddress: "192.0.2.14 (Demo IP)",
          status: "Success",
          affectedResource: roleId,
          isSecurityEvent: true,
          metadata: { totalPermissions: String(permissions.length) },
        },
        ...prev.auditLogs,
      ],
    }));
    dispatchToServer(() =>
      updateRolePermissionsAction({ roleId, permissions })
    );
  },

  // --- WhatsApp Accounts ---
  addDemoWhatsAppAccount(
    account: Omit<WhatsAppBusinessAccount, "id" | "recentEvents">
  ): WhatsAppBusinessAccount {
    const created: WhatsAppBusinessAccount = {
      ...account,
      id: `waba-${Date.now()}`,
      recentEvents: [
        {
          id: `we-${Date.now()}`,
          title: "Onboarding wizard completed (Demo)",
          description:
            "Configuration stored locally in Demo Mode; Meta Cloud API verification pending.",
          timestamp: "Just now",
        },
      ],
    };
    commitState((prev) => ({
      ...prev,
      whatsappAccounts: [created, ...prev.whatsappAccounts],
    }));
    dispatchToServer(() =>
      createWhatsAppAccountAction({
        portfolioId: account.portfolioId,
        wabaId: account.wabaId,
        businessName: account.businessName,
        countryCode: "+1",
        phoneNumber: account.phoneNumber,
        displayName: account.displayName,
        phoneNumberId: account.phoneNumberId,
        validateOnCreate: true,
      })
    );
    return created;
  },

  updateWhatsAppAccount(
    id: string,
    patch: Partial<WhatsAppBusinessAccount>
  ): void {
    commitState((prev) => ({
      ...prev,
      whatsappAccounts: prev.whatsappAccounts.map((acc) =>
        acc.id === id ? { ...acc, ...patch } : acc
      ),
    }));
    dispatchToServer(() =>
      updateWhatsAppAccountAction({
        id,
        businessName: patch.businessName,
        displayName: patch.displayName,
        status:
          patch.connectionStatus === "Connected"
            ? "CONNECTED"
            : patch.connectionStatus === "Disconnected"
              ? "DISCONNECTED"
              : undefined,
      })
    );
  },

  // --- Integrations ---
  updateIntegration(
    id: string,
    patch: Partial<WorkspaceIntegration>
  ): void {
    commitState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
    if (patch.status && patch.status !== "Coming Soon") {
      const mappedStatus =
        patch.status === "Connected"
          ? "CONNECTED"
          : patch.status === "Requires Attention"
            ? "REQUIRES_ATTENTION"
            : "NOT_CONNECTED";
      dispatchToServer(() =>
        updateIntegrationAction({
          id,
          status: mappedStatus,
          configValues: Object.fromEntries(
            (patch.configFields ?? []).map((f) => [f.key, f.value])
          ),
        })
      );
    }
  },

  // --- Developer API Keys & Webhooks ---
  createApiKey(input: {
    name: string;
    description: string;
    permissions: string[];
    expiresAt: string;
  }): { record: DeveloperApiKey; oneTimeDemoToken: string } {
    const suffix = Math.random().toString(36).slice(2, 6);
    const prefix = `cf_demo_${suffix}••••`;
    const oneTimeDemoToken = `cf_demo_${suffix}_${Math.random().toString(36).slice(2, 14)}_preview_only`;
    const record: DeveloperApiKey = {
      id: `key-${Date.now()}`,
      name: input.name,
      prefix,
      description: input.description,
      permissions: input.permissions,
      createdBy: CURRENT_AGENT,
      createdAt: todayIsoDate(),
      lastUsed: "Never",
      expiresAt: input.expiresAt,
      status: "Active",
    };
    commitState((prev) => ({
      ...prev,
      apiKeys: [record, ...prev.apiKeys],
    }));
    dispatchToServer(() =>
      createApiKeyAction({
        name: input.name,
        description: input.description,
        permissions: input.permissions,
        expiration: "90_days",
      })
    );
    return { record, oneTimeDemoToken };
  },

  regenerateApiKey(id: string): string {
    const suffix = Math.random().toString(36).slice(2, 6);
    const prefix = `cf_demo_${suffix}••••`;
    const oneTimeDemoToken = `cf_demo_${suffix}_${Math.random().toString(36).slice(2, 14)}_preview_only`;
    commitState((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) =>
        k.id === id ? { ...k, prefix, status: "Active" } : k
      ),
    }));
    return oneTimeDemoToken;
  },

  revokeApiKey(id: string): void {
    commitState((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) =>
        k.id === id ? { ...k, status: "Revoked" } : k
      ),
    }));
    dispatchToServer(() => revokeApiKeyAction({ id }));
  },

  createWebhook(
    input: Omit<
      DeveloperWebhook,
      "id" | "lastDelivery" | "successRate" | "createdAt" | "deliveries"
    >
  ): DeveloperWebhook {
    const created: DeveloperWebhook = {
      ...input,
      id: `wh-${Date.now()}`,
      lastDelivery: "Never",
      successRate: 100,
      createdAt: todayIsoDate(),
      deliveries: [],
    };
    commitState((prev) => ({
      ...prev,
      webhooks: [created, ...prev.webhooks],
    }));
    dispatchToServer(() =>
      upsertWebhookAction({
        name: input.name,
        endpointUrl: input.endpointUrl,
        events: input.events,
        enabled: input.enabled,
      })
    );
    return created;
  },

  updateWebhook(id: string, patch: Partial<DeveloperWebhook>): void {
    commitState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
    const current = loadClientState();
    const target = current.webhooks.find((w) => w.id === id);
    if (target) {
      dispatchToServer(() =>
        upsertWebhookAction({
          id,
          name: patch.name ?? target.name,
          endpointUrl: patch.endpointUrl ?? target.endpointUrl,
          events: patch.events ?? target.events,
          enabled: patch.enabled ?? target.enabled,
        })
      );
    }
  },

  deleteWebhook(id: string): void {
    commitState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.filter((w) => w.id !== id),
    }));
    dispatchToServer(() => deleteWebhookAction({ id }));
  },

  testWebhookDelivery(id: string): void {
    commitState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.map((w) =>
        w.id === id
          ? {
              ...w,
              lastDelivery: `Today, ${currentTimeLabel()} (Demo)`,
              deliveries: [
                {
                  id: `whd-${Date.now()}`,
                  event: w.events[0] ?? "message.delivered",
                  statusCode: 200,
                  durationMs: 135,
                  retryCount: 0,
                  timestamp: `Today, ${currentTimeLabel()}`,
                },
                ...w.deliveries,
              ],
            }
          : w
      ),
    }));
  },

  // --- Workspace Settings ---
  updateWorkspaceSettings(patch: Partial<WorkspaceSettingsState>): void {
    commitState((prev) => ({
      ...prev,
      workspaceSettings: {
        ...prev.workspaceSettings,
        ...patch,
      },
    }));
    if (patch.profile) {
      const p = patch.profile;
      dispatchToServer(() => updateWorkspaceProfileSettingsAction(p));
    }
    if (patch.business) {
      const b = patch.business;
      dispatchToServer(() => updateBusinessInformationSettingsAction(b));
    }
    if (patch.regional) {
      const r = patch.regional;
      dispatchToServer(() => updateRegionalSettingsAction(r));
    }
    if (patch.messaging) {
      const m = patch.messaging;
      dispatchToServer(() => updateMessagingSettingsAction(m));
    }
    if (patch.workspacePrefs) {
      const wp = patch.workspacePrefs;
      dispatchToServer(() => updateWorkspacePrefsAction(wp));
    }
  },

  // --- Notifications ---
  updateNotificationPrefs(patch: Partial<NotificationPreferencesState>): void {
    commitState((prev) => ({
      ...prev,
      notificationPrefs: {
        ...prev.notificationPrefs,
        ...patch,
      },
    }));
    const next = loadClientState().notificationPrefs;
    dispatchToServer(() => updateNotificationPreferencesAction(next));
  },

  setAllNotificationsEnabled(enabled: boolean): void {
    commitState((prev) => ({
      ...prev,
      notificationPrefs: {
        ...prev.notificationPrefs,
        email: {
          campaignCompleted: enabled,
          campaignFailed: enabled,
          newIncomingMessage: enabled,
          newContactAdded: enabled,
          newTeamMemberJoined: enabled,
          teamInvitations: enabled,
          apiConnectionIssues: enabled,
          webhookFailures: enabled,
          securityAlerts: enabled,
          weeklyPerformanceSummary: enabled,
        },
        inApp: {
          newMessages: enabled,
          unreadConversations: enabled,
          campaignStatusUpdates: enabled,
          contactImportCompleted: enabled,
          templateApprovalUpdates: enabled,
          teamActivity: enabled,
          systemAlerts: enabled,
        },
        whatsapp: {
          campaignCompletionAlerts: enabled,
          failedCampaignAlerts: enabled,
          dailyUsageSummary: enabled,
          importantAccountAlerts: enabled,
        },
      },
    }));
    const next = loadClientState().notificationPrefs;
    dispatchToServer(() => updateNotificationPreferencesAction(next));
  },

  markNotificationRead(id: string): void {
    commitState((prev) => ({
      ...prev,
      notificationHistory: prev.notificationHistory.map((item) =>
        item.id === id ? { ...item, read: true } : item
      ),
    }));
    dispatchToServer(() => markNotificationReadAction({ id }));
  },

  markAllNotificationsRead(): void {
    commitState((prev) => ({
      ...prev,
      notificationHistory: prev.notificationHistory.map((item) => ({
        ...item,
        read: true,
      })),
    }));
    dispatchToServer(() => markAllNotificationsReadAction());
  },

  deleteNotification(id: string): void {
    commitState((prev) => ({
      ...prev,
      notificationHistory: prev.notificationHistory.filter(
        (item) => item.id !== id
      ),
    }));
    dispatchToServer(() => deleteNotificationAction({ id }));
  },

  // --- Billing & Usage ---
  updateBillingInfo(patch: Partial<BillingInfoSettings>): void {
    commitState((prev) => ({
      ...prev,
      billingInfo: {
        ...prev.billingInfo,
        ...patch,
      },
    }));
    const next = loadClientState().billingInfo;
    dispatchToServer(() => updateBillingProfileAction(next));
  },

  updateUsageAlerts(patch: Partial<UsageAlertsConfig>): void {
    commitState((prev) => ({
      ...prev,
      usageAlerts: {
        ...prev.usageAlerts,
        ...patch,
      },
    }));
    const next = loadClientState().usageAlerts;
    dispatchToServer(() => updateUsageAlertsAction(next));
  },

  // --- Security ---
  updateSecurityAccountEmail(accountEmail: string): void {
    commitState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        accountEmail,
        securityActivity: [
          {
            id: `sec-${Date.now()}`,
            title: "Account email update requested (Demo)",
            category: "Security Alert",
            actor: "Aarav Mehta",
            timestamp: `Today, ${currentTimeLabel()}`,
            status: "Info",
            details: `Updated primary demo email display to ${accountEmail}.`,
          },
          ...prev.security.securityActivity,
        ],
      },
    }));
    dispatchToServer(() => updateSecurityEmailAction({ email: accountEmail }));
  },

  changeDemoPassword(): void {
    commitState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        passwordLastUpdated: `Today, ${currentTimeLabel()} (Demo)`,
        securityActivity: [
          {
            id: `sec-${Date.now()}`,
            title: "Password updated (Demo)",
            category: "Password",
            actor: "Aarav Mehta",
            timestamp: `Today, ${currentTimeLabel()}`,
            status: "Success",
            details: "Simulated password validation and rotation completed.",
          },
          ...prev.security.securityActivity,
        ],
      },
    }));
  },

  enableDemoTwoFactor(recoveryCodesCount: number): void {
    commitState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        twoFactorEnabled: true,
        twoFactorMethod: "Authenticator App (Demo)",
        recoveryCodesRemaining: recoveryCodesCount,
        securityActivity: [
          {
            id: `sec-${Date.now()}`,
            title: "Two-factor authentication preview enabled (Demo)",
            category: "Security Alert",
            actor: "Aarav Mehta",
            timestamp: `Today, ${currentTimeLabel()}`,
            status: "Success",
            details: "Completed 5-step authenticator demo onboarding flow.",
          },
          ...prev.security.securityActivity,
        ],
      },
    }));
    dispatchToServer(() =>
      enableTwoFactorAction({
        recoveryCodes: Array.from(
          { length: recoveryCodesCount },
          (_, idx) => `CF-CODE-${idx + 1}-${Date.now()}`
        ),
      })
    );
  },

  disableDemoTwoFactor(): void {
    commitState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        twoFactorEnabled: false,
        twoFactorMethod: "Not Configured",
        recoveryCodesRemaining: 0,
        securityActivity: [
          {
            id: `sec-${Date.now()}`,
            title: "Two-factor authentication preview disabled (Demo)",
            category: "Security Alert",
            actor: "Aarav Mehta",
            timestamp: `Today, ${currentTimeLabel()}`,
            status: "Warning",
            details: "Disabled demo 2FA simulation in Security settings.",
          },
          ...prev.security.securityActivity,
        ],
      },
    }));
    dispatchToServer(() => disableTwoFactorAction());
  },

  toggleLoginVerification(enabled: boolean): void {
    commitState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        loginVerificationEnabled: enabled,
      },
    }));
    dispatchToServer(() => toggleLoginVerificationAction({ enabled }));
  },

  revokeAccountSession(sessionId: string): void {
    commitState((prev) => {
      const target = prev.security.sessions.find((s) => s.id === sessionId);
      if (!target || target.isCurrent) return prev;
      return {
        ...prev,
        security: {
          ...prev.security,
          sessions: prev.security.sessions.filter((s) => s.id !== sessionId),
          securityActivity: [
            {
              id: `sec-${Date.now()}`,
              title: `Revoked session on ${target.device} (Demo)`,
              category: "Session",
              actor: "Aarav Mehta",
              timestamp: `Today, ${currentTimeLabel()}`,
              status: "Warning",
              details: `Ended simulated session from ${target.ipAddress} (${target.location}).`,
            },
            ...prev.security.securityActivity,
          ],
        },
      };
    });
    dispatchToServer(() => revokeUserSessionAction({ sessionId }));
  },

  revokeOtherAccountSessions(): void {
    commitState((prev) => {
      const removedCount = prev.security.sessions.filter(
        (s) => !s.isCurrent
      ).length;
      if (removedCount === 0) return prev;
      return {
        ...prev,
        security: {
          ...prev.security,
          sessions: prev.security.sessions.filter((s) => s.isCurrent),
          securityActivity: [
            {
              id: `sec-${Date.now()}`,
              title: `Revoked ${removedCount} other demo session(s)`,
              category: "Session",
              actor: "Aarav Mehta",
              timestamp: `Today, ${currentTimeLabel()}`,
              status: "Warning",
              details: "Cleared all non-current device sessions in demo state.",
            },
            ...prev.security.securityActivity,
          ],
        },
      };
    });
    dispatchToServer(() => revokeOtherUserSessionsAction());
  },

  resetDemoWorkspace(): void {
    clientCache = INITIAL_STATE;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      window.dispatchEvent(new Event(STORE_EVENT));
    }
  },
};

