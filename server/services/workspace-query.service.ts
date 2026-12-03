import { formatUtcInTimezone } from "@/features/scheduled-messages/services/timezone.helpers";
import { prisma } from "@/lib/prisma";
import type {
  ApiRequestLog,
  AuditLogEntry,
  DeveloperApiKey,
  DeveloperWebhook,
  TeamMember,
  WebhookEventType,
  WhatsAppBusinessAccount,
  WorkspaceIntegration,
  WorkspaceRole,
} from "@/types/admin";
import type {
  Campaign,
  Contact,
  ContactGroup,
  Conversation,
  SegmentDefinition,
} from "@/types/crm";
import type {
  AutomationWorkflow,
  ManagedTemplate,
  ScheduledMessage,
  WorkflowExecutionLog,
  WorkflowNodeItem,
} from "@/types/modules";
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

function formatShortDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDisplayDateTime(d: Date): string {
  return d.toISOString().replace("T", " ").slice(0, 19);
}

export async function loadContactsForOrg(
  organizationId: string
): Promise<Contact[]> {
  const rows = await prisma.contact.findMany({
    where: { organizationId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      tagAssignments: { include: { tag: true } },
      groupMemberships: { select: { groupId: true } },
      consents: {
        where: { channel: "WHATSAPP" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      notes: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true } } },
      },
    },
  });

  return rows.map((c) => {
    const latestConsent = c.consents[0];
    const optInStatus =
      latestConsent?.status === "OPTED_IN"
        ? "opted_in"
        : latestConsent?.status === "OPTED_OUT"
          ? "opted_out"
          : "pending";
    const leadStatus = c.status.toLowerCase() as Contact["leadStatus"];

    return {
      id: c.id,
      name: c.fullName,
      countryCode: c.countryCode,
      phone: c.phoneNumber,
      email: c.email ?? "",
      company: c.company ?? "",
      city: c.city ?? "",
      country: c.country ?? "",
      tags: c.tagAssignments.map((ta) => ta.tag.name),
      groupIds: c.groupMemberships.map((gm) => gm.groupId),
      optInStatus,
      optInSource: latestConsent?.source ?? c.source,
      optInUpdatedAt: formatShortDate(
        latestConsent?.createdAt ?? c.updatedAt
      ),
      leadStatus,
      createdAt: formatShortDate(c.createdAt),
      lastInteractionAt: formatShortDate(c.lastInteractionAt ?? c.updatedAt),
      notes: c.notes.map((n) => ({
        id: n.id,
        author: n.author?.name ?? "System",
        content: n.content,
        createdAt: formatDisplayDateTime(n.createdAt),
      })),
      activities: [],
    };
  });
}

export async function loadGroupsForOrg(
  organizationId: string
): Promise<ContactGroup[]> {
  const rows = await prisma.contactGroup.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { name: true } },
      members: { select: { contactId: true } },
    },
  });

  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    description: g.description ?? "",
    color: g.color,
    type: g.type === "DYNAMIC" ? "dynamic" : "static",
    memberIds: g.members.map((m) => m.contactId),
    segment: g.segmentConditions
      ? (g.segmentConditions as unknown as SegmentDefinition)
      : undefined,
    tags: g.tags,
    createdBy: g.createdBy?.name ?? "Workspace",
    createdAt: formatShortDate(g.createdAt),
    updatedAt: formatShortDate(g.updatedAt),
    growthPercent: 0,
    activities: [],
  }));
}

