import type { AuthSessionContext } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions/rbac";
import {
  ANALYTICS_CACHE_TTL_MS,
  EXPORT_MAX_ROWS,
  RESPONSE_TIME_METHODOLOGY,
} from "../constants/analytics.constants";
import {
  findOrganizationTimezone,
  queryAutomationAnalyticsAggregate,
  queryAutomationExecutionsReportPage,
  queryCampaignAnalyticsAggregate,
  queryContactAnalyticsAggregate,
  queryContactsReportPage,
  queryConversationAndTeamAggregate,
  queryDashboardKpisAggregate,
  queryMessageAnalyticsAggregate,
  queryMessagesReportPage,
} from "../repositories/analytics.repository";
import type {
  AnalyticsRangeQueryInput,
  CampaignAnalyticsQueryInput,
  ExportReportInput,
  GetReportDataQueryInput,
} from "../schemas/analytics.schema";
import type {
  AgentPerformanceRowDTO,
  AutomationAnalyticsDTO,
  CampaignAnalyticsReportDTO,
  CampaignPerformanceRowDTO,
  ContactAnalyticsDTO,
  ConversationAnalyticsDTO,
  DashboardAnalyticsDTO,
  DashboardKpisDTO,
  ExportReportResultDTO,
  MessageAnalyticsDTO,
  PaginatedReportDataDTO,
  ReportTableColumnDTO,
  ResolvedDateBounds,
  TeamPerformanceReportDTO,
} from "../types/analytics.types";
import {
  calculateChangePercent,
  calculateRate,
  computeAutomationRates,
  computeCampaignMetricRates,
  computeMessageMetrics,
  roundOneDecimal,
} from "./analytics.metrics";
import { enumerateDateKeys, resolveDateRangeBounds } from "./date-range.helpers";
import { generateCsvExport, generateExcelXmlExport } from "./export.service";

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const analyticsCache = new Map<string, CacheEntry>();

export function invalidateAnalyticsCache(organizationId: string): void {
  const prefix = `${organizationId}:`;
  for (const key of analyticsCache.keys()) {
    if (key.startsWith(prefix)) {
      analyticsCache.delete(key);
    }
  }
}

async function withAnalyticsCache<T>(
  organizationId: string,
  cacheKey: string,
  loader: () => Promise<T>
): Promise<T> {
  const fullKey = `${organizationId}:${cacheKey}`;
  const hit = analyticsCache.get(fullKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value as T;
  }
  const value = await loader();
  analyticsCache.set(fullKey, {
    expiresAt: Date.now() + ANALYTICS_CACHE_TTL_MS,
    value,
  });
  return value;
}

function toCountMap(
  rows: ReadonlyArray<{ status: string; _count: { _all: number } }>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    out[r.status] = r._count._all;
  }
  return out;
}

async function resolveBoundsForOrg(
  organizationId: string,
  query: AnalyticsRangeQueryInput
): Promise<ResolvedDateBounds> {
  const timezone = await findOrganizationTimezone(organizationId);
  return resolveDateRangeBounds({
    preset: query.preset,
    custom: query.custom,
    timezone,
  });
}

export async function getDashboardKpisForOrg(
  organizationId: string,
  bounds: ResolvedDateBounds
): Promise<DashboardKpisDTO> {
  const raw = await queryDashboardKpisAggregate(organizationId, bounds);

  const curStatus = toCountMap(raw.currentOutboundByStatus);
  const prevStatus = toCountMap(raw.prevOutboundByStatus);

  const curMsg = computeMessageMetrics({
    queuedCount: curStatus.QUEUED ?? 0,
    sentOnlyCount: curStatus.SENT ?? 0,
    deliveredOnlyCount: curStatus.DELIVERED ?? 0,
    readCount: curStatus.READ ?? 0,
    failedCount: curStatus.FAILED ?? 0,
    inboundCount: 0,
    outboundCount: 0,
  });

  const prevMsg = computeMessageMetrics({
    queuedCount: prevStatus.QUEUED ?? 0,
    sentOnlyCount: prevStatus.SENT ?? 0,
    deliveredOnlyCount: prevStatus.DELIVERED ?? 0,
    readCount: prevStatus.READ ?? 0,
    failedCount: prevStatus.FAILED ?? 0,
    inboundCount: 0,
    outboundCount: 0,
  });

  const campStatus = toCountMap(raw.campaignsByStatus);
  const activeCampaigns =
    (campStatus.PROCESSING ?? 0) +
    (campStatus.QUEUED ?? 0) +
    (campStatus.SCHEDULED ?? 0);

  return {
    totalContacts: raw.totalContacts,
    totalMessagesSent: curMsg.totalSent,
    messagesDelivered: curMsg.deliveredTotal,
    messagesRead: curMsg.readTotal,
    messagesFailed: curMsg.failedTotal,
    messagesPending: curMsg.pendingCount,
    sentOnlyCount: curMsg.sentOnlyCount,
    deliveryRate: curMsg.deliveryRate,
    readRate: curMsg.readRate,
    failureRate: curMsg.failureRate,
    activeConversations: raw.activeConversations,
    campaignsCompleted: campStatus.COMPLETED ?? 0,
    activeCampaigns,
    scheduledMessages: raw.scheduledMessages,
    activeAutomations: raw.activeAutomations,
    previous: {
      totalMessagesSent: prevMsg.totalSent,
      messagesDelivered: prevMsg.deliveredTotal,
      messagesRead: prevMsg.readTotal,
      messagesFailed: prevMsg.failedTotal,
    },
  };
}

