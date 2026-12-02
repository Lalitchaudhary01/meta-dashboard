import type {
  AuthSessionContext,
  SessionOrganizationSummary,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  loadAuditLogsForOrg,
  loadCampaignsForOrg,
  loadContactsForOrg,
  loadConversationsForOrg,
  loadGroupsForOrg,
  loadScheduledMessagesForOrg,
  loadSettingsAndBillingForOrg,
  loadTeamAndRolesForOrg,
  loadTemplatesForOrg,
  loadWhatsAppAndIntegrationsForOrg,
  loadWorkflowsAndLogsForOrg,
} from "@/server/services/workspace-query.service";
import type { CrmStoreState } from "@/lib/crm-store";
import type {
  DashboardOverviewData,
  DateRangeSelection,
  MessagingActivityPoint,
} from "@/types/dashboard";

export interface WorkspaceBootstrapPayload {
  user: {
    id: string;
    name: string;
    email: string;
    roleName: string;
    initials: string;
  };
  organizationId: string;
  organizationName: string;
  workspaceId: string;
  permissions: string[];
  memberships: SessionOrganizationSummary[];
  state: CrmStoreState;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "CF";
}

export async function loadWorkspaceBootstrap(
  ctx: AuthSessionContext
): Promise<WorkspaceBootstrapPayload> {
  const [
    contacts,
    groups,
    conversations,
    campaigns,
    templates,
    workflowsData,
    scheduledMessages,
    teamAndRoles,
    auditLogs,
    channelsAndDevs,
    settingsAndBilling,
  ] = await Promise.all([
    loadContactsForOrg(ctx.organizationId),
    loadGroupsForOrg(ctx.organizationId),
    loadConversationsForOrg(ctx.organizationId),
    loadCampaignsForOrg(ctx.organizationId),
    loadTemplatesForOrg(ctx.organizationId),
    loadWorkflowsAndLogsForOrg(ctx.organizationId),
    loadScheduledMessagesForOrg(ctx.organizationId),
    loadTeamAndRolesForOrg(ctx.organizationId, ctx.userId),
    loadAuditLogsForOrg(ctx.organizationId),
    loadWhatsAppAndIntegrationsForOrg(ctx.organizationId),
    loadSettingsAndBillingForOrg(ctx.organizationId, ctx.workspaceId, ctx.userId),
  ]);

  return {
    user: {
      id: ctx.userId,
      name: ctx.userName,
      email: ctx.userEmail,
      roleName: ctx.roleNames[0] ?? "Member",
      initials: getInitials(ctx.userName),
    },
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    workspaceId: ctx.workspaceId,
    permissions: ctx.permissions,
    memberships: ctx.memberships,
    state: {
      contacts,
      groups,
      conversations,
      campaigns,
      templates,
      workflows: workflowsData.workflows,
      executionLogs: workflowsData.executionLogs,
      scheduledMessages,
      teamMembers: teamAndRoles.teamMembers,
      roles: teamAndRoles.roles,
      auditLogs,
      whatsappAccounts: channelsAndDevs.whatsappAccounts,
      integrations: channelsAndDevs.integrations,
      apiKeys: channelsAndDevs.apiKeys,
      webhooks: channelsAndDevs.webhooks,
      apiLogs: channelsAndDevs.apiLogs,
      workspaceSettings: settingsAndBilling.workspaceSettings,
      notificationPrefs: settingsAndBilling.notificationPrefs,
      notificationHistory: settingsAndBilling.notificationHistory,
      usageHistory: settingsAndBilling.usageHistory,
      billingInfo: settingsAndBilling.billingInfo,
      sampleInvoices: settingsAndBilling.sampleInvoices,
      usageAlerts: settingsAndBilling.usageAlerts,
      security: settingsAndBilling.security,
    },
  };
}