export async function loadConversationsForOrg(
  organizationId: string
): Promise<Conversation[]> {
  const rows = await prisma.conversation.findMany({
    where: { organizationId },
    orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
    include: {
      assignedTo: { select: { id: true, name: true } },
      labels: { orderBy: { createdAt: "asc" } },
      internalNotes: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true } } },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          template: { select: { name: true } },
          attachments: true,
          replyTo: { select: { id: true, content: true, direction: true } },
        },
      },
    },
  });

  return rows.map((conv) => ({
    id: conv.id,
    contactId: conv.contactId,
    whatsappAccountId: conv.whatsappAccountId,
    assignedToId: conv.assignedToId,
    status: conv.status.toLowerCase() as Conversation["status"],
    priority: conv.priority.toLowerCase() as Conversation["priority"],
    assignedTo: conv.assignedTo?.name ?? null,
    unreadCount: conv.unreadCount,
    isOnline: false,
    lastSeenLabel: conv.lastIncomingMessageAt
      ? formatDisplayDateTime(conv.lastIncomingMessageAt)
      : conv.lastMessageAt
        ? formatDisplayDateTime(conv.lastMessageAt)
        : "No inbound messages yet",
    lastCustomerMessageAt: (
      conv.lastIncomingMessageAt ?? new Date(0)
    ).toISOString(),
    serviceWindowExpiresAt: conv.serviceWindowExpiresAt
      ? conv.serviceWindowExpiresAt.toISOString()
      : null,
    lastMessagePreview: conv.lastMessagePreview ?? "",
    lastMessageTimeLabel: conv.lastMessageAt
      ? formatDisplayDateTime(conv.lastMessageAt)
      : "",
    labels: conv.labels.map((l) => ({
      id: l.id,
      label: l.label,
      color: l.color,
    })),
    internalNotes: conv.internalNotes.map((n) => ({
      id: n.id,
      authorId: n.authorId,
      authorName: n.author?.name ?? "System",
      content: n.content,
      createdAt: formatDisplayDateTime(n.createdAt),
    })),
    messages: conv.messages.map((m) => ({
      id: m.id,
      conversationId: conv.id,
      direction: m.direction === "INBOUND" ? "inbound" : "outbound",
      messageType: m.type.toLowerCase() as NonNullable<
        Conversation["messages"][number]["messageType"]
      >,
      senderName: m.direction === "INBOUND" ? "Contact" : "Workspace Agent",
      text: m.content,
      timestamp: formatDisplayDateTime(m.createdAt),
      dateLabel: formatShortDate(m.createdAt),
      status: m.status.toLowerCase() as NonNullable<
        Conversation["messages"][number]["status"]
      >,
      metaMessageId: m.metaMessageId,
      errorCode: m.errorCode,
      errorMessage: m.errorMessage,
      templateName: m.template?.name,
      attachment: m.attachments[0]
        ? {
            type:
              m.attachments[0].mediaType === "IMAGE"
                ? "image"
                : m.attachments[0].mediaType === "VIDEO"
                  ? "video"
                  : m.attachments[0].mediaType === "AUDIO"
                    ? "audio"
                    : "document",
            fileName: m.attachments[0].fileName,
            fileSize: `${Math.max(1, Math.round(Number(m.attachments[0].fileSize) / 1024))} KB`,
            caption: m.attachments[0].caption ?? undefined,
            mediaUrl: m.attachments[0].storageKey,
          }
        : undefined,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            senderName: m.replyTo.direction === "INBOUND" ? "Contact" : "Agent",
            snippet: m.replyTo.content.slice(0, 60),
          }
        : undefined,
    })),
  }));
}

export async function loadTemplatesForOrg(
  organizationId: string
): Promise<ManagedTemplate[]> {
  const rows = await prisma.messageTemplate.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    include: { variables: true, analytics: true },
  });

  return rows.map((t) => ({
    id: t.id,
    name: t.name,
    category:
      t.category === "MARKETING"
        ? "Marketing"
        : t.category === "AUTHENTICATION"
          ? "Authentication"
          : "Utility",
    language: t.language,
    headerType: t.headerType.toLowerCase() as ManagedTemplate["headerType"],
    headerText: t.headerContent ?? undefined,
    body: t.body,
    footer: t.footer ?? undefined,
    variables: t.variables.map((v) => v.key.replace(/[{}]/g, "")),
    estimatedCostPerMessageUsd: Number(t.estimatedCostPerMessage),
    status: (t.status.charAt(0) +
      t.status.slice(1).toLowerCase()) as ManagedTemplate["status"],
    metaTemplateId: t.metaTemplateId,
    whatsappAccountId: t.whatsappAccountId,
    rejectionReason: t.rejectionReason,
    createdAt: formatShortDate(t.createdAt),
    updatedAt: formatShortDate(t.updatedAt),
    approvalNote:
      t.rejectionReason ??
      (t.metaTemplateId
        ? `Synced with Meta Cloud API (ID: ${t.metaTemplateId})`
        : t.status === "DRAFT"
          ? "Local draft — submit to Meta Cloud API when ready."
          : ""),
    sampleValues: Object.fromEntries(
      t.variables.map((v) => [v.key.replace(/[{}]/g, ""), v.sampleValue ?? ""])
    ),
    buttons: Array.isArray(t.buttons)
      ? (t.buttons as Array<Record<string, unknown>>).map((b, idx) => {
          const rawType = String(b.type ?? "quick_reply").toLowerCase();
          return {
            id: typeof b.id === "string" && b.id ? b.id : `btn-${idx + 1}`,
            type:
              rawType === "url"
                ? ("url" as const)
                : rawType === "phone" || rawType === "phone_number"
                  ? ("phone" as const)
                  : ("quick_reply" as const),
            label: typeof b.label === "string" ? b.label : "Button",
            value: typeof b.value === "string" ? b.value : undefined,
          };
        })
      : [],
    sentCount: t.analytics.reduce((sum, a) => sum + a.sentCount, 0),
    deliveredCount: t.analytics.reduce((sum, a) => sum + a.deliveredCount, 0),
    readCount: t.analytics.reduce((sum, a) => sum + a.readCount, 0),
  }));
}