export async function getMessageAnalyticsForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<MessageAnalyticsDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const key = `messages:${bounds.preset}:${bounds.fromDateKey}:${bounds.toDateKey}`;

  return withAnalyticsCache(ctx.organizationId, key, async () => {
    const raw = await queryMessageAnalyticsAggregate(ctx.organizationId, bounds);

    let inboundCount = 0;
    let outboundCount = 0;
    let queuedCount = 0;
    let sentOnlyCount = 0;
    let deliveredOnlyCount = 0;
    let readCount = 0;
    let failedCount = 0;

    for (const row of raw.byDirectionStatus) {
      const c = row._count._all;
      if (row.direction === "INBOUND") {
        inboundCount += c;
      } else {
        outboundCount += c;
        if (row.status === "QUEUED") queuedCount += c;
        else if (row.status === "SENT") sentOnlyCount += c;
        else if (row.status === "DELIVERED") deliveredOnlyCount += c;
        else if (row.status === "READ") readCount += c;
        else if (row.status === "FAILED") failedCount += c;
      }
    }

    const totals = computeMessageMetrics({
      queuedCount,
      sentOnlyCount,
      deliveredOnlyCount,
      readCount,
      failedCount,
      inboundCount,
      outboundCount,
    });

    const totalOutboundStatus =
      queuedCount + sentOnlyCount + deliveredOnlyCount + readCount + failedCount;
    const statusDistribution = [
      {
        status: "PENDING" as const,
        label: "Pending (Queued)",
        count: queuedCount,
        percentage: calculateRate(queuedCount, totalOutboundStatus),
        color: "#94A3B8",
      },
      {
        status: "SENT" as const,
        label: "Sent (Awaiting Delivery)",
        count: sentOnlyCount,
        percentage: calculateRate(sentOnlyCount, totalOutboundStatus),
        color: "#3B82F6",
      },
      {
        status: "DELIVERED" as const,
        label: "Delivered (Unread)",
        count: deliveredOnlyCount,
        percentage: calculateRate(deliveredOnlyCount, totalOutboundStatus),
        color: "#16A36A",
      },
      {
        status: "READ" as const,
        label: "Read",
        count: readCount,
        percentage: calculateRate(readCount, totalOutboundStatus),
        color: "#0EA5E9",
      },
      {
        status: "FAILED" as const,
        label: "Failed",
        count: failedCount,
        percentage: calculateRate(failedCount, totalOutboundStatus),
        color: "#EF4444",
      },
    ];

    const dailyMap = new Map(
      raw.dailyRows.map((r) => [
        r.day,
        {
          sent: Number(r.sent),
          delivered: Number(r.delivered),
          read: Number(r.read),
          failed: Number(r.failed),
          pending: Number(r.pending),
          incoming: Number(r.incoming),
          outgoing: Number(r.outgoing),
        },
      ])
    );

    const dateKeys = enumerateDateKeys(bounds.fromDateKey, bounds.toDateKey);
    const dailyVolume = dateKeys.map((day) => {
      const point = dailyMap.get(day);
      return {
        date: day,
        sent: point?.sent ?? 0,
        delivered: point?.delivered ?? 0,
        read: point?.read ?? 0,
        failed: point?.failed ?? 0,
        pending: point?.pending ?? 0,
        incoming: point?.incoming ?? 0,
        outgoing: point?.outgoing ?? 0,
      };
    });

    const hourMap = new Map(
      raw.hourlyRows.map((h) => [
        Number(h.hour),
        { incoming: Number(h.incoming), outgoing: Number(h.outgoing) },
      ])
    );
    const hourlyActivity = Array.from({ length: 24 }, (_, hr) => {
      const entry = hourMap.get(hr) ?? { incoming: 0, outgoing: 0 };
      return {
        hour: `${String(hr).padStart(2, "0")}:00`,
        incoming: entry.incoming,
        outgoing: entry.outgoing,
        total: entry.incoming + entry.outgoing,
      };
    });

    const typeTotal = raw.byType.reduce((s, r) => s + r._count._all, 0);
    const typeBreakdown = raw.byType.map((r) => ({
      type: r.type,
      count: r._count._all,
      percentage: calculateRate(r._count._all, typeTotal),
    }));

    const providerErrors =
      raw.eventErrorRows.length > 0
        ? raw.eventErrorRows.map((e) => ({
            errorCode: e.errorCode,
            errorMessage: e.errorMessage,
            count: Number(e.count),
            percentage: calculateRate(Number(e.count), failedCount || 1),
          }))
        : raw.messageErrorRows.map((e) => ({
            errorCode: e.errorCode ?? "FAILED",
            errorMessage: e.errorMessage ?? "Provider failure",
            count: e._count._all,
            percentage: calculateRate(e._count._all, failedCount || 1),
          }));

    const templateStatsMap = new Map<
      string,
      { sent: number; delivered: number; read: number }
    >();
    for (const row of raw.templateMsgCounts) {
      if (!row.templateId) continue;
      const prev = templateStatsMap.get(row.templateId) ?? {
        sent: 0,
        delivered: 0,
        read: 0,
      };
      const c = row._count._all;
      if (row.status === "SENT") prev.sent += c;
      else if (row.status === "DELIVERED") {
        prev.sent += c;
        prev.delivered += c;
      } else if (row.status === "READ") {
        prev.sent += c;
        prev.delivered += c;
        prev.read += c;
      }
      templateStatsMap.set(row.templateId, prev);
    }

    const topTemplates = raw.templates
      .map((t) => {
        const st = templateStatsMap.get(t.id) ?? {
          sent: 0,
          delivered: 0,
          read: 0,
        };
        return {
          id: t.id,
          name: t.name,
          category: t.category,
          language: t.language,
          sentCount: st.sent,
          deliveredCount: st.delivered,
          readCount: st.read,
          readRate: calculateRate(st.read, st.delivered),
        };
      })
      .filter((t) => t.sentCount > 0)
      .sort((a, b) => b.readCount - a.readCount || b.sentCount - a.sentCount)
      .slice(0, 10);

    return {
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      totals,
      statusDistribution,
      dailyVolume,
      hourlyActivity,
      typeBreakdown,
      providerErrors,
      topTemplates,
    };
  });
}

