import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { ResolvedDateBounds } from "../types/analytics.types";

export async function findOrganizationTimezone(
  organizationId: string
): Promise<string> {
  const ws = await prisma.workspace.findFirst({
    where: { organizationId },
    select: { timezone: true },
  });
  return ws?.timezone ?? "UTC";
}

export async function queryDashboardKpisAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds
) {
  const [
    totalContacts,
    currentOutboundByStatus,
    prevOutboundByStatus,
    activeConversations,
    campaignsByStatus,
    scheduledMessages,
    activeAutomations,
  ] = await Promise.all([
    prisma.contact.count({
      where: { organizationId, deletedAt: null },
    }),
    prisma.message.groupBy({
      by: ["status"],
      where: {
        organizationId,
        direction: "OUTBOUND",
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
    prisma.message.groupBy({
      by: ["status"],
      where: {
        organizationId,
        direction: "OUTBOUND",
        createdAt: { gte: bounds.prevFromUtc, lte: bounds.prevToUtc },
      },
      _count: { _all: true },
    }),
    prisma.conversation.count({
      where: { organizationId, status: "OPEN" },
    }),
    prisma.campaign.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.scheduledMessage.count({
      where: {
        organizationId,
        status: { in: ["PENDING", "SCHEDULED", "QUEUED"] },
      },
    }),
    prisma.workflow.count({
      where: { organizationId, status: "ACTIVE" },
    }),
  ]);

  return {
    totalContacts,
    currentOutboundByStatus,
    prevOutboundByStatus,
    activeConversations,
    campaignsByStatus,
    scheduledMessages,
    activeAutomations,
  };
}

export async function queryMessageAnalyticsAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds
) {
  const [
    byDirectionStatus,
    byType,
    dailyRows,
    hourlyRows,
    eventErrorRows,
    messageErrorRows,
    templates,
    templateMsgCounts,
  ] = await Promise.all([
    prisma.message.groupBy({
      by: ["direction", "status"],
      where: {
        organizationId,
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
    prisma.message.groupBy({
      by: ["type"],
      where: {
        organizationId,
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{
        day: string;
        sent: bigint;
        delivered: bigint;
        read: bigint;
        failed: bigint;
        pending: bigint;
        incoming: bigint;
        outgoing: bigint;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}, 'YYYY-MM-DD') AS day,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "status" IN ('SENT', 'DELIVERED', 'READ')) AS sent,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "status" IN ('DELIVERED', 'READ')) AS delivered,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "status" = 'READ') AS read,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "status" = 'FAILED') AS failed,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "status" = 'QUEUED') AS pending,
        COUNT(*) FILTER (WHERE "direction" = 'INBOUND') AS incoming,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND') AS outgoing
      FROM "Message"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "createdAt" >= ${bounds.fromUtc}
        AND "createdAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    prisma.$queryRaw<
      Array<{
        hour: number;
        incoming: bigint;
        outgoing: bigint;
      }>
    >(Prisma.sql`
      SELECT
        EXTRACT(HOUR FROM (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}))::int AS hour,
        COUNT(*) FILTER (WHERE "direction" = 'INBOUND') AS incoming,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND') AS outgoing
      FROM "Message"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "createdAt" >= ${bounds.fromUtc}
        AND "createdAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    prisma.$queryRaw<
      Array<{
        errorCode: string;
        errorMessage: string;
        count: bigint;
      }>
    >(Prisma.sql`
      SELECT
        COALESCE(mse."errorCode", m."errorCode", 'META_ERROR') AS "errorCode",
        COALESCE(mse."errorMessage", m."errorMessage", 'Provider delivery failure') AS "errorMessage",
        COUNT(DISTINCT mse."messageId") AS count
      FROM "MessageStatusEvent" mse
      INNER JOIN "Message" m ON m."id" = mse."messageId"
      WHERE m."organizationId" = ${organizationId}::uuid
        AND mse."status" = 'FAILED'
        AND mse."createdAt" >= ${bounds.fromUtc}
        AND mse."createdAt" <= ${bounds.toUtc}
      GROUP BY 1, 2
      ORDER BY 3 DESC
      LIMIT 12
    `),
    prisma.message.groupBy({
      by: ["errorCode", "errorMessage"],
      where: {
        organizationId,
        status: "FAILED",
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
      orderBy: { _count: { status: "desc" } },
      take: 12,
    }),
    prisma.messageTemplate.findMany({
      where: { organizationId },
      select: { id: true, name: true, category: true, language: true },
    }),
    prisma.message.groupBy({
      by: ["templateId", "status"],
      where: {
        organizationId,
        templateId: { not: null },
        direction: "OUTBOUND",
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
  ]);

  return {
    byDirectionStatus,
    byType,
    dailyRows,
    hourlyRows,
    eventErrorRows,
    messageErrorRows,
    templates,
    templateMsgCounts,
  };
}

export async function queryCampaignAnalyticsAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds,
  params: {
    campaignId?: string;
    recipientPage: number;
    recipientPageSize: number;
  }
) {
  const campaigns = await prisma.campaign.findMany({
    where: {
      organizationId,
      OR: [
        { createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc } },
        { completedAt: { gte: bounds.fromUtc, lte: bounds.toUtc } },
        { startedAt: { gte: bounds.fromUtc, lte: bounds.toUtc } },
        { status: { in: ["PROCESSING", "QUEUED", "SCHEDULED", "PAUSED"] } },
      ],
    },
    orderBy: { createdAt: "desc" },
    include: {
      template: { select: { name: true } },
      analytics: true,
    },
  });

  const campaignIds = campaigns.map((c) => c.id);
  const recipientStatusGroups =
    campaignIds.length > 0
      ? await prisma.campaignRecipient.groupBy({
          by: ["campaignId", "status"],
          where: { campaignId: { in: campaignIds } },
          _count: { _all: true },
        })
      : [];

  const recipientWhere: Prisma.CampaignRecipientWhereInput = {
    campaign: {
      organizationId,
      ...(params.campaignId
        ? { id: params.campaignId }
        : {
            OR: [
              { createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc } },
              { completedAt: { gte: bounds.fromUtc, lte: bounds.toUtc } },
            ],
          }),
    },
  };

  const [recipientRows, recipientTotalCount] = await Promise.all([
    prisma.campaignRecipient.findMany({
      where: recipientWhere,
      orderBy: { updatedAt: "desc" },
      skip: (params.recipientPage - 1) * params.recipientPageSize,
      take: params.recipientPageSize,
      include: {
        campaign: { select: { name: true } },
        contact: { select: { fullName: true } },
      },
    }),
    prisma.campaignRecipient.count({ where: recipientWhere }),
  ]);

  return {
    campaigns,
    recipientStatusGroups,
    recipientRows,
    recipientTotalCount,
  };
}

export async function queryContactAnalyticsAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds
) {
  const [
    totalContacts,
    newContactsInRange,
    baselineBeforeRange,
    invalidPhoneNumbers,
    leadStatusGroups,
    latestConsentRows,
    groups,
    tags,
    dailyNewRows,
  ] = await Promise.all([
    prisma.contact.count({
      where: { organizationId, deletedAt: null },
    }),
    prisma.contact.count({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
    }),
    prisma.contact.count({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: { lt: bounds.fromUtc },
      },
    }),
    prisma.contact.count({
      where: {
        organizationId,
        deletedAt: null,
        OR: [
          { normalizedPhoneNumber: "" },
          { NOT: { normalizedPhoneNumber: { startsWith: "+" } } },
        ],
      },
    }),
    prisma.contact.groupBy({
      by: ["status"],
      where: { organizationId, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.$queryRaw<Array<{ status: string; count: bigint }>>(Prisma.sql`
      SELECT lc."status", COUNT(*) AS count
      FROM (
        SELECT DISTINCT ON (cc."contactId")
          cc."contactId",
          cc."status"
        FROM "ContactConsent" cc
        INNER JOIN "Contact" c ON c."id" = cc."contactId"
        WHERE c."organizationId" = ${organizationId}::uuid
          AND c."deletedAt" IS NULL
          AND cc."channel" = 'WHATSAPP'
        ORDER BY cc."contactId", cc."createdAt" DESC
      ) lc
      GROUP BY lc."status"
    `),
    prisma.contactGroup.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        _count: { select: { members: true } },
      },
      orderBy: { members: { _count: "desc" } },
      take: 12,
    }),
    prisma.contactTag.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { assignments: true } },
      },
      orderBy: { assignments: { _count: "desc" } },
      take: 12,
    }),
    prisma.$queryRaw<
      Array<{ day: string; count: bigint; optedIn: bigint }>
    >(Prisma.sql`
      SELECT
        TO_CHAR((c."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}, 'YYYY-MM-DD') AS day,
        COUNT(*) AS count,
        COUNT(*) FILTER (
          WHERE EXISTS (
            SELECT 1 FROM "ContactConsent" cc
            WHERE cc."contactId" = c."id"
              AND cc."channel" = 'WHATSAPP'
              AND cc."status" = 'OPTED_IN'
          )
        ) AS "optedIn"
      FROM "Contact" c
      WHERE c."organizationId" = ${organizationId}::uuid
        AND c."deletedAt" IS NULL
        AND c."createdAt" >= ${bounds.fromUtc}
        AND c."createdAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
  ]);

  return {
    totalContacts,
    newContactsInRange,
    baselineBeforeRange,
    invalidPhoneNumbers,
    leadStatusGroups,
    latestConsentRows,
    groups,
    tags,
    dailyNewRows,
  };
}

export async function queryConversationAndTeamAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds
) {
  const [
    statusGroups,
    unassignedConversations,
    members,
    agentConvGroups,
    agentMessageRows,
    latencyRows,
    resolutionMetricsRow,
    openedDailyRows,
    resolvedDailyRows,
  ] = await Promise.all([
    prisma.conversation.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.conversation.count({
      where: { organizationId, status: "OPEN", assignedToId: null },
    }),
    prisma.organizationMember.findMany({
      where: { organizationId, status: "ACTIVE" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        userRoles: {
          include: { role: { select: { name: true } } },
        },
      },
    }),
    prisma.conversation.groupBy({
      by: ["assignedToId", "status"],
      where: { organizationId, assignedToId: { not: null } },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{ agentId: string; outboundCount: bigint }>
    >(Prisma.sql`
      SELECT
        c."assignedToId"::text AS "agentId",
        COUNT(*) AS "outboundCount"
      FROM "Message" m
      INNER JOIN "Conversation" c ON c."id" = m."conversationId"
      WHERE m."organizationId" = ${organizationId}::uuid
        AND m."direction" = 'OUTBOUND'
        AND c."assignedToId" IS NOT NULL
        AND m."createdAt" >= ${bounds.fromUtc}
        AND m."createdAt" <= ${bounds.toUtc}
      GROUP BY 1
    `),
    prisma.$queryRaw<
      Array<{
        assignedToId: string | null;
        avgResponseSeconds: number | null;
        sampleCount: bigint;
      }>
    >(Prisma.sql`
      WITH conv_first_in AS (
        SELECT
          m."conversationId",
          c."assignedToId",
          MIN(m."createdAt") AS first_in_at
        FROM "Message" m
        INNER JOIN "Conversation" c ON c."id" = m."conversationId"
        WHERE m."organizationId" = ${organizationId}::uuid
          AND m."direction" = 'INBOUND'
          AND m."createdAt" >= ${bounds.fromUtc}
          AND m."createdAt" <= ${bounds.toUtc}
        GROUP BY m."conversationId", c."assignedToId"
      ),
      conv_first_reply AS (
        SELECT
          cfi."conversationId",
          cfi."assignedToId",
          cfi.first_in_at,
          MIN(m."createdAt") AS first_out_at
        FROM conv_first_in cfi
        INNER JOIN "Message" m ON m."conversationId" = cfi."conversationId"
        WHERE m."direction" = 'OUTBOUND'
          AND m."createdAt" > cfi.first_in_at
        GROUP BY cfi."conversationId", cfi."assignedToId", cfi.first_in_at
      )
      SELECT
        "assignedToId"::text AS "assignedToId",
        AVG(EXTRACT(EPOCH FROM (first_out_at - first_in_at))) AS "avgResponseSeconds",
        COUNT(*) AS "sampleCount"
      FROM conv_first_reply
      GROUP BY 1
    `),
    prisma.$queryRaw<
      Array<{ avgResolutionSeconds: number | null; sampleCount: bigint }>
    >(Prisma.sql`
      SELECT
        AVG(EXTRACT(EPOCH FROM ("updatedAt" - "createdAt"))) AS "avgResolutionSeconds",
        COUNT(*) AS "sampleCount"
      FROM "Conversation"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "status" IN ('CLOSED', 'ARCHIVED')
        AND "updatedAt" >= ${bounds.fromUtc}
        AND "updatedAt" <= ${bounds.toUtc}
    `),
    prisma.$queryRaw<Array<{ day: string; count: bigint }>>(Prisma.sql`
      SELECT
        TO_CHAR(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}, 'YYYY-MM-DD') AS day,
        COUNT(*) AS count
      FROM "Conversation"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "createdAt" >= ${bounds.fromUtc}
        AND "createdAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    prisma.$queryRaw<Array<{ day: string; count: bigint }>>(Prisma.sql`
      SELECT
        TO_CHAR(("updatedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}, 'YYYY-MM-DD') AS day,
        COUNT(*) AS count
      FROM "Conversation"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "status" IN ('CLOSED', 'ARCHIVED')
        AND "updatedAt" >= ${bounds.fromUtc}
        AND "updatedAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
  ]);

  return {
    statusGroups,
    unassignedConversations,
    members,
    agentConvGroups,
    agentMessageRows,
    latencyRows,
    resolutionMetricsRow: resolutionMetricsRow[0] ?? null,
    openedDailyRows,
    resolvedDailyRows,
  };
}

export async function queryAutomationAnalyticsAggregate(
  organizationId: string,
  bounds: ResolvedDateBounds
) {
  const [
    workflowStatusGroups,
    workflows,
    executionsByStatus,
    executionsByWorkflowStatus,
    dailyExecutionRows,
    failureReasonGroups,
  ] = await Promise.all([
    prisma.workflow.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    prisma.workflow.findMany({
      where: { organizationId },
      select: { id: true, name: true, status: true, triggerType: true },
    }),
    prisma.workflowExecution.groupBy({
      by: ["status"],
      where: {
        workflow: { organizationId },
        startedAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
    prisma.workflowExecution.groupBy({
      by: ["workflowId", "status"],
      where: {
        workflow: { organizationId },
        startedAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{
        day: string;
        total: bigint;
        success: bigint;
        failed: bigint;
        skipped: bigint;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR((we."startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${bounds.timezone}, 'YYYY-MM-DD') AS day,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE we."status" = 'SUCCESS') AS success,
        COUNT(*) FILTER (WHERE we."status" = 'FAILED') AS failed,
        COUNT(*) FILTER (WHERE we."status" = 'SKIPPED') AS skipped
      FROM "WorkflowExecution" we
      INNER JOIN "Workflow" w ON w."id" = we."workflowId"
      WHERE w."organizationId" = ${organizationId}::uuid
        AND we."startedAt" >= ${bounds.fromUtc}
        AND we."startedAt" <= ${bounds.toUtc}
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    prisma.workflowExecution.groupBy({
      by: ["errorMessage"],
      where: {
        workflow: { organizationId },
        status: "FAILED",
        startedAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
      },
      _count: { _all: true },
      orderBy: { _count: { status: "desc" } },
      take: 10,
    }),
  ]);

  return {
    workflowStatusGroups,
    workflows,
    executionsByStatus,
    executionsByWorkflowStatus,
    dailyExecutionRows,
    failureReasonGroups,
  };
}

export async function queryMessagesReportPage(
  organizationId: string,
  bounds: ResolvedDateBounds,
  params: { search: string; sortOrder: "asc" | "desc"; skip: number; take: number }
) {
  const where: Prisma.MessageWhereInput = {
    organizationId,
    createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
    ...(params.search
      ? {
          OR: [
            { content: { contains: params.search, mode: "insensitive" } },
            { errorCode: { contains: params.search, mode: "insensitive" } },
            { contact: { fullName: { contains: params.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [rows, totalCount] = await Promise.all([
    prisma.message.findMany({
      where,
      orderBy: { createdAt: params.sortOrder },
      skip: params.skip,
      take: params.take,
      select: {
        id: true,
        direction: true,
        type: true,
        content: true,
        status: true,
        errorCode: true,
        errorMessage: true,
        createdAt: true,
        deliveredAt: true,
        readAt: true,
        contact: { select: { fullName: true } },
        template: { select: { name: true } },
      },
    }),
    prisma.message.count({ where }),
  ]);

  return { rows, totalCount };
}

export async function queryContactsReportPage(
  organizationId: string,
  bounds: ResolvedDateBounds,
  params: { search: string; sortBy: string; sortOrder: "asc" | "desc"; skip: number; take: number }
) {
  const where: Prisma.ContactWhereInput = {
    organizationId,
    deletedAt: null,
    createdAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
    ...(params.search
      ? {
          OR: [
            { fullName: { contains: params.search, mode: "insensitive" } },
            { email: { contains: params.search, mode: "insensitive" } },
            { normalizedPhoneNumber: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.ContactOrderByWithRelationInput =
    params.sortBy === "fullName"
      ? { fullName: params.sortOrder }
      : params.sortBy === "status"
        ? { status: params.sortOrder }
        : { createdAt: params.sortOrder };

  const [rows, totalCount] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy,
      skip: params.skip,
      take: params.take,
      select: {
        id: true,
        fullName: true,
        normalizedPhoneNumber: true,
        email: true,
        status: true,
        source: true,
        createdAt: true,
        consents: {
          where: { channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true },
        },
        _count: {
          select: { groupMemberships: true, tagAssignments: true },
        },
      },
    }),
    prisma.contact.count({ where }),
  ]);

  return { rows, totalCount };
}

export async function queryAutomationExecutionsReportPage(
  organizationId: string,
  bounds: ResolvedDateBounds,
  params: { search: string; sortOrder: "asc" | "desc"; skip: number; take: number }
) {
  const where: Prisma.WorkflowExecutionWhereInput = {
    workflow: {
      organizationId,
      ...(params.search
        ? { name: { contains: params.search, mode: "insensitive" } }
        : {}),
    },
    startedAt: { gte: bounds.fromUtc, lte: bounds.toUtc },
  };

  const [rows, totalCount] = await Promise.all([
    prisma.workflowExecution.findMany({
      where,
      orderBy: { startedAt: params.sortOrder },
      skip: params.skip,
      take: params.take,
      select: {
        id: true,
        status: true,
        triggerType: true,
        isDryRun: true,
        errorMessage: true,
        startedAt: true,
        completedAt: true,
        workflow: { select: { name: true } },
        _count: { select: { steps: true } },
      },
    }),
    prisma.workflowExecution.count({ where }),
  ]);

  return { rows, totalCount };
}