export async function loadCampaignsForOrg(
  organizationId: string
): Promise<Campaign[]> {
  const rows = await prisma.campaign.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      recipients: {
        include: { contact: { select: { fullName: true } } },
      },
      events: { orderBy: { createdAt: "desc" } },
      variableMappings: true,
      analytics: true,
    },
  });

  return rows.map((c) => {
    const sent =
      c.analytics?.sentCount ??
      c.recipients.filter((r) => r.sentAt !== null).length;
    const delivered =
      c.analytics?.deliveredCount ??
      c.recipients.filter((r) => r.deliveredAt !== null).length;
    const read =
      c.analytics?.readCount ??
      c.recipients.filter((r) => r.readAt !== null).length;
    const failed =
      c.analytics?.failedCount ??
      c.recipients.filter((r) => r.status === "FAILED").length;

    return {
      id: c.id,
      name: c.name,
      description: c.description ?? "",
      category: (c.category.charAt(0) +
        c.category.slice(1).toLowerCase()) as Campaign["category"],
      internalNotes: c.internalNotes ?? "",
      whatsappAccountId: c.whatsappAccountId,
      audienceLabel:
        c.audienceSummary ?? `${c.recipients.length} recipient(s)`,
      selectedContactIds:
        c.selectedContactIds.length > 0
          ? c.selectedContactIds
          : c.recipients.map((r) => r.contactId),
      selectedGroupIds: c.selectedGroupIds,
      templateId: c.templateId ?? "",
      variableMappings: Object.fromEntries(
        c.variableMappings.map((vm) => [vm.variableKey, vm.sourceField])
      ),
      variableFallbacks: Object.fromEntries(
        c.variableMappings
          .filter((vm) => vm.defaultValue)
          .map((vm) => [vm.variableKey, vm.defaultValue ?? ""])
      ),
      totalTargeted: c.analytics?.totalTargeted ?? c.recipients.length,
      eligibleCount: c.analytics?.totalTargeted ?? c.recipients.length,
      excludedOptOutCount: 0,
      invalidPhoneCount: 0,
      sent,
      delivered,
      read,
      failed,
      status:
        c.status === "PARTIALLY_FAILED"
          ? "Partially Failed"
          : ((c.status.charAt(0) +
              c.status.slice(1).toLowerCase()) as Campaign["status"]),
      scheduledAt: c.scheduledAt?.toISOString(),
      timezone: c.timezone,
      createdAt: formatShortDate(c.createdAt),
      recipients: c.recipients.map((r) => ({
        id: r.id,
        contactId: r.contactId,
        name: r.contact.fullName,
        phone: r.phoneNumber,
        attemptCount: r.attemptCount,
        metaMessageId: r.metaMessageId,
        errorCode: r.errorCode,
        status: (r.status.charAt(0) +
          r.status.slice(1).toLowerCase()) as Campaign["recipients"][number]["status"],
        failureReason: r.errorMessage ?? undefined,
        updatedAt: formatDisplayDateTime(
          r.readAt ?? r.deliveredAt ?? r.sentAt ?? r.failedAt ?? r.skippedAt ?? c.createdAt
        ),
      })),
      activities: c.events.map((ev) => ({
        id: ev.id,
        title: ev.title,
        description: ev.description,
        timestamp: formatDisplayDateTime(ev.createdAt),
      })),
    };
  });
}