export async function getCampaignAnalyticsForSession(
  ctx: AuthSessionContext,
  input: CampaignAnalyticsQueryInput
): Promise<CampaignAnalyticsReportDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const canViewContacts = hasPermission(ctx.permissions, "contacts.view");
  const raw = await queryCampaignAnalyticsAggregate(ctx.organizationId, bounds, {
    campaignId: input.campaignId,
    recipientPage: input.recipientPage,
    recipientPageSize: input.recipientPageSize,
  });

  const statusByCampaign = new Map<string, Record<string, number>>();
  for (const grp of raw.recipientStatusGroups) {
    const map = statusByCampaign.get(grp.campaignId) ?? {};
    map[grp.status] = grp._count._all;
    statusByCampaign.set(grp.campaignId, map);
  }

  const campaignRows: CampaignPerformanceRowDTO[] = raw.campaigns.map((c) => {
    const rec = statusByCampaign.get(c.id) ?? {};
    const queuedCount = rec.QUEUED ?? 0;
    const pendingCount = (rec.PENDING ?? 0) + (rec.PROCESSING ?? 0);
    const recipientTotal = Object.values(rec).reduce((a, b) => a + b, 0);

    // Prefer exact recipient lifecycle counts; fall back to CampaignAnalytics rollup
    const recSent = (rec.SENT ?? 0) + (rec.DELIVERED ?? 0) + (rec.READ ?? 0);
    const recDelivered = (rec.DELIVERED ?? 0) + (rec.READ ?? 0);
    const recRead = rec.READ ?? 0;
    const recFailed = rec.FAILED ?? 0;
    const recSkipped = rec.SKIPPED ?? 0;

    const metrics = computeCampaignMetricRates({
      totalTargeted: c.analytics?.totalTargeted ?? recipientTotal,
      queuedCount,
      pendingCount,
      sentCount: recipientTotal > 0 ? recSent : (c.analytics?.sentCount ?? 0),
      deliveredCount:
        recipientTotal > 0 ? recDelivered : (c.analytics?.deliveredCount ?? 0),
      readCount: recipientTotal > 0 ? recRead : (c.analytics?.readCount ?? 0),
      failedCount: recipientTotal > 0 ? recFailed : (c.analytics?.failedCount ?? 0),
      skippedCount:
        recipientTotal > 0 ? recSkipped : (c.analytics?.skippedCount ?? 0),
    });

    return {
      id: c.id,
      name: c.name,
      status: c.status,
      category: c.category,
      templateName: c.template?.name ?? null,
      ...metrics,
      createdAt: c.createdAt.toISOString(),
      completedAt: c.completedAt ? c.completedAt.toISOString() : null,
    };
  });

  const scope = input.campaignId
    ? campaignRows.filter((c) => c.id === input.campaignId)
    : campaignRows;

  const audienceSize = scope.reduce((s, c) => s + c.audienceSize, 0);
  const queuedRecipients = scope.reduce((s, c) => s + c.queuedRecipients, 0);
  const sentCount = scope.reduce((s, c) => s + c.sentCount, 0);
  const deliveredCount = scope.reduce((s, c) => s + c.deliveredCount, 0);
  const readCount = scope.reduce((s, c) => s + c.readCount, 0);
  const failedCount = scope.reduce((s, c) => s + c.failedCount, 0);
  const skippedCount = scope.reduce((s, c) => s + c.skippedCount, 0);

  const bestPerforming = [...campaignRows]
    .filter((c) => c.sentCount > 0)
    .sort(
      (a, b) =>
        b.deliveryRate - a.deliveryRate ||
        b.readRate - a.readRate ||
        b.deliveredCount - a.deliveredCount
    )
    .slice(0, 6);

  const trendByDate = new Map<
    string,
    {
      campaignsCount: number;
      sent: number;
      delivered: number;
      read: number;
      failed: number;
    }
  >();
  for (const c of campaignRows) {
    const dayKey = c.createdAt.slice(0, 10);
    const cur = trendByDate.get(dayKey) ?? {
      campaignsCount: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
    };
    cur.campaignsCount += 1;
    cur.sent += c.sentCount;
    cur.delivered += c.deliveredCount;
    cur.read += c.readCount;
    cur.failed += c.failedCount;
    trendByDate.set(dayKey, cur);
  }
  const performanceOverTime = Array.from(trendByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({ date, ...vals }));

  return {
    bounds: {
      label: bounds.label,
      timezone: bounds.timezone,
      fromIso: bounds.fromUtc.toISOString(),
      toIso: bounds.toUtc.toISOString(),
    },
    summary: {
      totalCampaigns: scope.length,
      completedCampaigns: scope.filter((c) => c.status === "COMPLETED").length,
      activeCampaigns: scope.filter((c) =>
        ["PROCESSING", "QUEUED", "SCHEDULED"].includes(c.status)
      ).length,
      audienceSize,
      queuedRecipients,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      skippedCount,
      deliveryRate: calculateRate(deliveredCount, sentCount),
      readRate: calculateRate(readCount, deliveredCount),
      failureRate: calculateRate(failedCount, sentCount + failedCount),
    },
    campaigns: campaignRows,
    bestPerforming,
    performanceOverTime,
    selectedCampaign:
      input.campaignId
        ? campaignRows.find((c) => c.id === input.campaignId) ?? null
        : null,
    recipients: {
      items: raw.recipientRows.map((r) => ({
        id: r.id,
        campaignId: r.campaignId,
        campaignName: r.campaign.name,
        contactId: r.contactId,
        contactName: canViewContacts ? r.contact.fullName : "Restricted Contact",
        phoneNumber: canViewContacts ? r.phoneNumber : "••••••••",
        status: r.status,
        attemptCount: r.attemptCount,
        metaMessageId: r.metaMessageId,
        errorCode: r.errorCode,
        errorMessage: r.errorMessage,
        sentAt: r.sentAt ? r.sentAt.toISOString() : null,
        deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
        readAt: r.readAt ? r.readAt.toISOString() : null,
        failedAt: r.failedAt ? r.failedAt.toISOString() : null,
        updatedAt: r.updatedAt.toISOString(),
      })),
      page: input.recipientPage,
      pageSize: input.recipientPageSize,
      totalCount: raw.recipientTotalCount,
      totalPages: Math.max(
        1,
        Math.ceil(raw.recipientTotalCount / input.recipientPageSize)
      ),
    },
  };
}