export async function loadDashboardOverviewFromDb(
  organizationId: string,
  selection: DateRangeSelection
): Promise<DashboardOverviewData> {
  const days =
    selection.preset === "today"
      ? 1
      : selection.preset === "last_7_days"
        ? 7
        : selection.preset === "this_month"
          ? 30
          : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [
    totalContacts,
    sentCount,
    deliveredCount,
    readCount,
    failedCount,
    activeConversations,
    campaignTotal,
    completedCount,
    runningCount,
    scheduledCount,
    recentCampaignRows,
    recentAuditRows,
    dailyRows,
    connectedWa,
  ] = await Promise.all([
    prisma.contact.count({
      where: { organizationId, deletedAt: null },
    }),
    prisma.message.count({
      where: {
        organizationId,
        direction: "OUTBOUND",
        createdAt: { gte: since },
      },
    }),
    prisma.message.count({
      where: {
        organizationId,
        direction: "OUTBOUND",
        status: { in: ["DELIVERED", "READ"] },
        createdAt: { gte: since },
      },
    }),
    prisma.message.count({
      where: {
        organizationId,
        direction: "OUTBOUND",
        status: "READ",
        createdAt: { gte: since },
      },
    }),
    prisma.message.count({
      where: {
        organizationId,
        direction: "OUTBOUND",
        status: "FAILED",
        createdAt: { gte: since },
      },
    }),
    prisma.conversation.count({
      where: { organizationId, status: "OPEN" },
    }),
    prisma.campaign.count({ where: { organizationId } }),
    prisma.campaign.count({
      where: { organizationId, status: "COMPLETED" },
    }),
    prisma.campaign.count({
      where: { organizationId, status: "RUNNING" },
    }),
    prisma.campaign.count({
      where: { organizationId, status: "SCHEDULED" },
    }),
    prisma.campaign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { analytics: true },
    }),
    prisma.activityLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.dailyAnalytics.findMany({
      where: { organizationId, date: { gte: since } },
      orderBy: { date: "asc" },
    }),
    prisma.whatsAppAccount.findFirst({
      where: { organizationId, status: "CONNECTED" },
      include: { phoneNumbers: { take: 1 } },
    }),
  ]);

  const activitySeries: MessagingActivityPoint[] = dailyRows.map((d) => ({
    date: d.date.toISOString().slice(0, 10),
    sent: d.sentCount,
    delivered: d.deliveredCount,
    read: d.readCount,
  }));

  const deliveryRate =
    sentCount > 0 ? Math.round((deliveredCount / sentCount) * 100) : 0;

  return {
    isDemoData: false,
    rangeLabel:
      selection.preset === "today"
        ? "Today"
        : selection.preset === "last_7_days"
          ? "Last 7 days"
          : "Last 30 days",
    lastUpdatedLabel: "Live PostgreSQL query",
    kpis: [
      {
        id: "total-contacts",
        label: "Total Contacts",
        value: totalContacts,
        growth: 0,
        icon: "users",
        tone: "success",
        helperText: "Workspace directory",
      },
      {
        id: "messages-sent",
        label: "Messages Sent",
        value: sentCount,
        growth: 0,
        icon: "send",
        tone: "success",
        helperText: "Outbound messages",
      },
      {
        id: "messages-delivered",
        label: "Messages Delivered",
        value: deliveredCount,
        growth: 0,
        icon: "check-check",
        tone: "success",
        helperText: `${deliveryRate}% delivery rate`,
      },
      {
        id: "messages-read",
        label: "Messages Read",
        value: readCount,
        growth: 0,
        icon: "eye",
        tone: "neutral",
        helperText: "Customer read receipts",
      },
      {
        id: "active-conversations",
        label: "Active Conversations",
        value: activeConversations,
        growth: 0,
        icon: "message-circle",
        tone: "neutral",
        helperText: "Open inbox threads",
      },
      {
        id: "failed-messages",
        label: "Failed Messages",
        value: failedCount,
        growth: 0,
        icon: "alert-circle",
        tone: failedCount > 0 ? "danger" : "neutral",
        helperText: "Delivery errors",
      },
    ],
    activitySeries,
    campaignPerformance: {
      totalCreated: campaignTotal,
      completed: completedCount,
      running: runningCount,
      scheduled: scheduledCount,
    },
    recentCampaigns: recentCampaignRows.map((c) => {
      const targeted = c.analytics?.totalTargeted ?? 0;
      const sent = c.analytics?.sentCount ?? 0;
      const delivered = c.analytics?.deliveredCount ?? 0;
      const read = c.analytics?.readCount ?? 0;
      return {
        id: c.id,
        name: c.name,
        audience: `${targeted} contacts`,
        sent,
        delivered,
        read,
        status:
          c.status === "COMPLETED"
            ? "Completed"
            : c.status === "FAILED"
              ? "Failed"
              : c.status === "RUNNING"
                ? "Running"
                : "Scheduled",
        createdDate: c.createdAt.toISOString().slice(0, 10),
      };
    }),
    recentActivity: recentAuditRows.map((a) => ({
      id: a.id,
      type:
        a.module === "Contacts"
          ? "contacts"
          : a.module === "Campaigns"
            ? "campaign"
            : a.module === "Message Templates"
              ? "template"
              : a.module === "Team Members"
                ? "team"
                : "whatsapp",
      title: a.module,
      description: a.description,
      timestamp: a.createdAt.toISOString().replace("T", " ").slice(0, 16),
      status: a.status === "SUCCESS" ? "Completed" : "Pending",
    })),
    whatsappConnection: {
      connected: Boolean(connectedWa),
      statusLabel: connectedWa ? "Connected" : "Not Connected",
      phoneNumber:
        connectedWa?.phoneNumbers[0]?.displayPhoneNumber ?? "Not connected",
      apiStatus: connectedWa
        ? "WhatsApp Cloud API configured"
        : "Not connected",
      businessName: connectedWa?.businessName ?? "Not Connected",
    },
  };
}