export async function loadWorkflowsAndLogsForOrg(organizationId: string): Promise<{
  workflows: AutomationWorkflow[];
  executionLogs: WorkflowExecutionLog[];
}> {
  const [wfRows, execRows] = await Promise.all([
    prisma.workflow.findMany({
      where: { organizationId },
      orderBy: { updatedAt: "desc" },
      include: {
        nodes: { orderBy: { createdAt: "asc" } },
        executions: { select: { status: true } },
      },
    }),
    prisma.workflowExecution.findMany({
      where: { workflow: { organizationId } },
      orderBy: { startedAt: "desc" },
      take: 50,
      include: {
        workflow: { select: { name: true } },
        contact: { select: { fullName: true } },
      },
    }),
  ]);

  const workflows: AutomationWorkflow[] = wfRows.map((wf) => {
    const executions = wf.executions.length;
    const successCount = wf.executions.filter(
      (e) => e.status === "SUCCESS"
    ).length;
    const failureCount = wf.executions.filter(
      (e) => e.status === "FAILED"
    ).length;
    return {
      id: wf.id,
      name: wf.name,
      description: wf.description ?? "",
      triggerLabel: wf.triggerType as AutomationWorkflow["triggerLabel"],
      status: (wf.status.charAt(0) +
        wf.status.slice(1).toLowerCase()) as AutomationWorkflow["status"],
      executions,
      successCount,
      failureCount,
      successRate:
        executions > 0 ? Math.round((successCount / executions) * 100) : 0,
      updatedAt: formatShortDate(wf.updatedAt),
      errorMessage: wf.errorMessage ?? undefined,
      nodes: wf.nodes.map((n) => {
        const cfg = (n.configuration ?? {}) as {
          configSummary?: string;
          params?: Record<string, string>;
        };
        return {
          id: n.nodeId,
          kind: n.type.toLowerCase() as WorkflowNodeItem["kind"],
          title: n.title,
          subtype: n.subtype,
          configSummary: cfg.configSummary ?? "",
          params: cfg.params ?? {},
        };
      }),
    };
  });

  const executionLogs: WorkflowExecutionLog[] = execRows.map((ex) => ({
    id: ex.id,
    workflowId: ex.workflowId,
    workflowName: ex.workflow.name,
    contactName: ex.contact?.fullName ?? "System Event",
    status:
      ex.status === "FAILED"
        ? "Failed"
        : ex.status === "SKIPPED"
          ? "Skipped"
          : "Success",
    detail: ex.errorMessage ?? "Executed workflow graph",
    timestamp: formatDisplayDateTime(ex.startedAt),
  }));

  return { workflows, executionLogs };
}

export async function loadScheduledMessagesForOrg(
  organizationId: string
): Promise<ScheduledMessage[]> {
  const rows = await prisma.scheduledMessage.findMany({
    where: { organizationId },
    orderBy: { scheduledAt: "asc" },
    include: {
      contact: { select: { fullName: true, normalizedPhoneNumber: true } },
      group: { select: { name: true } },
      template: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
  });

  return rows.map((sm) => {
    const localParts = formatUtcInTimezone(sm.scheduledAt, sm.timezone);
    const statusMap: Record<string, ScheduledMessage["status"]> = {
      DRAFT: "Draft",
      SCHEDULED: "Scheduled",
      QUEUED: "Queued",
      PROCESSING: "Processing",
      SENT: "Sent",
      DELIVERED: "Delivered",
      READ: "Read",
      FAILED: "Failed",
      CANCELLED: "Cancelled",
    };
    return {
      id: sm.id,
      recipientType: sm.groupId ? "group" : "contact",
      contactId: sm.contactId ?? undefined,
      groupId: sm.groupId ?? undefined,
      whatsappAccountId: sm.whatsappAccountId ?? undefined,
      recipientName:
        sm.contact?.fullName ?? sm.group?.name ?? "Selected Recipient",
      phoneNumber: sm.contact?.normalizedPhoneNumber ?? "Group Batch",
      messageType:
        sm.messageType === "TEMPLATE" ? "Template" : "Session Reply",
      templateId: sm.templateId ?? undefined,
      templateName: sm.template?.name,
      variableMappings: (sm.variableMappings ?? {}) as Record<string, string>,
      messagePreview: sm.content,
      scheduledDate: localParts.date,
      scheduledTime: localParts.time,
      timezone: sm.timezone,
      status: statusMap[sm.status] ?? "Upcoming",
      metaMessageId: sm.metaMessageId ?? undefined,
      errorMessage: sm.errorMessage ?? undefined,
      attemptCount: sm.attemptCount,
      createdBy: sm.createdBy?.name ?? "Workspace Member",
      internalNotes: sm.internalNotes ?? "",
      activities: [],
    };
  });
}

export async function loadTeamAndRolesForOrg(
  organizationId: string,
  currentUserId: string
): Promise<{ teamMembers: TeamMember[]; roles: WorkspaceRole[] }> {
  const [members, invitations, roles] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId },
      orderBy: { joinedAt: "asc" },
      include: {
        user: {
          include: {
            assignedConversations: {
              where: { organizationId, status: "OPEN" },
              select: { id: true },
            },
          },
        },
        userRoles: { include: { role: true }, take: 1 },
      },
    }),
    prisma.invitation.findMany({
      where: { organizationId, status: "PENDING" },
      include: { role: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.role.findMany({
      where: { organizationId },
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
      include: {
        rolePermissions: { include: { permission: true } },
      },
    }),
  ]);

  const teamMembers: TeamMember[] = [
    ...members.map((m) => {
      const assignedRole = m.userRoles[0]?.role;
      return {
        id: m.id,
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        roleId: assignedRole?.id ?? "",
        roleName: assignedRole?.name ?? "Member",
        department: m.department as TeamMember["department"],
        assignedConversations: m.user.assignedConversations.length,
        status: (m.status.charAt(0) +
          m.status.slice(1).toLowerCase()) as TeamMember["status"],
        lastActive: m.lastActiveAt
          ? formatDisplayDateTime(m.lastActiveAt)
          : "Never",
        joinedDate: formatShortDate(m.joinedAt),
        isCurrentUser: m.userId === currentUserId,
        activities: [],
      };
    }),
    ...invitations.map((inv) => ({
      id: `inv:${inv.id}`,
      name: inv.email.split("@")[0],
      email: inv.email,
      roleId: inv.roleId,
      roleName: inv.role.name,
      department: inv.department as TeamMember["department"],
      assignedConversations: 0,
      status: "Invited" as const,
      lastActive: `Expires ${formatShortDate(inv.expiresAt)}`,
      joinedDate: formatShortDate(inv.createdAt),
      invitationMessage: inv.message ?? undefined,
      activities: [],
    })),
  ];

  const workspaceRoles: WorkspaceRole[] = roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    permissions: r.rolePermissions.map((rp) => rp.permission.key),
    updatedAt: formatShortDate(r.updatedAt),
  }));

  return { teamMembers, roles: workspaceRoles };
}