export async function getContactAnalyticsForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<ContactAnalyticsDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const canViewPersonalContacts = hasPermission(ctx.permissions, "contacts.view");
  const key = `contacts:${bounds.preset}:${bounds.fromDateKey}:${bounds.toDateKey}:${canViewPersonalContacts}`;

  return withAnalyticsCache(ctx.organizationId, key, async () => {
    const raw = await queryContactAnalyticsAggregate(ctx.organizationId, bounds);

    const consentMap: Record<string, number> = {};
    for (const row of raw.latestConsentRows) {
      consentMap[row.status] = Number(row.count);
    }

    const dailyMap = new Map(
      raw.dailyNewRows.map((r) => [
        r.day,
        { count: Number(r.count), optedIn: Number(r.optedIn) },
      ])
    );
    const dateKeys = enumerateDateKeys(bounds.fromDateKey, bounds.toDateKey);
    let runningTotal = raw.baselineBeforeRange;
    const growthSeries = dateKeys.map((day) => {
      const point = dailyMap.get(day);
      const added = point?.count ?? 0;
      runningTotal += added;
      return {
        date: day,
        newContacts: added,
        cumulativeTotal: runningTotal,
        optedIn: point?.optedIn ?? 0,
      };
    });

    return {
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      canViewPersonalContacts,
      totals: {
        totalContacts: raw.totalContacts,
        newContactsInRange: raw.newContactsInRange,
        optedInContacts: consentMap.OPTED_IN ?? 0,
        optedOutContacts: consentMap.OPTED_OUT ?? 0,
        pendingConsentContacts:
          Math.max(
            0,
            raw.totalContacts -
              (consentMap.OPTED_IN ?? 0) -
              (consentMap.OPTED_OUT ?? 0)
          ),
        invalidPhoneNumbers: raw.invalidPhoneNumbers,
      },
      byLeadStatus: raw.leadStatusGroups.map((g) => ({
        label: g.status,
        count: g._count._all,
      })),
      byGroup: raw.groups.map((g) => ({
        label: g.name,
        count: g._count.members,
      })),
      byTag: raw.tags.map((t) => ({
        label: t.name,
        count: t._count.assignments,
        color: t.color,
      })),
      growthSeries,
    };
  });
}

export async function getConversationAnalyticsForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<ConversationAnalyticsDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const key = `conversations:${bounds.preset}:${bounds.fromDateKey}:${bounds.toDateKey}`;

  return withAnalyticsCache(ctx.organizationId, key, async () => {
    const raw = await queryConversationAndTeamAggregate(
      ctx.organizationId,
      bounds
    );

    const byStatus: Record<string, number> = {};
    for (const g of raw.statusGroups) {
      byStatus[g.status] = g._count._all;
    }

    let totalLatencySecsWeighted = 0;
    let totalSamples = 0;
    for (const r of raw.latencyRows) {
      const cnt = Number(r.sampleCount);
      if (cnt > 0 && r.avgResponseSeconds !== null) {
        totalLatencySecsWeighted += Number(r.avgResponseSeconds) * cnt;
        totalSamples += cnt;
      }
    }

    const resSamples = Number(raw.resolutionMetricsRow?.sampleCount ?? 0);
    const avgResolutionMinutes =
      resSamples > 0 && raw.resolutionMetricsRow?.avgResolutionSeconds !== null
        ? roundOneDecimal(
            Number(raw.resolutionMetricsRow.avgResolutionSeconds) / 60
          )
        : null;

    const avgResponseMinutes =
      totalSamples > 0
        ? roundOneDecimal(totalLatencySecsWeighted / totalSamples / 60)
        : null;

    const openedMap = new Map(
      raw.openedDailyRows.map((r) => [r.day, Number(r.count)])
    );
    const resolvedMap = new Map(
      raw.resolvedDailyRows.map((r) => [r.day, Number(r.count)])
    );
    const dateKeys = enumerateDateKeys(bounds.fromDateKey, bounds.toDateKey);
    const resolutionTrend = dateKeys.map((date) => ({
      date,
      opened: openedMap.get(date) ?? 0,
      resolved: resolvedMap.get(date) ?? 0,
    }));

    const open = byStatus.OPEN ?? 0;
    const closed = byStatus.CLOSED ?? 0;
    const archived = byStatus.ARCHIVED ?? 0;

    return {
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      totals: {
        totalConversations: open + closed + archived,
        openConversations: open,
        closedConversations: closed,
        archivedConversations: archived,
        unassignedConversations: raw.unassignedConversations,
        avgResponseMinutes,
        avgResolutionMinutes,
        measuredResponseSamples: totalSamples,
        measuredResolutionSamples: resSamples,
      },
      responseTimeMethod: RESPONSE_TIME_METHODOLOGY,
      statusBreakdown: [
        { status: "Open", count: open, color: "#16A36A" },
        { status: "Closed", count: closed, color: "#3B82F6" },
        { status: "Archived", count: archived, color: "#94A3B8" },
      ],
      resolutionTrend,
    };
  });
}

export async function getTeamPerformanceForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<TeamPerformanceReportDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const key = `team:${bounds.preset}:${bounds.fromDateKey}:${bounds.toDateKey}`;

  return withAnalyticsCache(ctx.organizationId, key, async () => {
    const raw = await queryConversationAndTeamAggregate(
      ctx.organizationId,
      bounds
    );
    const convSummary = await getConversationAnalyticsForSession(ctx, input);

    const agentMsgMap = new Map(
      raw.agentMessageRows.map((r) => [r.agentId, Number(r.outboundCount)])
    );
    const agentLatencyMap = new Map(
      raw.latencyRows
        .filter((r) => r.assignedToId)
        .map((r) => [
          r.assignedToId as string,
          {
            avgSec: r.avgResponseSeconds,
            samples: Number(r.sampleCount),
          },
        ])
    );

    const agentConvCounts = new Map<
      string,
      { assigned: number; open: number; resolved: number }
    >();
    for (const grp of raw.agentConvGroups) {
      if (!grp.assignedToId) continue;
      const cur = agentConvCounts.get(grp.assignedToId) ?? {
        assigned: 0,
        open: 0,
        resolved: 0,
      };
      cur.assigned += grp._count._all;
      if (grp.status === "OPEN") cur.open += grp._count._all;
      else cur.resolved += grp._count._all;
      agentConvCounts.set(grp.assignedToId, cur);
    }

    const agents: AgentPerformanceRowDTO[] = raw.members.map((m) => {
      const convs = agentConvCounts.get(m.userId) ?? {
        assigned: 0,
        open: 0,
        resolved: 0,
      };
      const lat = agentLatencyMap.get(m.userId);
      const roleName =
        m.userRoles.map((ur) => ur.role.name).join(", ") || m.department;

      return {
        agentId: m.userId,
        name: m.user.name,
        email: m.user.email,
        roleName,
        assignedConversations: convs.assigned,
        openConversations: convs.open,
        resolvedConversations: convs.resolved,
        outboundMessagesSent: agentMsgMap.get(m.userId) ?? 0,
        avgResponseMinutes:
          lat && lat.samples > 0 && lat.avgSec !== null
            ? roundOneDecimal(Number(lat.avgSec) / 60)
            : null,
        resolutionRate: calculateRate(convs.resolved, convs.assigned),
      };
    });

    return {
      bounds: convSummary.bounds,
      conversationSummary: convSummary.totals,
      responseTimeMethod: convSummary.responseTimeMethod,
      resolutionTrend: convSummary.resolutionTrend,
      agents: agents.sort(
        (a, b) =>
          b.resolvedConversations - a.resolvedConversations ||
          b.assignedConversations - a.assignedConversations
      ),
    };
  });
}