export async function loadAuditLogsForOrg(
  organizationId: string
): Promise<AuditLogEntry[]> {
  const rows = await prisma.activityLog.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    take: 250,
    include: { user: { select: { name: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    activity: row.description,
    user: row.user?.name ?? "System",
    category: row.category as AuditLogEntry["category"],
    module: row.module,
    action:
      row.action === "LOGGED_IN"
        ? "Logged In"
        : ((row.action.charAt(0) +
            row.action.slice(1).toLowerCase()) as AuditLogEntry["action"]),
    timestamp: formatDisplayDateTime(row.createdAt),
    dateIso: formatShortDate(row.createdAt),
    demoIpAddress: row.ipAddress ?? "—",
    status: (row.status.charAt(0) +
      row.status.slice(1).toLowerCase()) as AuditLogEntry["status"],
    affectedResource: row.affectedResource ?? row.entityType,
    isSecurityEvent: row.isSecurityEvent,
    changes: Array.isArray(row.changes)
      ? (row.changes as AuditLogEntry["changes"])
      : undefined,
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, string>)
        : {},
  }));
}

export async function loadWhatsAppAndIntegrationsForOrg(
  organizationId: string
): Promise<{
  whatsappAccounts: WhatsAppBusinessAccount[];
  integrations: WorkspaceIntegration[];
  apiKeys: DeveloperApiKey[];
  webhooks: DeveloperWebhook[];
  apiLogs: ApiRequestLog[];
}> {
  const [waRows, intRows, keyRows, hookRows, logRows] = await Promise.all([
    prisma.whatsAppAccount.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: {
        phoneNumbers: true,
        events: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    }),
    prisma.integration.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.apiKey.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.webhook.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      include: {
        deliveries: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: { event: { select: { eventType: true } } },
        },
      },
    }),
    prisma.apiRequestLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
  ]);

  const whatsappAccounts: WhatsAppBusinessAccount[] = waRows.map((a) => {
    const phone = a.phoneNumbers[0];
    return {
      id: a.id,
      businessName: a.businessName,
      portfolioId: a.businessPortfolioId,
      wabaId: a.wabaId,
      phoneNumber: phone?.displayPhoneNumber ?? "Not assigned",
      phoneNumberId: phone?.phoneNumberId ?? "Pending",
      displayName: phone?.verifiedName ?? a.businessName,
      qualityRating:
        a.qualityRating === "HIGH"
          ? "High (Green)"
          : a.qualityRating === "MEDIUM"
            ? "Medium (Yellow)"
            : "Unrated",
      accountStatus: a.status === "CONNECTED" ? "Active" : "Unverified",
      messagingLimit: a.messagingLimit,
      connectionStatus:
        a.status === "CONNECTED"
          ? "Connected"
          : a.status === "PENDING_SETUP"
            ? "Pending Setup"
            : a.status === "REQUIRES_ATTENTION"
              ? "Requires Attention"
              : a.status === "DISCONNECTED"
                ? "Disconnected"
                : "Not Connected",
      lastSynced: a.lastSyncedAt
        ? formatDisplayDateTime(a.lastSyncedAt)
        : "Never",
      templateSyncStatus: a.templateSyncStatus,
      webhookStatus: a.webhookStatus,
      apiHealth:
        a.status === "CONNECTED"
          ? "Configured via encrypted token"
          : "Requires Meta Cloud API connection",
      recentEvents: a.events.map((ev) => ({
        id: ev.id,
        title: ev.title,
        description: ev.description,
        timestamp: formatDisplayDateTime(ev.createdAt),
      })),
    };
  });

  const integrations: WorkspaceIntegration[] = intRows.map((i) => ({
    id: i.id,
    name: i.name,
    description: i.description,
    category:
      i.category === "DEVELOPER_TOOLS"
        ? "Developer Tools"
        : ((i.category.charAt(0) +
            i.category.slice(1).toLowerCase()) as WorkspaceIntegration["category"]),
    status:
      i.status === "CONNECTED"
        ? "Connected"
        : i.status === "COMING_SOON"
          ? "Coming Soon"
          : i.status === "REQUIRES_ATTENTION"
            ? "Requires Attention"
            : "Not Connected",
    lastSynced: i.lastSyncedAt ? formatDisplayDateTime(i.lastSyncedAt) : "Never",
    requiredPermissions: i.requiredPermissions,
    requirements: i.requirements,
    configFields: [],
    recentEvents: [],
  }));

  const apiKeys: DeveloperApiKey[] = keyRows.map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.keyPrefix,
    description: k.description ?? "",
    permissions: k.permissions,
    createdBy: k.createdBy?.name ?? "System",
    createdAt: formatShortDate(k.createdAt),
    lastUsed: k.lastUsedAt ? formatDisplayDateTime(k.lastUsedAt) : "Never",
    expiresAt: k.expiresAt ? formatShortDate(k.expiresAt) : "No expiry",
    status: k.revokedAt
      ? "Revoked"
      : k.expiresAt && k.expiresAt <= new Date()
        ? "Expired"
        : "Active",
  }));

  const webhooks: DeveloperWebhook[] = hookRows.map((wh) => {
    const total = wh.deliveries.length;
    const successes = wh.deliveries.filter((d) => d.status === "SUCCESS").length;
    return {
      id: wh.id,
      name: wh.name,
      endpointUrl: wh.endpointUrl,
      events: wh.subscribedEvents as WebhookEventType[],
      secretPlaceholder: wh.secretMasked,
      enabled: wh.status === "ENABLED",
      lastDelivery: wh.deliveries[0]
        ? formatDisplayDateTime(wh.deliveries[0].createdAt)
        : "Never",
      successRate: total > 0 ? Math.round((successes / total) * 1000) / 10 : 100,
      createdAt: formatShortDate(wh.createdAt),
      deliveries: wh.deliveries.map((d) => ({
        id: d.id,
        event: d.event.eventType as WebhookEventType,
        statusCode: d.responseCode ?? 0,
        durationMs: d.durationMs ?? 0,
        retryCount: d.attemptCount,
        error: d.errorMessage ?? undefined,
        timestamp: formatDisplayDateTime(d.createdAt),
      })),
    };
  });

  const apiLogs: ApiRequestLog[] = logRows.map((l) => ({
    id: l.id,
    requestId: l.requestId,
    method: l.method as ApiRequestLog["method"],
    endpoint: l.endpoint,
    status: l.statusCode,
    durationMs: l.durationMs,
    timestamp: formatDisplayDateTime(l.createdAt),
    dateIso: formatShortDate(l.createdAt),
    errorDetails: l.errorDetails ?? undefined,
  }));

  return { whatsappAccounts, integrations, apiKeys, webhooks, apiLogs };
}