export async function getAutomationAnalyticsForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<AutomationAnalyticsDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);
  const key = `automation:${bounds.preset}:${bounds.fromDateKey}:${bounds.toDateKey}`;

  return withAnalyticsCache(ctx.organizationId, key, async () => {
    const raw = await queryAutomationAnalyticsAggregate(
      ctx.organizationId,
      bounds
    );

    const wfStatus = toCountMap(raw.workflowStatusGroups);
    const execStatus = toCountMap(raw.executionsByStatus);

    const successfulExecutions = execStatus.SUCCESS ?? 0;
    const failedExecutions = execStatus.FAILED ?? 0;
    const skippedExecutions = execStatus.SKIPPED ?? 0;
    const runningOrWaitingExecutions =
      (execStatus.RUNNING ?? 0) + (execStatus.WAITING ?? 0);
    const totalExecutions = Object.values(execStatus).reduce((a, b) => a + b, 0);

    const wfExecStats = new Map<
      string,
      { total: number; success: number; failed: number; skipped: number }
    >();
    for (const grp of raw.executionsByWorkflowStatus) {
      const cur = wfExecStats.get(grp.workflowId) ?? {
        total: 0,
        success: 0,
        failed: 0,
        skipped: 0,
      };
      const c = grp._count._all;
      cur.total += c;
      if (grp.status === "SUCCESS") cur.success += c;
      else if (grp.status === "FAILED") cur.failed += c;
      else if (grp.status === "SKIPPED") cur.skipped += c;
      wfExecStats.set(grp.workflowId, cur);
    }

    const mostUsedWorkflows = raw.workflows
      .map((wf) => {
        const st = wfExecStats.get(wf.id) ?? {
          total: 0,
          success: 0,
          failed: 0,
          skipped: 0,
        };
        const rates = computeAutomationRates({
          totalExecutions: st.total,
          successfulExecutions: st.success,
          failedExecutions: st.failed,
          skippedExecutions: st.skipped,
        });
        return {
          workflowId: wf.id,
          name: wf.name,
          status: wf.status,
          triggerType: wf.triggerType,
          executions: st.total,
          successCount: st.success,
          failedCount: st.failed,
          skippedCount: st.skipped,
          successRate: rates.successRate,
        };
      })
      .sort((a, b) => b.executions - a.executions)
      .slice(0, 10);

    const trendMap = new Map(
      raw.dailyExecutionRows.map((r) => [
        r.day,
        {
          total: Number(r.total),
          success: Number(r.success),
          failed: Number(r.failed),
          skipped: Number(r.skipped),
        },
      ])
    );
    const dateKeys = enumerateDateKeys(bounds.fromDateKey, bounds.toDateKey);
    const executionTrends = dateKeys.map((date) => {
      const pt = trendMap.get(date);
      return {
        date,
        total: pt?.total ?? 0,
        success: pt?.success ?? 0,
        failed: pt?.failed ?? 0,
        skipped: pt?.skipped ?? 0,
      };
    });

    const commonFailureReasons = raw.failureReasonGroups.map((f) => ({
      reason: f.errorMessage ?? "Workflow execution failure",
      count: f._count._all,
      percentage: calculateRate(f._count._all, failedExecutions || 1),
    }));

    const rates = computeAutomationRates({
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      skippedExecutions,
    });

    return {
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      totals: {
        totalWorkflows: Object.values(wfStatus).reduce((a, b) => a + b, 0),
        activeWorkflows: wfStatus.ACTIVE ?? 0,
        pausedWorkflows: wfStatus.PAUSED ?? 0,
        totalExecutions,
        successfulExecutions,
        failedExecutions,
        skippedExecutions,
        runningOrWaitingExecutions,
        successRate: rates.successRate,
      },
      mostUsedWorkflows,
      executionTrends,
      commonFailureReasons,
    };
  });
}

export async function getDashboardAnalyticsForSession(
  ctx: AuthSessionContext,
  input: AnalyticsRangeQueryInput
): Promise<DashboardAnalyticsDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, input);

  const [kpis, messages, campaignsFull, contacts, conversations, automation] =
    await Promise.all([
      getDashboardKpisForOrg(ctx.organizationId, bounds),
      getMessageAnalyticsForSession(ctx, input),
      getCampaignAnalyticsForSession(ctx, {
        ...input,
        recipientPage: 1,
        recipientPageSize: 10,
      }),
      getContactAnalyticsForSession(ctx, input),
      getConversationAnalyticsForSession(ctx, input),
      getAutomationAnalyticsForSession(ctx, input),
    ]);

  return {
    bounds: {
      label: bounds.label,
      timezone: bounds.timezone,
      fromIso: bounds.fromUtc.toISOString(),
      toIso: bounds.toUtc.toISOString(),
    },
    kpis,
    messages,
    campaigns: {
      campaigns: campaignsFull.campaigns,
      bestPerforming: campaignsFull.bestPerforming,
      summary: campaignsFull.summary,
    },
    contacts,
    conversations,
    automation,
  };
}

export async function getReportDataForSession(
  ctx: AuthSessionContext,
  query: GetReportDataQueryInput
): Promise<PaginatedReportDataDTO> {
  const bounds = await resolveBoundsForOrg(ctx.organizationId, query);
  const skip = (query.page - 1) * query.pageSize;

  if (query.reportType === "MESSAGES") {
    const columns: ReportTableColumnDTO[] = [
      { key: "createdAt", label: "Timestamp" },
      { key: "contact", label: "Contact" },
      { key: "direction", label: "Direction" },
      { key: "type", label: "Type" },
      { key: "status", label: "Status" },
      { key: "template", label: "Template" },
      { key: "error", label: "Error Diagnostic" },
      { key: "preview", label: "Content Preview" },
    ];
    const canViewContacts = hasPermission(ctx.permissions, "contacts.view");
    const { rows, totalCount } = await queryMessagesReportPage(
      ctx.organizationId,
      bounds,
      {
        search: query.search,
        sortOrder: query.sortOrder,
        skip,
        take: query.pageSize,
      }
    );
    return {
      reportType: "MESSAGES",
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      columns,
      rows: rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt.toISOString(),
        contact: canViewContacts ? r.contact.fullName : "Restricted Contact",
        direction: r.direction,
        type: r.type,
        status: r.status,
        template: r.template?.name ?? "—",
        error: r.errorCode
          ? `${r.errorCode}${r.errorMessage ? `: ${r.errorMessage}` : ""}`
          : "—",
        preview: canViewContacts
          ? r.content.slice(0, 120)
          : "Content hidden (requires contacts.view)",
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / query.pageSize)),
    };
  }

  if (query.reportType === "CAMPAIGNS") {
    const columns: ReportTableColumnDTO[] = [
      { key: "name", label: "Campaign" },
      { key: "status", label: "Status" },
      { key: "audienceSize", label: "Audience" },
      { key: "queuedRecipients", label: "Queued" },
      { key: "sentCount", label: "Sent" },
      { key: "deliveredCount", label: "Delivered" },
      { key: "readCount", label: "Read" },
      { key: "failedCount", label: "Failed" },
      { key: "skippedCount", label: "Skipped" },
      { key: "deliveryRate", label: "Delivery Rate (%)" },
      { key: "readRate", label: "Read Rate (%)" },
      { key: "failureRate", label: "Failure Rate (%)" },
    ];
    const campData = await getCampaignAnalyticsForSession(ctx, {
      preset: query.preset,
      custom: query.custom,
      campaignId: query.campaignId,
      recipientPage: 1,
      recipientPageSize: 10,
    });
    const q = query.search.trim().toLowerCase();
    const filtered = campData.campaigns
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const dir = query.sortOrder === "asc" ? 1 : -1;
        if (query.sortBy === "name") return a.name.localeCompare(b.name) * dir;
        if (query.sortBy === "deliveryRate")
          return (a.deliveryRate - b.deliveryRate) * dir;
        return a.createdAt.localeCompare(b.createdAt) * dir;
      });
    const paged = filtered.slice(skip, skip + query.pageSize);
    return {
      reportType: "CAMPAIGNS",
      bounds: campData.bounds,
      columns,
      rows: paged.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        audienceSize: c.audienceSize,
        queuedRecipients: c.queuedRecipients,
        sentCount: c.sentCount,
        deliveredCount: c.deliveredCount,
        readCount: c.readCount,
        failedCount: c.failedCount,
        skippedCount: c.skippedCount,
        deliveryRate: c.deliveryRate,
        readRate: c.readRate,
        failureRate: c.failureRate,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalCount: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / query.pageSize)),
    };
  }

  if (query.reportType === "CONTACTS") {
    if (!hasPermission(ctx.permissions, "contacts.view")) {
      return {
        reportType: "CONTACTS",
        bounds: {
          label: bounds.label,
          timezone: bounds.timezone,
          fromIso: bounds.fromUtc.toISOString(),
          toIso: bounds.toUtc.toISOString(),
        },
        columns: [
          { key: "metric", label: "Metric" },
          { key: "count", label: "Count" },
        ],
        rows: [],
        page: 1,
        pageSize: query.pageSize,
        totalCount: 0,
        totalPages: 1,
        restricted: true,
        restrictionNotice:
          "Personal contact records require the contacts.view permission.",
      };
    }

    const columns: ReportTableColumnDTO[] = [
      { key: "fullName", label: "Name" },
      { key: "phoneNumber", label: "Phone" },
      { key: "email", label: "Email" },
      { key: "status", label: "Lead Status" },
      { key: "consent", label: "WhatsApp Opt-In" },
      { key: "groups", label: "Groups" },
      { key: "tags", label: "Tags" },
      { key: "createdAt", label: "Created At" },
    ];
    const { rows, totalCount } = await queryContactsReportPage(
      ctx.organizationId,
      bounds,
      {
        search: query.search,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        skip,
        take: query.pageSize,
      }
    );
    return {
      reportType: "CONTACTS",
      bounds: {
        label: bounds.label,
        timezone: bounds.timezone,
        fromIso: bounds.fromUtc.toISOString(),
        toIso: bounds.toUtc.toISOString(),
      },
      columns,
      rows: rows.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        phoneNumber: r.normalizedPhoneNumber,
        email: r.email ?? "—",
        status: r.status,
        consent: r.consents[0]?.status ?? "PENDING",
        groups: r._count.groupMemberships,
        tags: r._count.tagAssignments,
        createdAt: r.createdAt.toISOString(),
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / query.pageSize)),
    };
  }

  if (query.reportType === "TEAM") {
    const columns: ReportTableColumnDTO[] = [
      { key: "name", label: "Agent Name" },
      { key: "roleName", label: "Role / Dept" },
      { key: "assignedConversations", label: "Assigned" },
      { key: "openConversations", label: "Open" },
      { key: "resolvedConversations", label: "Resolved" },
      { key: "outboundMessagesSent", label: "Outbound Messages" },
      { key: "avgResponseMinutes", label: "Avg Response (min)" },
      { key: "resolutionRate", label: "Resolution Rate (%)" },
    ];
    const teamData = await getTeamPerformanceForSession(ctx, {
      preset: query.preset,
      custom: query.custom,
    });
    const q = query.search.trim().toLowerCase();
    const filtered = teamData.agents.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.roleName.toLowerCase().includes(q)
    );
    const paged = filtered.slice(skip, skip + query.pageSize);
    return {
      reportType: "TEAM",
      bounds: teamData.bounds,
      columns,
      rows: paged.map((a) => ({
        id: a.agentId,
        name: a.name,
        roleName: a.roleName,
        assignedConversations: a.assignedConversations,
        openConversations: a.openConversations,
        resolvedConversations: a.resolvedConversations,
        outboundMessagesSent: a.outboundMessagesSent,
        avgResponseMinutes: a.avgResponseMinutes ?? "N/A",
        resolutionRate: a.resolutionRate,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalCount: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / query.pageSize)),
    };
  }

  // AUTOMATION report
  const columns: ReportTableColumnDTO[] = [
    { key: "startedAt", label: "Started At" },
    { key: "workflowName", label: "Workflow" },
    { key: "triggerType", label: "Trigger" },
    { key: "status", label: "Status" },
    { key: "mode", label: "Mode" },
    { key: "stepsCount", label: "Steps Executed" },
    { key: "errorMessage", label: "Details / Failure Reason" },
  ];
  const { rows, totalCount } = await queryAutomationExecutionsReportPage(
    ctx.organizationId,
    bounds,
    {
      search: query.search,
      sortOrder: query.sortOrder,
      skip,
      take: query.pageSize,
    }
  );
  return {
    reportType: "AUTOMATION",
    bounds: {
      label: bounds.label,
      timezone: bounds.timezone,
      fromIso: bounds.fromUtc.toISOString(),
      toIso: bounds.toUtc.toISOString(),
    },
    columns,
    rows: rows.map((r) => ({
      id: r.id,
      startedAt: r.startedAt.toISOString(),
      workflowName: r.workflow.name,
      triggerType: r.triggerType ?? "WORKFLOW",
      status: r.status,
      mode: r.isDryRun ? "Dry Run" : "Live",
      stepsCount: r._count.steps,
      errorMessage: r.errorMessage ?? "—",
    })),
    page: query.page,
    pageSize: query.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / query.pageSize)),
  };
}