export async function loadSettingsAndBillingForOrg(
  organizationId: string,
  workspaceId: string,
  userId: string
): Promise<{
  workspaceSettings: WorkspaceSettingsState;
  notificationPrefs: NotificationPreferencesState;
  notificationHistory: NotificationHistoryItem[];
  usageHistory: BillingUsageHistoryEntry[];
  billingInfo: BillingInfoSettings;
  sampleInvoices: BillingSampleInvoice[];
  usageAlerts: UsageAlertsConfig;
  security: SecurityState;
}> {
  const [
    org,
    workspace,
    companyProfile,
    wsSettings,
    user,
    notifPref,
    notifications,
    usageRows,
    billingProfile,
    invoiceRows,
    usageAlert,
    sessions,
    secEvents,
  ] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
    prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } }),
    prisma.companyProfile.findUnique({ where: { organizationId } }),
    prisma.workspaceSettings.findUnique({ where: { workspaceId } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.notificationPreference.findUnique({ where: { userId } }),
    prisma.notification.findMany({
      where: { organizationId, userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.usageRecord.findMany({
      where: { organizationId },
      orderBy: { date: "desc" },
      take: 60,
    }),
    prisma.billingProfile.findUnique({ where: { organizationId } }),
    prisma.invoice.findMany({
      where: { organizationId },
      orderBy: { issuedAt: "desc" },
      take: 25,
    }),
    prisma.usageAlert.findFirst({ where: { organizationId } }),
    prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastActiveAt: "desc" },
    }),
    prisma.securityEvent.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const workspaceSettings: WorkspaceSettingsState = {
    profile: {
      workspaceName: org.name,
      companyLegalName: org.legalName ?? org.name,
      companyEmail: org.email,
      companyPhone: org.phone ?? "",
      websiteUrl: org.website ?? "https://connectflow.io",
      logoDataUrl: org.logo ?? null,
      businessDescription: companyProfile?.businessDescription ?? "",
    },
    business: {
      address: companyProfile?.address ?? "",
      country: companyProfile?.country ?? "United States",
      state: companyProfile?.state ?? "",
      city: companyProfile?.city ?? "",
      postalCode: companyProfile?.postalCode ?? "",
      timezone: workspace.timezone,
      defaultCountryCode: wsSettings?.defaultCountryCode ?? "+1",
    },
    regional: {
      defaultLanguage: workspace.defaultLanguage,
      timezone: workspace.timezone,
      dateFormat: wsSettings?.dateFormat ?? "MMM DD, YYYY",
      timeFormat: wsSettings?.timeFormat === "H24" ? "24h" : "12h",
      currency: workspace.defaultCurrency,
      weekStartDay: wsSettings?.weekStartDay ?? "Monday",
    },
    messaging: {
      defaultWhatsAppAccountId: wsSettings?.defaultWhatsAppAccountId ?? "",
      defaultMessageLanguage: wsSettings?.defaultMessageLanguage ?? "en_US",
      defaultCountryCode: wsSettings?.defaultCountryCode ?? "+1",
      defaultTemplateCategory:
        wsSettings?.defaultTemplateCategory === "MARKETING"
          ? "Marketing"
          : wsSettings?.defaultTemplateCategory === "AUTHENTICATION"
            ? "Authentication"
            : "Utility",
      showTemplatePreviews: wsSettings?.showTemplatePreviews ?? true,
      includeOptOutReminder: wsSettings?.includeOptOutReminder ?? true,
    },
    workspacePrefs: {
      showWorkspaceNameInHeader: wsSettings?.showWorkspaceNameHeader ?? true,
      defaultLandingPage: (wsSettings?.defaultLandingPage ??
        "/dashboard") as WorkspaceSettingsState["workspacePrefs"]["defaultLandingPage"],
      defaultDateRange: (wsSettings?.defaultDateRange ??
        "last_30_days") as WorkspaceSettingsState["workspacePrefs"]["defaultDateRange"],
      showDemoSummaryBanner: wsSettings?.showSummaryBanner ?? true,
      compactTableRows: wsSettings?.compactMode ?? false,
      uiDensity:
        wsSettings?.uiDensity === "COMPACT" ? "compact" : "comfortable",
    },
  };

  const storedPrefJson = (notifPref?.preferences ?? {}) as Partial<
    Omit<NotificationPreferencesState, "controls">
  > & {
    soundEnabled?: boolean;
    desktopNotificationsEnabled?: boolean;
  };

  const notificationPrefs: NotificationPreferencesState = {
    email: {
      campaignCompleted: true,
      campaignFailed: true,
      newIncomingMessage: false,
      newContactAdded: false,
      newTeamMemberJoined: true,
      teamInvitations: true,
      apiConnectionIssues: true,
      webhookFailures: true,
      securityAlerts: true,
      weeklyPerformanceSummary: true,
      ...storedPrefJson.email,
    },
    inApp: {
      newMessages: true,
      unreadConversations: true,
      campaignStatusUpdates: true,
      contactImportCompleted: true,
      templateApprovalUpdates: true,
      teamActivity: false,
      systemAlerts: true,
      ...storedPrefJson.inApp,
    },
    whatsapp: {
      campaignCompletionAlerts: false,
      failedCampaignAlerts: true,
      dailyUsageSummary: false,
      importantAccountAlerts: true,
      ...storedPrefJson.whatsapp,
    },
    controls: {
      doNotDisturb: notifPref?.doNotDisturb ?? false,
      quietHoursEnabled: true,
      quietHoursStart: notifPref?.quietHoursStart ?? "21:00",
      quietHoursEnd: notifPref?.quietHoursEnd ?? "08:00",
      timezone: notifPref?.timezone ?? workspace.timezone,
      soundEnabled: storedPrefJson.soundEnabled ?? true,
      desktopNotificationsEnabled:
        storedPrefJson.desktopNotificationsEnabled ?? false,
    },
  };

  const notificationHistory: NotificationHistoryItem[] = notifications.map(
    (n) => ({
      id: n.id,
      title: n.title,
      description: n.description,
      category: (n.category.charAt(0) +
        n.category.slice(1).toLowerCase()) as NotificationHistoryItem["category"],
      timestamp: formatDisplayDateTime(n.createdAt),
      read: n.readAt !== null,
    })
  );

  const usageHistory: BillingUsageHistoryEntry[] = usageRows.map((u) => ({
    id: u.id,
    date: formatShortDate(u.date),
    dateIso: formatShortDate(u.date),
    category: (u.category.charAt(0) +
      u.category.slice(1).toLowerCase()) as BillingUsageHistoryEntry["category"],
    messagesSent: u.messagesSent,
    delivered: u.delivered,
    estimatedCostUsd: Number(u.estimatedCost),
    status: "Demo Estimate",
  }));

  const billingInfo: BillingInfoSettings = {
    billingContact: billingProfile?.billingContact ?? user.name,
    billingEmail: billingProfile?.billingEmail ?? org.email,
    businessName: billingProfile?.businessName ?? org.name,
    billingAddress: billingProfile?.address ?? "",
    country: billingProfile?.country ?? "United States",
    currency: billingProfile?.currency ?? "USD ($)",
  };

  const sampleInvoices: BillingSampleInvoice[] = invoiceRows.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    billingPeriod: inv.billingPeriod ?? formatShortDate(inv.issuedAt),
    amountUsd: Number(inv.amount),
    issueDate: formatShortDate(inv.issuedAt),
    dueDate: formatShortDate(inv.dueAt),
    status: (inv.status.charAt(0) +
      inv.status.slice(1).toLowerCase()) as BillingSampleInvoice["status"],
    notes: inv.notes ?? "",
    lineItems: Array.isArray(inv.lineItems)
      ? (inv.lineItems as BillingSampleInvoice["lineItems"])
      : [],
  }));

  const usageAlerts: UsageAlertsConfig = {
    monthlyMessageThreshold: usageAlert?.threshold ?? 20000,
    warningPercent: usageAlert?.warningPercent ?? 80,
    emailAlerts: usageAlert?.emailAlerts ?? true,
    inAppAlerts: usageAlert?.inAppAlerts ?? true,
  };

  const security: SecurityState = {
    accountEmail: user.email,
    passwordLastUpdated: user.passwordUpdatedAt
      ? formatShortDate(user.passwordUpdatedAt)
      : "Not set",
    twoFactorEnabled: user.twoFactorEnabled,
    twoFactorMethod: user.twoFactorEnabled
      ? "Authenticator App (Demo)"
      : "Not Configured",
    loginVerificationEnabled: user.loginVerification,
    recoveryEmail: user.recoveryEmail ?? user.email,
    recoveryCodesRemaining: Array.isArray(user.recoveryCodesHashed)
      ? user.recoveryCodesHashed.length
      : 0,
    lastCredentialRotation: formatShortDate(user.updatedAt),
    sessions: sessions.map((s, idx) => ({
      id: s.id,
      device: s.device,
      browser: s.browser,
      operatingSystem: s.os,
      ipAddress: s.ipAddress ?? "—",
      location: s.location ?? "Unknown",
      lastActive: formatDisplayDateTime(s.lastActiveAt),
      isCurrent: idx === 0,
    })),
    loginHistory: [],
    securityActivity: secEvents.map((se) => ({
      id: se.id,
      title: se.title,
      category: se.category as SecurityState["securityActivity"][number]["category"],
      actor: user.name,
      timestamp: formatDisplayDateTime(se.createdAt),
      status:
        se.severity === "WARNING" || se.severity === "CRITICAL"
          ? "Warning"
          : "Info",
      details: se.details,
    })),
  };

  return {
    workspaceSettings,
    notificationPrefs,
    notificationHistory,
    usageHistory,
    billingInfo,
    sampleInvoices,
    usageAlerts,
    security,
  };
}