export async function exportReportForSession(
  ctx: AuthSessionContext,
  input: ExportReportInput
): Promise<ExportReportResultDTO> {
  if (
    input.reportType === "CONTACTS" &&
    !hasPermission(ctx.permissions, "contacts.view")
  ) {
    throw new Error(
      "Exporting personal contact data requires the contacts.view permission."
    );
  }
  if (
    input.reportType === "TEAM" &&
    !hasPermission(ctx.permissions, "reports.team.view")
  ) {
    throw new Error(
      "Exporting team performance reports requires the reports.team.view permission."
    );
  }

  const limit = Math.min(EXPORT_MAX_ROWS, input.maxRows ?? EXPORT_MAX_ROWS);
  const allRows: Array<Record<string, string | number | null>> = [];
  let columns: ReportTableColumnDTO[] = [];
  let totalCount = 0;
  let currentPage = 1;
  const batchSize = 100;

  while (allRows.length < limit) {
    const pageData = await getReportDataForSession(ctx, {
      reportType: input.reportType,
      preset: input.preset,
      custom: input.custom,
      search: input.search,
      sortBy: input.sortBy,
      sortOrder: input.sortOrder,
      campaignId: input.campaignId,
      page: currentPage,
      pageSize: Math.min(batchSize, limit - allRows.length),
    });

    if (currentPage === 1) {
      columns = pageData.columns;
      totalCount = pageData.totalCount;
    }
    allRows.push(...pageData.rows);
    if (currentPage >= pageData.totalPages || pageData.rows.length === 0) {
      break;
    }
    currentPage += 1;
  }

  const truncated = totalCount > allRows.length;
  const slug = input.reportType.toLowerCase();
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (input.format === "excel") {
    return {
      fileName: `connectflow-${slug}-report-${dateStamp}.xls`,
      mimeType: "application/vnd.ms-excel;charset=utf-8",
      format: "excel",
      content: generateExcelXmlExport(
        `ConnectFlow ${input.reportType}`,
        columns,
        allRows
      ),
      rowCount: allRows.length,
      truncated,
    };
  }

  return {
    fileName: `connectflow-${slug}-report-${dateStamp}.csv`,
    mimeType: "text/csv;charset=utf-8",
    format: "csv",
    content: generateCsvExport(columns, allRows),
    rowCount: allRows.length,
    truncated,
  };
}

export { calculateChangePercent };
